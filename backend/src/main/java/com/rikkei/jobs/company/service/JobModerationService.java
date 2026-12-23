package com.rikkei.jobs.company.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.CompanyActionDto;
import com.rikkei.jobs.company.dto.JobDetailDto;
import com.rikkei.jobs.company.dto.StaffJobItemDto;
import com.rikkei.jobs.company.mapper.JobMapper;
import com.rikkei.jobs.company.model.Company;
import com.rikkei.jobs.company.model.CompanyAction;
import com.rikkei.jobs.company.model.CompanyActionType;
import com.rikkei.jobs.company.model.CompanyStatus;
import com.rikkei.jobs.company.model.Job;
import com.rikkei.jobs.company.model.JobSkill;
import com.rikkei.jobs.company.repository.CompanyActionRepository;
import com.rikkei.jobs.company.repository.CompanyRepository;
import com.rikkei.jobs.company.repository.JobRepository;
import com.rikkei.jobs.company.repository.JobSkillRepository;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Staff moderation of JDs and company locks, with an audit history (DN-07). */
@Service
public class JobModerationService {

    private static final Set<String> STATUSES =
            Set.of("DRAFT", "PENDING", "APPROVED", "REJECTED", "CLOSED");
    private static final String PENDING = "PENDING";
    private static final String APPROVED = "APPROVED";
    private static final int MAX_SIZE = 100;

    private final JobRepository jobRepository;
    private final JobSkillRepository jobSkillRepository;
    private final CompanyRepository companyRepository;
    private final CompanyActionRepository companyActionRepository;
    private final SkillCatalogService skillCatalogService;
    private final IdentityPublicService identityPublicService;
    private final JobMapper jobMapper;
    private final Clock clock;

    public JobModerationService(
            JobRepository jobRepository,
            JobSkillRepository jobSkillRepository,
            CompanyRepository companyRepository,
            CompanyActionRepository companyActionRepository,
            SkillCatalogService skillCatalogService,
            IdentityPublicService identityPublicService,
            JobMapper jobMapper,
            Clock clock) {
        this.jobRepository = jobRepository;
        this.jobSkillRepository = jobSkillRepository;
        this.companyRepository = companyRepository;
        this.companyActionRepository = companyActionRepository;
        this.skillCatalogService = skillCatalogService;
        this.identityPublicService = identityPublicService;
        this.jobMapper = jobMapper;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<StaffJobItemDto> listJobs(
            String status, Long companyId, int page, int size) {
        validatePage(page, size);
        String normalized =
                status == null || status.isBlank()
                        ? PENDING
                        : status.trim().toUpperCase(Locale.ROOT);
        if (!STATUSES.contains(normalized)) {
            throw new ValidationException("Trạng thái lọc JD không hợp lệ");
        }
        Page<Job> jobs =
                jobRepository.findForModeration(
                        normalized, companyId, PageRequest.of(page - 1, size));
        return new PageResponse<>(
                jobs.getContent().stream().map(JobModerationService::toItem).toList(),
                page,
                size,
                jobs.getTotalElements(),
                jobs.getTotalPages());
    }

    /** The JD exactly as candidates would see it, whatever its current status. */
    @Transactional(readOnly = true)
    public JobDetailDto getJob(Long jobId) {
        Job job =
                jobRepository
                        .findById(jobId)
                        .orElseThrow(
                                () ->
                                        new ResourceNotFoundException(
                                                "Không tìm thấy tin tuyển dụng"));
        return toDetail(job);
    }

    @Transactional
    public JobDetailDto approve(Long jobId, Long staffId) {
        Job job = lockPendingJob(jobId, "Chỉ có thể duyệt JD đang chờ duyệt");
        OffsetDateTime now = OffsetDateTime.now(clock);
        if (!job.getDeadline().isAfter(now)) {
            throw new ConflictException("JD đã quá hạn nộp hồ sơ, hãy trả lại để HR sửa hạn");
        }
        job.setStatus(APPROVED);
        job.setRejectionReason(null);
        review(job, staffId, now);
        record(job.getCompanyId(), CompanyActionType.APPROVE_JD, job.getId(), null, staffId, now);
        return toDetail(jobRepository.saveAndFlush(job));
    }

    @Transactional
    public JobDetailDto reject(Long jobId, Long staffId, String reason) {
        Job job = lockPendingJob(jobId, "Chỉ có thể trả lại JD đang chờ duyệt");
        OffsetDateTime now = OffsetDateTime.now(clock);
        String trimmed = reason.trim();
        job.setStatus("REJECTED");
        job.setRejectionReason(trimmed);
        review(job, staffId, now);
        record(job.getCompanyId(), CompanyActionType.REJECT_JD, job.getId(), trimmed, staffId, now);
        return toDetail(jobRepository.saveAndFlush(job));
    }

    @Transactional
    public JobDetailDto close(Long jobId) {
        Job job = findForUpdate(jobId);
        if (!APPROVED.equals(job.getStatus())) {
            throw new ConflictException("Chỉ có thể đóng JD đã được duyệt");
        }
        job.setStatus("CLOSED");
        job.setUpdatedAt(OffsetDateTime.now(clock));
        return toDetail(jobRepository.saveAndFlush(job));
    }

    @Transactional
    public void lockCompany(Long companyId, Long staffId, String reason) {
        Company company = requireCompany(companyId);
        if (company.getStatus() == CompanyStatus.LOCKED) {
            throw new ConflictException("Doanh nghiệp đã bị khóa");
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        company.setStatus(CompanyStatus.LOCKED);
        company.setUpdatedAt(now);
        record(companyId, CompanyActionType.LOCK, companyId, reason.trim(), staffId, now);
    }

    @Transactional
    public void unlockCompany(Long companyId, Long staffId) {
        Company company = requireCompany(companyId);
        if (company.getStatus() != CompanyStatus.LOCKED) {
            throw new ConflictException("Doanh nghiệp đang không bị khóa");
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        company.setStatus(CompanyStatus.ACTIVE);
        company.setUpdatedAt(now);
        record(companyId, CompanyActionType.UNLOCK, companyId, null, staffId, now);
    }

    @Transactional(readOnly = true)
    public PageResponse<CompanyActionDto> history(Long companyId, int page, int size) {
        validatePage(page, size);
        requireCompany(companyId);
        Page<CompanyAction> actions =
                companyActionRepository.findByCompanyIdOrderByCreatedAtDescIdDesc(
                        companyId, PageRequest.of(page - 1, size));
        Set<Long> staffIds =
                actions.stream().map(CompanyAction::getStaffId).collect(Collectors.toSet());
        Map<Long, UserSummaryDto> staff =
                staffIds.isEmpty() ? Map.of() : identityPublicService.getUsersByIds(staffIds);
        Set<Long> jobIds =
                actions.stream()
                        .filter(a -> isJobAction(a.getAction()))
                        .map(CompanyAction::getTargetId)
                        .filter(Objects::nonNull)
                        .collect(Collectors.toSet());
        Map<Long, Job> jobs =
                jobRepository.findAllById(jobIds).stream()
                        .collect(Collectors.toMap(Job::getId, Function.identity()));
        List<CompanyActionDto> items =
                actions.stream()
                        .map(
                                a -> {
                                    Job job =
                                            isJobAction(a.getAction())
                                                    ? jobs.get(a.getTargetId())
                                                    : null;
                                    UserSummaryDto user = staff.get(a.getStaffId());
                                    return new CompanyActionDto(
                                            a.getId(),
                                            a.getAction().name(),
                                            a.getTargetId(),
                                            job != null ? job.getTitle() : null,
                                            a.getReason(),
                                            a.getStaffId(),
                                            user != null ? user.fullName() : null,
                                            a.getCreatedAt());
                                })
                        .toList();
        return new PageResponse<>(
                items, page, size, actions.getTotalElements(), actions.getTotalPages());
    }

    private static boolean isJobAction(CompanyActionType type) {
        return type == CompanyActionType.APPROVE_JD || type == CompanyActionType.REJECT_JD;
    }

    private static void validatePage(int page, int size) {
        if (page < 1 || size < 1 || size > MAX_SIZE) {
            throw new ValidationException(
                    "Tham số phân trang không hợp lệ (page >= 1, 1 <= size <= 100)");
        }
    }

    private Company requireCompany(Long companyId) {
        return companyRepository
                .findById(companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy doanh nghiệp"));
    }

    private Job findForUpdate(Long jobId) {
        return jobRepository
                .findByIdForUpdate(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tin tuyển dụng"));
    }

    private Job lockPendingJob(Long jobId, String conflictMessage) {
        Job job = findForUpdate(jobId);
        if (!PENDING.equals(job.getStatus())) {
            throw new ConflictException(conflictMessage);
        }
        return job;
    }

    private static void review(Job job, Long staffId, OffsetDateTime now) {
        job.markReviewed(staffId, now);
        job.setUpdatedAt(now);
    }

    private void record(
            Long companyId,
            CompanyActionType action,
            Long targetId,
            String reason,
            Long staffId,
            OffsetDateTime now) {
        companyActionRepository.save(
                new CompanyAction(companyId, action, targetId, reason, staffId, now));
    }

    private JobDetailDto toDetail(Job job) {
        List<JobSkill> skills = jobSkillRepository.findByJobId(job.getId());
        Map<String, SkillDto> catalogue =
                skills.isEmpty()
                        ? Map.of()
                        : skillCatalogService.findByCodes(
                                skills.stream().map(JobSkill::getSkillCode).distinct().toList());
        return jobMapper.toJobDetailDto(job, skills, catalogue, OffsetDateTime.now(clock), true);
    }

    private static StaffJobItemDto toItem(Job job) {
        return new StaffJobItemDto(
                job.getId(),
                job.getTitle(),
                job.getCompanyId(),
                job.getCompanyName(),
                job.getType(),
                job.getLevel(),
                job.getCity(),
                job.getDeadline(),
                job.getStatus(),
                job.getUpdatedAt(),
                job.getReviewedAt(),
                job.getRejectionReason());
    }
}
