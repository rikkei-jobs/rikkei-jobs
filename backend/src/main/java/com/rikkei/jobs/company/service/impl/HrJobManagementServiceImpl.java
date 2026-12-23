package com.rikkei.jobs.company.service.impl;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.company.dto.CompanyJobItemDto;
import com.rikkei.jobs.company.dto.JobDetailDto;
import com.rikkei.jobs.company.dto.JobSkillsChangedEvent;
import com.rikkei.jobs.company.dto.request.CreateJobRequest;
import com.rikkei.jobs.company.dto.request.JobSkillRequest;
import com.rikkei.jobs.company.dto.request.UpdateJobRequest;
import com.rikkei.jobs.company.mapper.JobMapper;
import com.rikkei.jobs.company.model.Company;
import com.rikkei.jobs.company.model.Job;
import com.rikkei.jobs.company.model.JobSkill;
import com.rikkei.jobs.company.repository.CompanyRepository;
import com.rikkei.jobs.company.repository.JobRepository;
import com.rikkei.jobs.company.repository.JobSkillRepository;
import com.rikkei.jobs.company.service.HrJobManagementService;
import com.rikkei.jobs.identity.UserPrincipal;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.core.PropertyPath;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Implementation of HR job description (JD) management with strict company-scoped anti-IDOR
 * enforcement, {@code PESSIMISTIC_WRITE} concurrency protection, and {@code Asia/Ho_Chi_Minh}
 * deadline validation.
 */
@Service
public class HrJobManagementServiceImpl implements HrJobManagementService {

    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private static final String STATUS_DRAFT = "DRAFT";
    private static final String STATUS_PENDING = "PENDING";
    private static final String STATUS_APPROVED = "APPROVED";
    private static final String STATUS_REJECTED = "REJECTED";
    private static final String STATUS_CLOSED = "CLOSED";
    private static final String STATUS_EXPIRED = "EXPIRED";
    private static final String STATUS_ALL = "ALL";

    private static final String TYPE_INTERNSHIP = "INTERNSHIP";
    private static final Set<String> ALLOWED_TYPES =
            Set.of("FULLTIME", "PARTTIME", TYPE_INTERNSHIP);
    private static final Set<String> ALLOWED_LEVELS =
            Set.of("INTERN", "FRESHER", "JUNIOR", "MIDDLE", "SENIOR");
    private static final Set<String> ALLOWED_WORK_MODES = Set.of("ONSITE", "HYBRID", "REMOTE");
    private static final Set<String> DIRECT_FILTER_STATUSES =
            Set.of(STATUS_DRAFT, STATUS_PENDING, STATUS_REJECTED, STATUS_CLOSED);

    private static final int MIN_PAGE = 1;
    private static final int MIN_SIZE = 1;
    private static final int MAX_SIZE = 100;

    private static final Sort COMPANY_JOB_SORT =
            Sort.by(
                    Sort.Direction.DESC,
                    PropertyPath.of(Job::getCreatedAt),
                    PropertyPath.of(Job::getId));

    private final JobRepository jobRepository;
    private final JobSkillRepository jobSkillRepository;
    private final CompanyRepository companyRepository;
    private final SkillCatalogService skillCatalogService;
    private final JobMapper jobMapper;
    private final Clock clock;
    private final ApplicationEventPublisher eventPublisher;

    public HrJobManagementServiceImpl(
            JobRepository jobRepository,
            JobSkillRepository jobSkillRepository,
            CompanyRepository companyRepository,
            SkillCatalogService skillCatalogService,
            JobMapper jobMapper,
            Clock clock) {
        this(
                jobRepository,
                jobSkillRepository,
                companyRepository,
                skillCatalogService,
                jobMapper,
                clock,
                event -> {});
    }

    @Autowired
    public HrJobManagementServiceImpl(
            JobRepository jobRepository,
            JobSkillRepository jobSkillRepository,
            CompanyRepository companyRepository,
            SkillCatalogService skillCatalogService,
            JobMapper jobMapper,
            Clock clock,
            ApplicationEventPublisher eventPublisher) {
        this.jobRepository = jobRepository;
        this.jobSkillRepository = jobSkillRepository;
        this.companyRepository = companyRepository;
        this.skillCatalogService = skillCatalogService;
        this.jobMapper = jobMapper;
        this.clock = clock;
        this.eventPublisher = eventPublisher != null ? eventPublisher : event -> {};
    }

    @Override
    @Transactional
    public JobDetailDto createDraft(UserPrincipal principal, CreateJobRequest request) {
        if (request == null) {
            throw new ValidationException("Dữ liệu tạo JD không được để trống");
        }
        Long companyId = requireHrCompanyId(principal);
        Company company =
                companyRepository
                        .findById(companyId)
                        .orElseThrow(
                                () -> new ResourceNotFoundException("Không tìm thấy doanh nghiệp"));

        OffsetDateTime now = OffsetDateTime.now(clock);
        Job job = new Job();
        job.setCompanyId(company.getId());
        job.setCompanyName(company.getName());
        job.setStatus(STATUS_DRAFT);
        job.setCreatedBy(principal.getId());
        job.setCreatedAt(now);
        job.setUpdatedAt(now);

        applyAndValidateFields(
                job,
                request.title(),
                request.position(),
                request.level(),
                request.type(),
                request.preferredBatch(),
                request.durationWeeks(),
                request.quantity(),
                request.city(),
                request.address(),
                request.workMode(),
                request.salaryMin(),
                request.salaryMax(),
                request.salaryRange(),
                request.deadline(),
                request.description(),
                request.requirements(),
                request.benefits(),
                now);

        Job saved = jobRepository.saveAndFlush(job);
        return jobMapper.toJobDetailDto(saved, List.of(), Map.of(), now, true);
    }

    @Override
    @Transactional
    public JobDetailDto updateJob(UserPrincipal principal, Long jobId, UpdateJobRequest request) {
        if (request == null) {
            throw new ValidationException("Dữ liệu cập nhật JD không được để trống");
        }
        Long companyId = requireHrCompanyId(principal);
        validatePositiveJobId(jobId);

        Job job = findOwnedJobForUpdate(jobId, companyId);
        if (STATUS_PENDING.equals(job.getStatus()) || STATUS_CLOSED.equals(job.getStatus())) {
            throw new ConflictException(
                    "Không thể chỉnh sửa JD đang ở trạng thái " + job.getStatus());
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        applyAndValidateFields(
                job,
                request.title(),
                request.position(),
                request.level(),
                request.type(),
                request.preferredBatch(),
                request.durationWeeks(),
                request.quantity(),
                request.city(),
                request.address(),
                request.workMode(),
                request.salaryMin(),
                request.salaryMax(),
                request.salaryRange(),
                request.deadline(),
                request.description(),
                request.requirements(),
                request.benefits(),
                now);

        List<JobSkill> skills;
        Map<String, SkillDto> catalogue;
        if (request.skills() != null) {
            ValidatedSkills validatedSkills = validateAndResolveSkills(request.skills());
            if (STATUS_APPROVED.equals(job.getStatus())) {
                validatePendingInvariants(job, validatedSkills.hasRequiredSkill(), now);
                // Editing a live APPROVED JD moves it back to PENDING for re-approval.
                job.setStatus(STATUS_PENDING);
                job.setRejectionReason(null);
                job.markReviewed(null, null);
            }
            skills = replaceSkillsInDb(job.getId(), validatedSkills);
            catalogue = validatedSkills.catalogueByCode();
        } else {
            skills = jobSkillRepository.findByJobId(job.getId());
            if (STATUS_APPROVED.equals(job.getStatus())) {
                boolean hasRequiredSkill =
                        skills.stream()
                                .anyMatch(skill -> Boolean.TRUE.equals(skill.getMandatory()));
                validatePendingInvariants(job, hasRequiredSkill, now);
                // Editing a live APPROVED JD moves it back to PENDING for re-approval.
                job.setStatus(STATUS_PENDING);
                job.setRejectionReason(null);
                job.markReviewed(null, null);
            }
            catalogue = loadCatalogueByJobSkills(skills);
        }

        job.setUpdatedAt(now);
        Job saved = jobRepository.saveAndFlush(job);
        return jobMapper.toJobDetailDto(saved, skills, catalogue, now, true);
    }

    @Override
    @Transactional
    public JobDetailDto replaceJobSkills(
            UserPrincipal principal, Long jobId, List<JobSkillRequest> requests) {
        Long companyId = requireHrCompanyId(principal);
        validatePositiveJobId(jobId);
        if (requests == null) {
            throw new ValidationException("Danh sách kỹ năng yêu cầu không được để trống");
        }

        Job job = findOwnedJobForUpdate(jobId, companyId);
        if (STATUS_PENDING.equals(job.getStatus()) || STATUS_CLOSED.equals(job.getStatus())) {
            throw new ConflictException(
                    "Không thể chỉnh sửa kỹ năng khi JD đang ở trạng thái " + job.getStatus());
        }

        ValidatedSkills validatedSkills = validateAndResolveSkills(requests);
        OffsetDateTime now = OffsetDateTime.now(clock);
        if (STATUS_APPROVED.equals(job.getStatus())) {
            validatePendingInvariants(job, validatedSkills.hasRequiredSkill(), now);
            job.setStatus(STATUS_PENDING);
            job.setRejectionReason(null);
            job.markReviewed(null, null);
        }

        List<JobSkill> savedSkills = replaceSkillsInDb(job.getId(), validatedSkills);

        job.setUpdatedAt(now);
        Job savedJob = jobRepository.saveAndFlush(job);
        return jobMapper.toJobDetailDto(
                savedJob, savedSkills, validatedSkills.catalogueByCode(), now, true);
    }

    private ValidatedSkills validateAndResolveSkills(List<JobSkillRequest> requests) {
        Set<Integer> skillIds = new LinkedHashSet<>();
        boolean hasRequiredSkill = false;
        for (JobSkillRequest req : requests) {
            if (req == null) {
                throw new ValidationException("Phần tử kỹ năng không được null");
            }
            if (req.skillId() == null || req.skillId() <= 0) {
                throw new ValidationException("ID kỹ năng phải là số nguyên dương");
            }
            if (req.required() == null) {
                throw new ValidationException("Trường required không được để trống");
            }
            if (req.minScore() == null || req.minScore() < 0 || req.minScore() > 100) {
                throw new ValidationException("Điểm tối thiểu kỹ năng phải từ 0 đến 100");
            }
            if (!skillIds.add(req.skillId())) {
                throw new ValidationException(
                        "Danh sách kỹ năng không được chứa skillId trùng lặp");
            }
            if (Boolean.TRUE.equals(req.required())) {
                hasRequiredSkill = true;
            }
        }

        Map<Integer, SkillDto> skillsById = skillCatalogService.findByIds(skillIds);
        if (skillsById.size() != skillIds.size()) {
            throw new ValidationException("Tồn tại skillId không hợp lệ trong danh mục chuẩn");
        }
        Map<String, SkillDto> catalogueByCode =
                skillsById.values().stream()
                        .collect(Collectors.toMap(SkillDto::code, skill -> skill, (a, b) -> a));
        return new ValidatedSkills(requests, skillsById, catalogueByCode, hasRequiredSkill);
    }

    private List<JobSkill> replaceSkillsInDb(Long jobId, ValidatedSkills validatedSkills) {
        jobSkillRepository.deleteByJobId(jobId);
        jobSkillRepository.flush();

        List<JobSkill> toSave = new ArrayList<>(validatedSkills.requests().size());
        for (JobSkillRequest req : validatedSkills.requests()) {
            SkillDto catalogSkill = validatedSkills.skillsById().get(req.skillId());
            toSave.add(
                    new JobSkill(
                            jobId,
                            catalogSkill.id(),
                            catalogSkill.code(),
                            req.minScore(),
                            req.required()));
        }
        List<JobSkill> savedSkills =
                toSave.isEmpty() ? List.of() : jobSkillRepository.saveAll(toSave);
        jobSkillRepository.flush();
        eventPublisher.publishEvent(new JobSkillsChangedEvent(jobId));
        return savedSkills;
    }

    private record ValidatedSkills(
            List<JobSkillRequest> requests,
            Map<Integer, SkillDto> skillsById,
            Map<String, SkillDto> catalogueByCode,
            boolean hasRequiredSkill) {}

    @Override
    @Transactional(readOnly = true)
    public PageResponse<CompanyJobItemDto> listCompanyJobs(
            UserPrincipal principal, String status, int page, int size) {
        Long companyId = requireHrCompanyId(principal);
        if (page < MIN_PAGE || size < MIN_SIZE || size > MAX_SIZE) {
            throw new ValidationException(
                    "Tham số phân trang không hợp lệ (page >= 1, 1 <= size <= 100)");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        PageRequest pageable = PageRequest.of(page - 1, size, COMPANY_JOB_SORT);
        Page<Job> jobPage = fetchCompanyJobPage(companyId, status, now, pageable);

        List<Job> jobs = jobPage.getContent();
        if (jobs.isEmpty()) {
            return new PageResponse<>(
                    List.of(), page, size, jobPage.getTotalElements(), jobPage.getTotalPages());
        }

        List<Long> jobIds = jobs.stream().map(Job::getId).toList();
        Map<Long, List<JobSkill>> skillsByJobId =
                jobSkillRepository.findByJobIdIn(jobIds).stream()
                        .collect(Collectors.groupingBy(JobSkill::getJobId));

        Set<String> skillCodes =
                skillsByJobId.values().stream()
                        .flatMap(List::stream)
                        .map(JobSkill::getSkillCode)
                        .collect(Collectors.toSet());
        Map<String, SkillDto> catalogue =
                skillCodes.isEmpty() ? Map.of() : skillCatalogService.findByCodes(skillCodes);

        List<CompanyJobItemDto> items =
                jobs.stream()
                        .map(
                                job ->
                                        jobMapper.toCompanyJobItemDto(
                                                job,
                                                skillsByJobId.getOrDefault(job.getId(), List.of()),
                                                catalogue,
                                                now))
                        .toList();

        return new PageResponse<>(
                items, page, size, jobPage.getTotalElements(), jobPage.getTotalPages());
    }

    @Override
    @Transactional
    public JobDetailDto submitForApproval(UserPrincipal principal, Long jobId) {
        Long companyId = requireHrCompanyId(principal);
        validatePositiveJobId(jobId);

        Job job = findOwnedJobForUpdate(jobId, companyId);
        if (!STATUS_DRAFT.equals(job.getStatus()) && !STATUS_REJECTED.equals(job.getStatus())) {
            throw new ConflictException(
                    "Chỉ có thể gửi duyệt JD từ trạng thái DRAFT hoặc REJECTED");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        List<JobSkill> skills = jobSkillRepository.findByJobId(job.getId());
        boolean hasRequiredSkill =
                skills.stream().anyMatch(skill -> Boolean.TRUE.equals(skill.getMandatory()));
        validatePendingInvariants(job, hasRequiredSkill, now);

        job.setStatus(STATUS_PENDING);
        job.setRejectionReason(null);
        job.markReviewed(null, null);
        job.setUpdatedAt(now);
        Job saved = jobRepository.saveAndFlush(job);
        Map<String, SkillDto> catalogue = loadCatalogueByJobSkills(skills);
        return jobMapper.toJobDetailDto(saved, skills, catalogue, now, true);
    }

    @Override
    @Transactional
    public JobDetailDto closeJob(UserPrincipal principal, Long jobId) {
        Long companyId = requireHrCompanyId(principal);
        validatePositiveJobId(jobId);

        Job job = findOwnedJobForUpdate(jobId, companyId);
        if (STATUS_CLOSED.equals(job.getStatus())) {
            throw new ConflictException("Tin tuyển dụng đã ở trạng thái đóng");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        job.setStatus(STATUS_CLOSED);
        job.setUpdatedAt(now);
        Job saved = jobRepository.saveAndFlush(job);

        List<JobSkill> skills = jobSkillRepository.findByJobId(job.getId());
        Map<String, SkillDto> catalogue = loadCatalogueByJobSkills(skills);
        return jobMapper.toJobDetailDto(saved, skills, catalogue, now, true);
    }

    private Page<Job> fetchCompanyJobPage(
            Long companyId, String status, OffsetDateTime now, PageRequest pageable) {
        if (status == null || status.isBlank()) {
            return jobRepository.findByCompanyId(companyId, pageable);
        }
        String normalized = status.trim().toUpperCase(Locale.ROOT);
        if (STATUS_ALL.equals(normalized)) {
            return jobRepository.findByCompanyId(companyId, pageable);
        }
        if (STATUS_EXPIRED.equals(normalized)) {
            return jobRepository.findExpiredByCompanyId(companyId, now, pageable);
        }
        if (STATUS_APPROVED.equals(normalized)) {
            return jobRepository.findActiveApprovedByCompanyId(companyId, now, pageable);
        }
        if (DIRECT_FILTER_STATUSES.contains(normalized)) {
            return jobRepository.findByCompanyIdAndStatus(companyId, normalized, pageable);
        }
        throw new ValidationException("Trạng thái lọc JD không hợp lệ");
    }

    private Long requireHrCompanyId(UserPrincipal principal) {
        if (principal == null
                || !OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_HR)
                || principal.getCompanyId() == null
                || principal.getId() == null) {
            throw new ResourceNotFoundException("Tài khoản chưa được gán doanh nghiệp");
        }
        return principal.getCompanyId();
    }

    private static void validatePositiveJobId(Long jobId) {
        if (jobId == null || jobId <= 0) {
            throw new ValidationException("ID tin tuyển dụng không hợp lệ");
        }
    }

    private Job findOwnedJobForUpdate(Long jobId, Long hrCompanyId) {
        Job job =
                jobRepository
                        .findByIdForUpdate(jobId)
                        .orElseThrow(
                                () ->
                                        new ResourceNotFoundException(
                                                "Không tìm thấy tin tuyển dụng"));
        if (job.getCompanyId() == null || !job.getCompanyId().equals(hrCompanyId)) {
            throw new ResourceNotFoundException("Không tìm thấy tin tuyển dụng");
        }
        return job;
    }

    private void applyAndValidateFields(
            Job job,
            String title,
            String position,
            String level,
            String type,
            String preferredBatch,
            Integer durationWeeks,
            Integer quantity,
            String city,
            String address,
            String workMode,
            BigDecimal salaryMin,
            BigDecimal salaryMax,
            String salaryRange,
            OffsetDateTime deadline,
            String description,
            String requirements,
            String benefits,
            OffsetDateTime now) {
        String normalizedTitle = trimToNull(title);
        if (normalizedTitle == null) {
            throw new ValidationException("Tiêu đề JD không được để trống");
        }

        String normalizedType = normalizeRequiredEnum(type, ALLOWED_TYPES, "Loại hình công việc");
        String normalizedLevel = normalizeOptionalEnum(level, ALLOWED_LEVELS, "Cấp bậc");
        String normalizedWorkMode =
                normalizeOptionalEnum(workMode, ALLOWED_WORK_MODES, "Hình thức làm việc");

        String normalizedBatch = null;
        Integer normalizedDuration = null;
        if (TYPE_INTERNSHIP.equals(normalizedType)) {
            normalizedBatch = trimToNull(preferredBatch);
            if (normalizedBatch == null) {
                throw new ValidationException(
                        "Đợt thực tập ưu tiên không được để trống đối với JD thực tập");
            }
            if (durationWeeks == null || durationWeeks <= 0) {
                throw new ValidationException(
                        "Thời lượng thực tập (tuần) phải lớn hơn 0 đối với JD thực tập");
            }
            normalizedDuration = durationWeeks;
        }

        int normalizedQuantity = quantity != null ? quantity : 1;
        if (normalizedQuantity < 1) {
            throw new ValidationException("Số lượng tuyển phải lớn hơn hoặc bằng 1");
        }

        validateSalaryBounds(salaryMin, salaryMax);
        validateNonPastDeadline(deadline, now);

        String normalizedCity = trimToNull(city);
        job.setTitle(normalizedTitle);
        job.setPosition(trimToNull(position));
        job.setLevel(normalizedLevel);
        job.setType(normalizedType);
        job.setPreferredBatch(normalizedBatch);
        job.setDurationWeeks(normalizedDuration);
        job.setQuantity(normalizedQuantity);
        job.setCity(normalizedCity);
        if (normalizedCity != null) {
            job.setLocation(normalizedCity);
        }
        job.setAddress(trimToNull(address));
        job.setWorkMode(normalizedWorkMode);
        job.setSalaryMin(salaryMin);
        job.setSalaryMax(salaryMax);
        job.setSalaryRange(trimToNull(salaryRange));
        job.setDeadline(deadline);
        job.setDescription(trimToNull(description));
        job.setRequirements(trimToNull(requirements));
        job.setBenefits(trimToNull(benefits));
    }

    private void validatePendingInvariants(Job job, boolean hasRequiredSkill, OffsetDateTime now) {
        if (!hasRequiredSkill) {
            throw new ValidationException(
                    "JD phải có ít nhất 1 kỹ năng bắt buộc trước khi gửi duyệt");
        }
        validateNonPastDeadline(job.getDeadline(), now);
        validateSalaryBounds(job.getSalaryMin(), job.getSalaryMax());
        Integer qty = job.getQuantity();
        if (qty == null || qty < 1) {
            throw new ValidationException("Số lượng tuyển phải lớn hơn hoặc bằng 1");
        }
    }

    private static void validateSalaryBounds(BigDecimal salaryMin, BigDecimal salaryMax) {
        if (salaryMin != null && salaryMin.compareTo(BigDecimal.ZERO) < 0) {
            throw new ValidationException("Mức lương tối thiểu không được âm");
        }
        if (salaryMax != null && salaryMax.compareTo(BigDecimal.ZERO) < 0) {
            throw new ValidationException("Mức lương tối đa không được âm");
        }
        if (salaryMin != null && salaryMax != null && salaryMin.compareTo(salaryMax) > 0) {
            throw new ValidationException(
                    "Mức lương tối thiểu không được lớn hơn mức lương tối đa");
        }
    }

    private static void validateNonPastDeadline(OffsetDateTime deadline, OffsetDateTime now) {
        if (deadline == null) {
            throw new ValidationException("Hạn nộp hồ sơ không được để trống");
        }
        LocalDate todayVn = now.atZoneSameInstant(VIETNAM_ZONE).toLocalDate();
        LocalDate deadlineDateVn = deadline.atZoneSameInstant(VIETNAM_ZONE).toLocalDate();
        if (deadlineDateVn.isBefore(todayVn) || !deadline.isAfter(now)) {
            throw new ValidationException("Hạn nộp hồ sơ không được ở trong quá khứ");
        }
    }

    private static String normalizeRequiredEnum(
            String raw, Set<String> allowed, String fieldLabel) {
        String trimmed = trimToNull(raw);
        if (trimmed == null) {
            throw new ValidationException(fieldLabel + " không được để trống");
        }
        String upper = trimmed.toUpperCase(Locale.ROOT);
        if (!allowed.contains(upper)) {
            throw new ValidationException(fieldLabel + " không hợp lệ: " + raw);
        }
        return upper;
    }

    private static String normalizeOptionalEnum(
            String raw, Set<String> allowed, String fieldLabel) {
        String trimmed = trimToNull(raw);
        if (trimmed == null) {
            return null;
        }
        String upper = trimmed.toUpperCase(Locale.ROOT);
        if (!allowed.contains(upper)) {
            throw new ValidationException(fieldLabel + " không hợp lệ: " + raw);
        }
        return upper;
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private Map<String, SkillDto> loadCatalogueByJobSkills(List<JobSkill> skills) {
        if (skills == null || skills.isEmpty()) {
            return Map.of();
        }
        Set<String> codes = skills.stream().map(JobSkill::getSkillCode).collect(Collectors.toSet());
        return skillCatalogService.findByCodes(codes);
    }
}
