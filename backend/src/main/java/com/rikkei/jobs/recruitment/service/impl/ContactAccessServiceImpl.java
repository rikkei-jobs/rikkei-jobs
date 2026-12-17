package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.candidate.dto.CandidateContactInfoDto;
import com.rikkei.jobs.candidate.dto.CandidatePublicSummaryDto;
import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.company.dto.response.CompanyPublicSummaryDto;
import com.rikkei.jobs.company.service.CompanyService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.CandidateContactAccessLogResponse;
import com.rikkei.jobs.recruitment.dto.CandidateContactResponse;
import com.rikkei.jobs.recruitment.dto.CandidateContactStatusDto;
import com.rikkei.jobs.recruitment.dto.ContactRequestResponse;
import com.rikkei.jobs.recruitment.dto.CreateContactRequestPayload;
import com.rikkei.jobs.recruitment.dto.HrCandidateSummaryResponse;
import com.rikkei.jobs.recruitment.dto.RejectContactRequestPayload;
import com.rikkei.jobs.recruitment.dto.StaffContactAccessLogResponse;
import com.rikkei.jobs.recruitment.exception.ContactLockedException;
import com.rikkei.jobs.recruitment.integration.JobSummaryDto;
import com.rikkei.jobs.recruitment.integration.JobVerificationClient;
import com.rikkei.jobs.recruitment.model.ContactAccessLog;
import com.rikkei.jobs.recruitment.model.ContactAccessVia;
import com.rikkei.jobs.recruitment.model.ContactRequest;
import com.rikkei.jobs.recruitment.model.ContactRequestStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.ContactAccessLogRepository;
import com.rikkei.jobs.recruitment.repository.ContactRequestRepository;
import com.rikkei.jobs.recruitment.service.ContactAccessService;
import jakarta.persistence.criteria.Predicate;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Implementation of {@link ContactAccessService} enforcing UT-03 backend PII protection, approval
 * state transitions, and mandatory audit logging on every authorized contact reveal.
 */
@Service
@Transactional(readOnly = true)
public class ContactAccessServiceImpl implements ContactAccessService {

    private static final int MIN_PAGE = 1;
    private static final int MIN_SIZE = 1;
    private static final int MAX_SIZE = 100;
    private static final Sort DESC_TIME_SORT =
            Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));

    private final ApplicationRepository applicationRepository;
    private final ContactRequestRepository contactRequestRepository;
    private final ContactAccessLogRepository contactAccessLogRepository;
    private final JobVerificationClient jobVerificationClient;
    private final CompanyService companyService;
    private final CandidatePublicService candidatePublicService;
    private final IdentityPublicService identityPublicService;
    private final Clock clock;

    public ContactAccessServiceImpl(
            ApplicationRepository applicationRepository,
            ContactRequestRepository contactRequestRepository,
            ContactAccessLogRepository contactAccessLogRepository,
            JobVerificationClient jobVerificationClient,
            CompanyService companyService,
            CandidatePublicService candidatePublicService,
            IdentityPublicService identityPublicService,
            Clock clock) {
        this.applicationRepository = applicationRepository;
        this.contactRequestRepository = contactRequestRepository;
        this.contactAccessLogRepository = contactAccessLogRepository;
        this.jobVerificationClient = jobVerificationClient;
        this.companyService = companyService;
        this.candidatePublicService = candidatePublicService;
        this.identityPublicService = identityPublicService;
        this.clock = clock;
    }

    @Override
    public boolean canSeeContact(Long companyId, Long userId) {
        return resolveContactAccessVia(companyId, userId).isPresent();
    }

    @Override
    public Optional<ContactAccessVia> resolveContactAccessVia(Long companyId, Long userId) {
        if (companyId == null || companyId <= 0 || userId == null || userId <= 0) {
            return Optional.empty();
        }
        Set<Long> companyJobIds = jobVerificationClient.findJobIdsByCompanyId(companyId);
        if (!companyJobIds.isEmpty()
                && applicationRepository.existsByUserIdAndJobIdIn(userId, companyJobIds)) {
            return Optional.of(ContactAccessVia.APPLICATION);
        }
        if (contactRequestRepository.existsByCompanyIdAndUserIdAndStatus(
                companyId, userId, ContactRequestStatus.APPROVED)) {
            return Optional.of(ContactAccessVia.APPROVED_REQUEST);
        }
        return Optional.empty();
    }

    @Override
    public Map<Long, CandidateContactStatusDto> getCandidateContactStatuses(
            Long companyId, Set<Long> userIds) {
        return computeCandidateContactStatuses(companyId, userIds);
    }

    @Override
    public PageResponse<HrCandidateSummaryResponse> searchCandidatesForHr(
            UserPrincipal principal, String keyword, int page, int size) {
        Long companyId = requireHrCompanyId(principal);
        validatePagination(page, size);
        validateSearchKeyword(keyword);

        PageResponse<CandidatePublicSummaryDto> candidates =
                candidatePublicService.searchPublicCandidates(keyword, page, size);
        if (candidates.items().isEmpty()) {
            return new PageResponse<>(
                    List.of(),
                    candidates.page(),
                    candidates.size(),
                    candidates.totalItems(),
                    candidates.totalPages());
        }

        Set<Long> userIds =
                candidates.items().stream()
                        .map(CandidatePublicSummaryDto::userId)
                        .collect(Collectors.toSet());
        Map<Long, CandidateContactStatusDto> statusesByUserId =
                computeCandidateContactStatuses(companyId, userIds);
        Map<Long, List<CandidateSkillScoreDto>> skillsByUserId =
                candidatePublicService.getVerifiedSkillScoresByUserIds(userIds);

        List<HrCandidateSummaryResponse> items =
                candidates.items().stream()
                        .map(
                                summary -> {
                                    Long uid = summary.userId();
                                    CandidateContactStatusDto status =
                                            statusesByUserId.getOrDefault(
                                                    uid, CandidateContactStatusDto.LOCKED);
                                    // UT-03: Search JSON must strictly mask email & phone (null).
                                    return new HrCandidateSummaryResponse(
                                            uid,
                                            summary.fullName(),
                                            null,
                                            null,
                                            summary.headline(),
                                            summary.summary(),
                                            summary.program(),
                                            summary.classCode(),
                                            summary.courseName(),
                                            summary.avatarUrl(),
                                            summary.visibleToRecruiters(),
                                            status.canSeeContact(),
                                            status.accessVia(),
                                            status.latestContactRequest(),
                                            skillsByUserId.getOrDefault(uid, List.of()));
                                })
                        .toList();

        return new PageResponse<>(
                items,
                candidates.page(),
                candidates.size(),
                candidates.totalItems(),
                candidates.totalPages());
    }

    @Override
    public HrCandidateSummaryResponse getCandidateDetailForHr(
            Long userId, UserPrincipal principal) {
        Long companyId = requireHrCompanyId(principal);
        if (!isActiveCandidate(userId)) {
            throw new ResourceNotFoundException("Không tìm thấy hồ sơ ứng viên.");
        }

        Optional<ContactAccessVia> accessVia = resolveContactAccessVia(companyId, userId);
        Optional<ContactRequest> latestReq =
                contactRequestRepository.findFirstByCompanyIdAndUserIdOrderByCreatedAtDescIdDesc(
                        companyId, userId);
        CandidatePublicSummaryDto summary =
                candidatePublicService.getCandidateSummary(userId).orElse(null);

        boolean visibleToThisCompany =
                (summary != null && summary.visibleToRecruiters())
                        || accessVia.isPresent()
                        || latestReq.isPresent();
        if (!visibleToThisCompany) {
            throw new ResourceNotFoundException("Không tìm thấy hồ sơ ứng viên.");
        }

        String fullName = summary != null ? summary.fullName() : null;
        if (fullName == null || fullName.isBlank()) {
            UserSummaryDto user = identityPublicService.getUserById(userId);
            fullName = user != null ? user.fullName() : "";
        }

        ContactRequestResponse latestDto =
                latestReq.map(req -> hydrateRequests(List.of(req)).getFirst()).orElse(null);
        List<CandidateSkillScoreDto> skills = candidatePublicService.getVerifiedSkillScores(userId);

        // UT-03: Email and phone remain null until explicitly revealed via GET /contact (which
        // writes an audit access log on every reveal).
        return new HrCandidateSummaryResponse(
                userId,
                fullName,
                null,
                null,
                summary != null ? summary.headline() : null,
                summary != null ? summary.summary() : null,
                summary != null ? summary.program() : null,
                summary != null ? summary.classCode() : null,
                summary != null ? summary.courseName() : null,
                summary != null ? summary.avatarUrl() : null,
                summary != null && summary.visibleToRecruiters(),
                accessVia.isPresent(),
                accessVia.orElse(null),
                latestDto,
                skills);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public ContactRequestResponse createContactRequest(
            Long userId, UserPrincipal principal, CreateContactRequestPayload payload) {
        Long companyId = requireHrCompanyId(principal);
        if (!isActiveCandidate(userId)) {
            throw new ResourceNotFoundException("Không tìm thấy ứng viên.");
        }
        if (!jobVerificationClient.isOwnedByCompany(payload.jobId(), companyId)) {
            throw new ResourceNotFoundException(
                    "Không tìm thấy tin tuyển dụng thuộc doanh nghiệp của bạn.");
        }
        if (jobVerificationClient.isCompanyLocked(companyId)) {
            throw new ConflictException(
                    "Doanh nghiệp đang bị khóa, không thể gửi yêu cầu mở liên hệ.");
        }
        if (canSeeContact(companyId, userId)) {
            throw new ConflictException(
                    "Doanh nghiệp đã đủ điều kiện xem thông tin liên hệ của ứng viên này.");
        }
        if (!candidatePublicService.isProfilePublic(userId)) {
            throw new ResourceNotFoundException("Không tìm thấy hồ sơ ứng viên công khai.");
        }
        if (contactRequestRepository.existsByCompanyIdAndUserIdAndStatus(
                companyId, userId, ContactRequestStatus.PENDING)) {
            throw new ConflictException(
                    "Đã tồn tại yêu cầu mở liên hệ đang chờ duyệt cho ứng viên này.");
        }

        String trimmedReason = payload.reason().trim();
        if (trimmedReason.isEmpty()) {
            throw new ValidationException("Vui lòng nhập lý do xin mở liên hệ.");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        ContactRequest entity =
                new ContactRequest(
                        companyId, userId, payload.jobId(), principal.getId(), trimmedReason, now);
        try {
            ContactRequest saved = contactRequestRepository.saveAndFlush(entity);
            return hydrateRequests(List.of(saved)).getFirst();
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException(
                    "Đã tồn tại yêu cầu mở liên hệ đang hoạt động cho ứng viên này.");
        }
    }

    @Override
    public PageResponse<ContactRequestResponse> listContactRequestsForStaff(
            ContactRequestStatus status, int page, int size) {
        validatePagination(page, size);
        PageRequest pageable = PageRequest.of(page - 1, size, DESC_TIME_SORT);
        Page<ContactRequest> result =
                status == null
                        ? contactRequestRepository.findAll(pageable)
                        : contactRequestRepository.findByStatus(status, pageable);
        List<ContactRequestResponse> items = hydrateRequests(result.getContent());
        return new PageResponse<>(
                items, page, size, result.getTotalElements(), result.getTotalPages());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public ContactRequestResponse approveContactRequest(Long requestId, UserPrincipal principal) {
        if (principal == null || !OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_STAFF)) {
            throw new ResourceNotFoundException("Không tìm thấy yêu cầu mở liên hệ.");
        }
        ContactRequest entity = findRequestOrThrow(requestId);
        if (entity.getStatus() != ContactRequestStatus.PENDING) {
            throw new ConflictException("Yêu cầu mở liên hệ này đã được xử lý trước đó.");
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        entity.setStatus(ContactRequestStatus.APPROVED);
        entity.setReviewedBy(principal.getId());
        entity.setReviewedAt(now);
        entity.setUpdatedAt(now);
        ContactRequest saved = contactRequestRepository.saveAndFlush(entity);
        return hydrateRequests(List.of(saved)).getFirst();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public ContactRequestResponse rejectContactRequest(
            Long requestId, UserPrincipal principal, RejectContactRequestPayload payload) {
        if (principal == null || !OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_STAFF)) {
            throw new ResourceNotFoundException("Không tìm thấy yêu cầu mở liên hệ.");
        }
        String trimmedReason = payload.reason().trim();
        if (trimmedReason.isEmpty()) {
            throw new ValidationException("Vui lòng nhập lý do từ chối yêu cầu.");
        }
        ContactRequest entity = findRequestOrThrow(requestId);
        if (entity.getStatus() != ContactRequestStatus.PENDING) {
            throw new ConflictException("Yêu cầu mở liên hệ này đã được xử lý trước đó.");
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        entity.setStatus(ContactRequestStatus.REJECTED);
        entity.setRejectReason(trimmedReason);
        entity.setReviewedBy(principal.getId());
        entity.setReviewedAt(now);
        entity.setUpdatedAt(now);
        ContactRequest saved = contactRequestRepository.saveAndFlush(entity);
        return hydrateRequests(List.of(saved)).getFirst();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public CandidateContactResponse revealCandidateContact(Long userId, UserPrincipal principal) {
        Long companyId = requireHrCompanyId(principal);
        if (!isActiveCandidate(userId)) {
            throw new ResourceNotFoundException("Không tìm thấy ứng viên.");
        }

        ContactAccessVia via =
                resolveContactAccessVia(companyId, userId)
                        .orElseThrow(
                                () ->
                                        new ContactLockedException(
                                                "Liên hệ ứng viên đang bị khóa. Cần ứng viên ứng tuyển JD của doanh nghiệp hoặc được cán bộ duyệt mở liên hệ."));

        Optional<CandidateContactInfoDto> profileContact =
                candidatePublicService.getCandidateContactInfo(userId);
        UserSummaryDto user = identityPublicService.getUserById(userId);

        String email =
                profileContact
                        .map(CandidateContactInfoDto::email)
                        .filter(val -> val != null && !val.isBlank())
                        .orElse(user != null ? user.email() : null);
        String phone = profileContact.map(CandidateContactInfoDto::phone).orElse(null);
        String fullName = user != null && user.fullName() != null ? user.fullName() : "";

        OffsetDateTime now = OffsetDateTime.now(clock);
        contactAccessLogRepository.saveAndFlush(
                new ContactAccessLog(companyId, principal.getId(), userId, via, now));

        return new CandidateContactResponse(userId, fullName, email, phone, via, now);
    }

    @Override
    public PageResponse<StaffContactAccessLogResponse> listContactAccessLogsForStaff(
            Long companyId,
            Long userId,
            OffsetDateTime from,
            OffsetDateTime to,
            int page,
            int size) {
        validatePagination(page, size);
        if (companyId != null && companyId <= 0) {
            throw new ValidationException("ID doanh nghiệp không hợp lệ.");
        }
        if (userId != null && userId <= 0) {
            throw new ValidationException("ID ứng viên không hợp lệ.");
        }
        if (from != null && to != null && from.isAfter(to)) {
            throw new ValidationException("Khoảng thời gian không hợp lệ (từ phải trước đến).");
        }
        Specification<ContactAccessLog> spec =
                (root, query, cb) -> {
                    List<Predicate> predicates = new ArrayList<>();
                    if (companyId != null) {
                        predicates.add(cb.equal(root.get("companyId"), companyId));
                    }
                    if (userId != null) {
                        predicates.add(cb.equal(root.get("userId"), userId));
                    }
                    if (from != null) {
                        predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), from));
                    }
                    if (to != null) {
                        predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), to));
                    }
                    return cb.and(predicates.toArray(Predicate[]::new));
                };
        Page<ContactAccessLog> result =
                contactAccessLogRepository.findAll(
                        spec, PageRequest.of(page - 1, size, DESC_TIME_SORT));
        List<ContactAccessLog> rows = result.getContent();
        if (rows.isEmpty()) {
            return new PageResponse<>(
                    List.of(), page, size, result.getTotalElements(), result.getTotalPages());
        }

        Set<Long> companyIds =
                rows.stream().map(ContactAccessLog::getCompanyId).collect(Collectors.toSet());
        Set<Long> accountIds = new HashSet<>();
        for (ContactAccessLog row : rows) {
            accountIds.add(row.getHrId());
            accountIds.add(row.getUserId());
        }

        Map<Long, CompanyPublicSummaryDto> companiesById =
                companyService.findCompanySummariesByIds(companyIds);
        Map<Long, UserSummaryDto> usersById = identityPublicService.getUsersByIds(accountIds);

        List<StaffContactAccessLogResponse> items =
                rows.stream()
                        .map(
                                row -> {
                                    CompanyPublicSummaryDto company =
                                            companiesById.get(row.getCompanyId());
                                    UserSummaryDto hr = usersById.get(row.getHrId());
                                    UserSummaryDto candidate = usersById.get(row.getUserId());
                                    return new StaffContactAccessLogResponse(
                                            row.getId(),
                                            row.getCompanyId(),
                                            company != null ? company.name() : "",
                                            row.getHrId(),
                                            hr != null ? hr.fullName() : "",
                                            row.getUserId(),
                                            candidate != null ? candidate.fullName() : "",
                                            row.getVia(),
                                            row.getCreatedAt());
                                })
                        .toList();

        return new PageResponse<>(
                items, page, size, result.getTotalElements(), result.getTotalPages());
    }

    @Override
    public PageResponse<CandidateContactAccessLogResponse> listMyContactAccessLogs(
            UserPrincipal principal, int page, int size) {
        if (principal == null
                || principal.getId() == null
                || !OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_CANDIDATE)) {
            throw new ResourceNotFoundException("Không tìm thấy nhật ký truy cập liên hệ.");
        }
        validatePagination(page, size);
        Page<ContactAccessLog> result =
                contactAccessLogRepository.findByUserId(
                        principal.getId(), PageRequest.of(page - 1, size, DESC_TIME_SORT));
        List<ContactAccessLog> rows = result.getContent();
        if (rows.isEmpty()) {
            return new PageResponse<>(
                    List.of(), page, size, result.getTotalElements(), result.getTotalPages());
        }

        Set<Long> companyIds =
                rows.stream().map(ContactAccessLog::getCompanyId).collect(Collectors.toSet());
        Map<Long, CompanyPublicSummaryDto> companiesById =
                companyService.findCompanySummariesByIds(companyIds);

        List<CandidateContactAccessLogResponse> items =
                rows.stream()
                        .map(
                                row -> {
                                    CompanyPublicSummaryDto company =
                                            companiesById.get(row.getCompanyId());
                                    return new CandidateContactAccessLogResponse(
                                            row.getId(),
                                            row.getCompanyId(),
                                            company != null ? company.name() : "",
                                            company != null ? company.city() : null,
                                            row.getVia(),
                                            row.getCreatedAt());
                                })
                        .toList();

        return new PageResponse<>(
                items, page, size, result.getTotalElements(), result.getTotalPages());
    }

    private List<ContactRequestResponse> hydrateRequests(List<ContactRequest> requests) {
        if (requests == null || requests.isEmpty()) {
            return List.of();
        }
        Set<Long> companyIds = new HashSet<>();
        Set<Long> jobIds = new HashSet<>();
        Set<Long> userIds = new HashSet<>();
        for (ContactRequest req : requests) {
            companyIds.add(req.getCompanyId());
            jobIds.add(req.getJobId());
            userIds.add(req.getUserId());
            userIds.add(req.getRequestedBy());
            if (req.getReviewedBy() != null) {
                userIds.add(req.getReviewedBy());
            }
        }

        Map<Long, CompanyPublicSummaryDto> companiesById =
                companyService.findCompanySummariesByIds(companyIds);
        Map<Long, JobSummaryDto> jobsById = jobVerificationClient.getJobSummaries(jobIds);
        Map<Long, UserSummaryDto> usersById = identityPublicService.getUsersByIds(userIds);

        return requests.stream()
                .map(
                        req -> {
                            CompanyPublicSummaryDto company = companiesById.get(req.getCompanyId());
                            JobSummaryDto job = jobsById.get(req.getJobId());
                            UserSummaryDto candidate = usersById.get(req.getUserId());
                            UserSummaryDto requester = usersById.get(req.getRequestedBy());
                            UserSummaryDto reviewer =
                                    req.getReviewedBy() != null
                                            ? usersById.get(req.getReviewedBy())
                                            : null;
                            return new ContactRequestResponse(
                                    req.getId(),
                                    req.getCompanyId(),
                                    company != null ? company.name() : "",
                                    req.getUserId(),
                                    candidate != null ? candidate.fullName() : "",
                                    req.getJobId(),
                                    job != null ? job.title() : "",
                                    req.getRequestedBy(),
                                    requester != null ? requester.fullName() : "",
                                    req.getReason(),
                                    req.getStatus(),
                                    req.getRejectReason(),
                                    req.getReviewedBy(),
                                    reviewer != null ? reviewer.fullName() : null,
                                    req.getReviewedAt(),
                                    req.getCreatedAt(),
                                    req.getUpdatedAt());
                        })
                .toList();
    }

    private Map<Long, CandidateContactStatusDto> computeCandidateContactStatuses(
            Long companyId, Set<Long> userIds) {
        if (companyId == null || companyId <= 0 || userIds == null || userIds.isEmpty()) {
            return Map.of();
        }
        Set<Long> companyJobIds = jobVerificationClient.findJobIdsByCompanyId(companyId);
        Set<Long> appliedUserIds =
                companyJobIds.isEmpty()
                        ? Set.of()
                        : new HashSet<>(
                                applicationRepository.findDistinctUserIdsByUserIdInAndJobIdIn(
                                        userIds, companyJobIds));

        List<ContactRequest> companyRequests =
                contactRequestRepository.findByCompanyIdAndUserIdInOrderByCreatedAtDescIdDesc(
                        companyId, userIds);
        Map<Long, ContactRequest> latestByUserId = new LinkedHashMap<>();
        Set<Long> approvedUserIds = new HashSet<>();
        for (ContactRequest req : companyRequests) {
            latestByUserId.putIfAbsent(req.getUserId(), req);
            if (req.getStatus() == ContactRequestStatus.APPROVED) {
                approvedUserIds.add(req.getUserId());
            }
        }

        Map<Long, ContactRequestResponse> hydratedLatestRequests =
                hydrateRequests(List.copyOf(latestByUserId.values())).stream()
                        .collect(
                                Collectors.toMap(
                                        ContactRequestResponse::userId,
                                        dto -> dto,
                                        (first, second) -> first));

        Map<Long, CandidateContactStatusDto> statuses = new LinkedHashMap<>();
        for (Long uid : userIds) {
            ContactAccessVia via = null;
            if (appliedUserIds.contains(uid)) {
                via = ContactAccessVia.APPLICATION;
            } else if (approvedUserIds.contains(uid)) {
                via = ContactAccessVia.APPROVED_REQUEST;
            }
            statuses.put(
                    uid,
                    new CandidateContactStatusDto(
                            via != null, via, hydratedLatestRequests.get(uid)));
        }
        return statuses;
    }

    private boolean isActiveCandidate(Long userId) {
        if (userId == null || userId <= 0) {
            return false;
        }
        return !identityPublicService.getActiveCandidateIds(Set.of(userId)).isEmpty();
    }

    private ContactRequest findRequestOrThrow(Long requestId) {
        if (requestId == null || requestId <= 0) {
            throw new ResourceNotFoundException("Không tìm thấy yêu cầu mở liên hệ.");
        }
        return contactRequestRepository
                .findByIdForUpdate(requestId)
                .orElseThrow(
                        () -> new ResourceNotFoundException("Không tìm thấy yêu cầu mở liên hệ."));
    }

    private static void validateSearchKeyword(String keyword) {
        if (keyword == null) {
            return;
        }
        for (int i = 0; i < keyword.length(); i++) {
            char ch = keyword.charAt(i);
            if (Character.isISOControl(ch)
                    || (Character.isWhitespace(ch) && ch != ' ')
                    || Character.getType(ch) == Character.FORMAT
                    || Character.getType(ch) == Character.LINE_SEPARATOR
                    || Character.getType(ch) == Character.PARAGRAPH_SEPARATOR) {
                throw new ValidationException(
                        "Từ khóa tìm kiếm chứa ký tự điều khiển không hợp lệ.");
            }
        }
    }

    private static Long requireHrCompanyId(UserPrincipal principal) {
        if (principal == null
                || !OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_HR)
                || principal.getCompanyId() == null) {
            throw new ResourceNotFoundException("Tài khoản HR chưa được gán doanh nghiệp.");
        }
        return Objects.requireNonNull(principal.getCompanyId());
    }

    private static void validatePagination(int page, int size) {
        if (page < MIN_PAGE || size < MIN_SIZE || size > MAX_SIZE) {
            throw new ValidationException(
                    "Tham số phân trang không hợp lệ (page >= 1, 1 <= size <= 100)");
        }
    }
}
