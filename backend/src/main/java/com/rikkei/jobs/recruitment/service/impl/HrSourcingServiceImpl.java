package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.candidate.dto.PublicCandidateSummaryDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.company.dto.CompanyJobItemDto;
import com.rikkei.jobs.company.dto.JobSkillRequirementDto;
import com.rikkei.jobs.company.dto.OwnedJobSummaryDto;
import com.rikkei.jobs.company.service.JobQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.CandidateContactStatusDto;
import com.rikkei.jobs.recruitment.dto.HrJobApplicationSummaryDto;
import com.rikkei.jobs.recruitment.dto.JobApplicationStatusCountsDto;
import com.rikkei.jobs.recruitment.dto.JobInvitationDto;
import com.rikkei.jobs.recruitment.dto.JobMatchResponse;
import com.rikkei.jobs.recruitment.dto.SendJobInvitationRequest;
import com.rikkei.jobs.recruitment.dto.ShortlistCandidateDto;
import com.rikkei.jobs.recruitment.dto.ShortlistEntryDto;
import com.rikkei.jobs.recruitment.dto.ShortlistNoteRequest;
import com.rikkei.jobs.recruitment.dto.SourcedCandidateDto;
import com.rikkei.jobs.recruitment.integration.JobInvitationSentEvent;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.JobInvitation;
import com.rikkei.jobs.recruitment.model.Shortlist;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.JobInvitationRepository;
import com.rikkei.jobs.recruitment.repository.ShortlistRepository;
import com.rikkei.jobs.recruitment.service.ContactAccessService;
import com.rikkei.jobs.recruitment.service.HrSourcingService;
import com.rikkei.jobs.recruitment.service.MatchScoreFormula;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Implements DN-03 HR JD application pipeline summary, HS-05 public-only zero-PII candidate
 * sourcing powered by DN-06 {@link MatchScoreFormula}, shortlists, and duplicate-safe invitations.
 */
@Service
public class HrSourcingServiceImpl implements HrSourcingService {

    private static final int MAX_SEARCH_PAGE_SIZE = 50;
    private static final String APPROVED = "APPROVED";
    private static final String DUPLICATE_INVITE_CODE = "DUPLICATE_JOB_INVITATION";
    private static final String JOB_NOT_ELIGIBLE_CODE = "JOB_NOT_ELIGIBLE";
    private static final String JOB_NOT_FOUND_MESSAGE = "Không tìm thấy tin tuyển dụng";
    private static final String CANDIDATE_NOT_FOUND_MESSAGE =
            "Không tìm thấy hồ sơ ứng viên công khai";

    private static final List<ApplicationStatus> PIPELINE_STATUSES =
            List.of(
                    ApplicationStatus.SUBMITTED,
                    ApplicationStatus.SCREENING,
                    ApplicationStatus.INTERVIEW,
                    ApplicationStatus.OFFER,
                    ApplicationStatus.HIRED,
                    ApplicationStatus.REJECTED);

    private final JobQueryService jobQueryService;
    private final CandidatePublicService candidatePublicService;
    private final IdentityPublicService identityPublicService;
    private final ApplicationRepository applicationRepository;
    private final ShortlistRepository shortlistRepository;
    private final JobInvitationRepository jobInvitationRepository;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;
    private final TransactionTemplate writeTxTemplate;
    private final ContactAccessService contactAccessService;
    private final JobMatchTxService jobMatchTxService;

    public HrSourcingServiceImpl(
            JobQueryService jobQueryService,
            CandidatePublicService candidatePublicService,
            IdentityPublicService identityPublicService,
            ApplicationRepository applicationRepository,
            ShortlistRepository shortlistRepository,
            JobInvitationRepository jobInvitationRepository,
            ApplicationEventPublisher eventPublisher,
            Clock clock,
            PlatformTransactionManager transactionManager,
            ContactAccessService contactAccessService,
            JobMatchTxService jobMatchTxService) {
        this.jobQueryService = jobQueryService;
        this.candidatePublicService = candidatePublicService;
        this.identityPublicService = identityPublicService;
        this.applicationRepository = applicationRepository;
        this.shortlistRepository = shortlistRepository;
        this.jobInvitationRepository = jobInvitationRepository;
        this.eventPublisher = eventPublisher != null ? eventPublisher : event -> {};
        this.clock = clock;
        this.writeTxTemplate =
                transactionManager != null ? new TransactionTemplate(transactionManager) : null;
        this.contactAccessService = contactAccessService;
        this.jobMatchTxService = jobMatchTxService;
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<HrJobApplicationSummaryDto> listCompanyJobsSummary(
            UserPrincipal principal, String status, int page, int size) {
        Long companyId = requireHrCompanyId(principal);
        OffsetDateTime now = OffsetDateTime.now(clock);
        PageResponse<CompanyJobItemDto> basePage =
                jobQueryService.findCompanyJobsSummaryBase(companyId, status, page, size, now);
        List<CompanyJobItemDto> baseItems = basePage.items();
        if (baseItems.isEmpty()) {
            return new PageResponse<>(
                    List.of(),
                    basePage.page(),
                    basePage.size(),
                    basePage.totalItems(),
                    basePage.totalPages());
        }

        Set<Long> jobIds =
                baseItems.stream().map(CompanyJobItemDto::id).collect(Collectors.toSet());
        Map<Long, Map<ApplicationStatus, Long>> countsByJobId = new HashMap<>();
        for (Object[] row :
                applicationRepository.countByJobIdInAndStatusInGrouped(jobIds, PIPELINE_STATUSES)) {
            Long jobId = ((Number) row[0]).longValue();
            ApplicationStatus appStatus = (ApplicationStatus) row[1];
            long count = ((Number) row[2]).longValue();
            countsByJobId
                    .computeIfAbsent(jobId, ignored -> new EnumMap<>(ApplicationStatus.class))
                    .put(appStatus, count);
        }

        Map<Long, Long> shortlistCounts = new HashMap<>();
        for (Object[] row : shortlistRepository.countByJobIdIn(jobIds)) {
            Long jobId = ((Number) row[0]).longValue();
            long count = ((Number) row[1]).longValue();
            shortlistCounts.put(jobId, count);
        }

        List<HrJobApplicationSummaryDto> items =
                baseItems.stream()
                        .map(
                                jd -> {
                                    Map<ApplicationStatus, Long> statusMap =
                                            countsByJobId.getOrDefault(jd.id(), Map.of());
                                    JobApplicationStatusCountsDto counts =
                                            new JobApplicationStatusCountsDto(
                                                    statusMap.getOrDefault(
                                                            ApplicationStatus.SUBMITTED, 0L),
                                                    statusMap.getOrDefault(
                                                            ApplicationStatus.SCREENING, 0L),
                                                    statusMap.getOrDefault(
                                                            ApplicationStatus.INTERVIEW, 0L),
                                                    statusMap.getOrDefault(
                                                            ApplicationStatus.OFFER, 0L),
                                                    statusMap.getOrDefault(
                                                            ApplicationStatus.HIRED, 0L),
                                                    statusMap.getOrDefault(
                                                            ApplicationStatus.REJECTED, 0L));
                                    long totalApplications =
                                            counts.submitted()
                                                    + counts.screening()
                                                    + counts.interview()
                                                    + counts.offer()
                                                    + counts.hired()
                                                    + counts.rejected();
                                    return new HrJobApplicationSummaryDto(
                                            jd.id(),
                                            jd.title(),
                                            jd.companyId(),
                                            jd.companyName(),
                                            jd.position(),
                                            jd.level(),
                                            jd.type(),
                                            jd.preferredBatch(),
                                            jd.durationWeeks(),
                                            jd.quantity(),
                                            jd.city(),
                                            jd.address(),
                                            jd.location(),
                                            jd.workMode(),
                                            jd.salaryMin(),
                                            jd.salaryMax(),
                                            jd.salaryRange(),
                                            jd.deadline(),
                                            jd.status(),
                                            jd.effectiveStatus(),
                                            jd.expired(),
                                            jd.rejectionReason(),
                                            jd.createdAt(),
                                            jd.updatedAt(),
                                            jd.skills(),
                                            counts,
                                            totalApplications,
                                            shortlistCounts.getOrDefault(jd.id(), 0L));
                                })
                        .toList();

        return new PageResponse<>(
                items,
                basePage.page(),
                basePage.size(),
                basePage.totalItems(),
                basePage.totalPages());
    }

    @Override
    public PageResponse<SourcedCandidateDto> searchCandidatesForJob(
            UserPrincipal principal,
            Long jobId,
            Integer minScore,
            List<Integer> skillIds,
            int page,
            int size) {
        Long companyId = requireHrCompanyId(principal);
        validatePositiveId(jobId, "ID tin tuyển dụng không hợp lệ");
        if (minScore != null && (minScore < 0 || minScore > 100)) {
            throw new ValidationException("Điểm tối thiểu phải nằm trong khoảng 0 đến 100");
        }
        if (page < 1 || size < 1 || size > MAX_SEARCH_PAGE_SIZE) {
            throw new ValidationException(
                    "Tham số phân trang không hợp lệ (page >= 1, 1 <= size <= 50)");
        }

        requireOwnedJob(jobId, companyId);

        Set<Integer> requiredSkillIds = resolveRequestedSkillIds(skillIds);
        Set<Long> candidateIds = candidatePublicService.findPublicCandidateIds();
        if (!requiredSkillIds.isEmpty()) {
            candidateIds =
                    candidatePublicService.filterUserIdsWithVerifiedSkills(
                            candidateIds, requiredSkillIds);
        }
        if (candidateIds.isEmpty()) {
            return new PageResponse<>(List.of(), page, size, 0L, 0);
        }

        // Only missing or stale rows are scored; the common case writes nothing.
        jobMatchTxService.refreshStaleIfNeeded(jobId, candidateIds);
        Page<JobMatchResponse> ranked =
                jobMatchTxService.findRanked(
                        jobId,
                        candidateIds,
                        minScore == null ? 0 : minScore,
                        PageRequest.of(
                                page - 1,
                                size,
                                Sort.by(Sort.Order.desc("score"), Sort.Order.asc("userId"))));
        long totalItems = ranked.getTotalElements();
        int totalPages = ranked.getTotalPages();
        if (ranked.isEmpty()) {
            return new PageResponse<>(List.of(), page, size, totalItems, totalPages);
        }

        Set<Long> pageUserIds =
                ranked.stream().map(JobMatchResponse::userId).collect(Collectors.toSet());
        Map<Long, PublicCandidateSummaryDto> profiles =
                candidatePublicService.findPublicCandidatesByUserIds(pageUserIds);
        Set<Long> shortlistedIds =
                shortlistRepository.findUserIdsByJobIdAndUserIdIn(jobId, pageUserIds);
        Map<Long, String> invitationStatuses = loadInvitationStatuses(jobId, pageUserIds);
        Map<Long, CandidateContactStatusDto> contactStatuses =
                contactAccessService == null
                        ? Map.of()
                        : contactAccessService.getCandidateContactStatuses(companyId, pageUserIds);

        List<SourcedCandidateDto> items =
                ranked.stream()
                        .filter(m -> profiles.containsKey(m.userId()))
                        .map(
                                m -> {
                                    PublicCandidateSummaryDto p = profiles.get(m.userId());
                                    CandidateContactStatusDto contactStatus =
                                            contactStatuses.getOrDefault(
                                                    p.userId(), CandidateContactStatusDto.LOCKED);
                                    return new SourcedCandidateDto(
                                            p.userId(),
                                            p.fullName(),
                                            p.classCode(),
                                            p.courseName(),
                                            p.headline(),
                                            p.avatarUrl(),
                                            m.score(),
                                            m.belowMinimum(),
                                            m.met(),
                                            m.missing(),
                                            shortlistedIds.contains(p.userId()),
                                            invitationStatuses.get(p.userId()),
                                            contactStatus.canSeeContact(),
                                            contactStatus.accessVia(),
                                            contactStatus.latestContactRequest());
                                })
                        .toList();

        return new PageResponse<>(items, page, size, totalItems, totalPages);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ShortlistCandidateDto> getShortlist(UserPrincipal principal, Long jobId) {
        Long companyId = requireHrCompanyId(principal);
        validatePositiveId(jobId, "ID tin tuyển dụng không hợp lệ");
        requireOwnedJob(jobId, companyId);

        List<Shortlist> rows = shortlistRepository.findByJobIdOrderByCreatedAtDescIdDesc(jobId);
        if (rows.isEmpty()) {
            return List.of();
        }

        Set<Long> shortlistedUserIds =
                rows.stream().map(Shortlist::getUserId).collect(Collectors.toSet());
        Map<Long, PublicCandidateSummaryDto> publicProfiles =
                candidatePublicService.findPublicCandidatesByUserIds(shortlistedUserIds);
        if (publicProfiles.isEmpty()) {
            return List.of();
        }

        Set<Long> visibleUserIds = publicProfiles.keySet();
        Map<Long, List<CandidateSkillScoreDto>> scoresByUser =
                candidatePublicService.getVerifiedSkillScoresByUserIds(visibleUserIds);
        List<JobSkillRequirementDto> jdRequirements = jobQueryService.getJobRequiredSkills(jobId);
        Map<Long, String> invitationStatuses = loadInvitationStatuses(jobId, visibleUserIds);
        Map<Long, CandidateContactStatusDto> contactStatuses =
                contactAccessService == null
                        ? Map.of()
                        : contactAccessService.getCandidateContactStatuses(
                                companyId, visibleUserIds);

        List<ShortlistCandidateDto> result = new ArrayList<>();
        for (Shortlist row : rows) {
            PublicCandidateSummaryDto profile = publicProfiles.get(row.getUserId());
            if (profile == null) {
                continue;
            }
            MatchScoreFormula.ComputedMatch match =
                    MatchScoreFormula.compute(
                            jdRequirements, scoresByUser.getOrDefault(row.getUserId(), List.of()));
            CandidateContactStatusDto contactStatus =
                    contactStatuses.getOrDefault(row.getUserId(), CandidateContactStatusDto.LOCKED);
            result.add(
                    new ShortlistCandidateDto(
                            profile.userId(),
                            profile.fullName(),
                            profile.classCode(),
                            profile.courseName(),
                            profile.headline(),
                            profile.avatarUrl(),
                            match.score(),
                            match.belowMinimum(),
                            match.met(),
                            match.missing(),
                            row.getNote(),
                            row.getCreatedAt(),
                            invitationStatuses.get(row.getUserId()),
                            contactStatus.canSeeContact(),
                            contactStatus.accessVia(),
                            contactStatus.latestContactRequest()));
        }
        return result;
    }

    @Override
    public UpsertShortlistResult upsertShortlist(
            UserPrincipal principal, Long jobId, Long userId, ShortlistNoteRequest request) {
        Long companyId = requireHrCompanyId(principal);
        validatePositiveId(jobId, "ID tin tuyển dụng không hợp lệ");
        validatePositiveId(userId, "ID ứng viên không hợp lệ");
        requireOwnedJob(jobId, companyId);
        requireActivePublicCandidate(userId);

        String normalizedNote = trimToNull(request != null ? request.note() : null);
        try {
            return runInWriteTx(
                    () -> upsertShortlistOnce(jobId, userId, principal.getId(), normalizedNote));
        } catch (DataIntegrityViolationException ex) {
            return runInWriteTx(() -> updateExistingShortlistNote(jobId, userId, normalizedNote));
        }
    }

    private UpsertShortlistResult upsertShortlistOnce(
            Long jobId, Long userId, Long actorId, String normalizedNote) {
        return shortlistRepository
                .findByJobIdAndUserId(jobId, userId)
                .map(
                        existing -> {
                            existing.updateNote(normalizedNote);
                            Shortlist saved = shortlistRepository.saveAndFlush(existing);
                            return new UpsertShortlistResult(toShortlistEntryDto(saved), false);
                        })
                .orElseGet(
                        () -> {
                            OffsetDateTime now = OffsetDateTime.now(clock);
                            Shortlist created =
                                    shortlistRepository.saveAndFlush(
                                            new Shortlist(
                                                    jobId, userId, normalizedNote, actorId, now));
                            return new UpsertShortlistResult(toShortlistEntryDto(created), true);
                        });
    }

    private UpsertShortlistResult updateExistingShortlistNote(
            Long jobId, Long userId, String normalizedNote) {
        Shortlist existing =
                shortlistRepository
                        .findByJobIdAndUserId(jobId, userId)
                        .orElseThrow(
                                () ->
                                        new ResourceNotFoundException(
                                                "Không tìm thấy bản ghi quan tâm ứng viên"));
        existing.updateNote(normalizedNote);
        Shortlist saved = shortlistRepository.saveAndFlush(existing);
        return new UpsertShortlistResult(toShortlistEntryDto(saved), false);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void removeShortlist(UserPrincipal principal, Long jobId, Long userId) {
        Long companyId = requireHrCompanyId(principal);
        validatePositiveId(jobId, "ID tin tuyển dụng không hợp lệ");
        validatePositiveId(userId, "ID ứng viên không hợp lệ");
        requireOwnedJob(jobId, companyId);

        long deleted = shortlistRepository.deleteByJobIdAndUserId(jobId, userId);
        if (deleted == 0) {
            throw new ResourceNotFoundException(
                    "Ứng viên không nằm trong danh sách quan tâm của JD");
        }
    }

    @Override
    public JobInvitationDto inviteCandidate(
            UserPrincipal principal, Long jobId, Long userId, SendJobInvitationRequest request) {
        Long companyId = requireHrCompanyId(principal);
        validatePositiveId(jobId, "ID tin tuyển dụng không hợp lệ");
        validatePositiveId(userId, "ID ứng viên không hợp lệ");
        String message = trimToNull(request != null ? request.message() : null);
        if (message == null) {
            throw new ValidationException("Lời nhắn mời ứng tuyển không được để trống");
        }

        OwnedJobSummaryDto job = requireOwnedJob(jobId, companyId);
        OffsetDateTime now = OffsetDateTime.now(clock);
        if (!APPROVED.equals(job.status())
                || job.deadline() == null
                || !job.deadline().isAfter(now)
                || job.companyLocked()) {
            throw new ConflictException(
                    JOB_NOT_ELIGIBLE_CODE,
                    "Chỉ có thể gửi lời mời cho tin tuyển dụng đang mở (APPROVED)");
        }

        requireActivePublicCandidate(userId);
        UserSummaryDto candidateUser =
                identityPublicService
                        .findActiveUserSummary(userId)
                        .orElseThrow(
                                () -> new ResourceNotFoundException(CANDIDATE_NOT_FOUND_MESSAGE));

        if (jobInvitationRepository.existsByJobIdAndUserId(jobId, userId)) {
            throw new ConflictException(
                    DUPLICATE_INVITE_CODE,
                    "Ứng viên đã được mời ứng tuyển vào vị trí này trước đó");
        }

        try {
            return runInWriteTx(
                    () -> {
                        if (jobInvitationRepository.existsByJobIdAndUserId(jobId, userId)) {
                            throw new ConflictException(
                                    DUPLICATE_INVITE_CODE,
                                    "Ứng viên đã được mời ứng tuyển vào vị trí này trước đó");
                        }
                        JobInvitation saved =
                                jobInvitationRepository.saveAndFlush(
                                        new JobInvitation(
                                                jobId, userId, message, principal.getId(), now));
                        eventPublisher.publishEvent(
                                new JobInvitationSentEvent(
                                        saved.getId(),
                                        job.id(),
                                        job.title(),
                                        job.companyName(),
                                        candidateUser.id(),
                                        candidateUser.email(),
                                        candidateUser.fullName(),
                                        message));
                        return new JobInvitationDto(
                                saved.getId(),
                                saved.getJobId(),
                                saved.getUserId(),
                                saved.getStatus().name(),
                                saved.getMessage(),
                                saved.getCreatedAt());
                    });
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException(
                    DUPLICATE_INVITE_CODE,
                    "Ứng viên đã được mời ứng tuyển vào vị trí này trước đó");
        }
    }

    private OwnedJobSummaryDto requireOwnedJob(Long jobId, Long companyId) {
        return jobQueryService
                .findOwnedJob(jobId, companyId)
                .orElseThrow(() -> new ResourceNotFoundException(JOB_NOT_FOUND_MESSAGE));
    }

    private void requireActivePublicCandidate(Long userId) {
        if (identityPublicService.getActiveCandidateIds(Set.of(userId)).isEmpty()
                || !candidatePublicService.isProfilePublic(userId)) {
            throw new ResourceNotFoundException(CANDIDATE_NOT_FOUND_MESSAGE);
        }
    }

    private Set<Integer> resolveRequestedSkillIds(List<Integer> skillIds) {
        if (skillIds == null || skillIds.isEmpty()) {
            return Set.of();
        }
        Set<Integer> distinctIds = new LinkedHashSet<>();
        for (Integer id : skillIds) {
            if (id == null || id <= 0) {
                throw new ValidationException("ID kỹ năng phải là số nguyên dương");
            }
            distinctIds.add(id);
        }
        return Set.copyOf(jobQueryService.resolveSkillCodesByIds(distinctIds).keySet());
    }

    private Map<Long, String> loadInvitationStatuses(Long jobId, Set<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            return Map.of();
        }
        return jobInvitationRepository.findByJobIdAndUserIdIn(jobId, userIds).stream()
                .collect(
                        Collectors.toMap(
                                JobInvitation::getUserId,
                                inv -> inv.getStatus().name(),
                                (first, second) -> first));
    }

    private <T> T runInWriteTx(java.util.function.Supplier<T> action) {
        if (writeTxTemplate != null) {
            return writeTxTemplate.execute(status -> action.get());
        }
        return action.get();
    }

    private static ShortlistEntryDto toShortlistEntryDto(Shortlist entity) {
        return new ShortlistEntryDto(
                entity.getId(),
                entity.getJobId(),
                entity.getUserId(),
                entity.getNote(),
                entity.getCreatedBy(),
                entity.getCreatedAt());
    }

    private static Long requireHrCompanyId(UserPrincipal principal) {
        if (principal == null
                || !OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_HR)
                || principal.getCompanyId() == null
                || principal.getId() == null) {
            throw new ResourceNotFoundException("Tài khoản chưa được gán doanh nghiệp");
        }
        return principal.getCompanyId();
    }

    private static void validatePositiveId(Long id, String message) {
        if (id == null || id <= 0) {
            throw new ValidationException(message);
        }
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
