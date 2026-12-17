package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.company.dto.JobApplicationInfoDto;
import com.rikkei.jobs.company.service.JobQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.CandidateInvitationDto;
import com.rikkei.jobs.recruitment.model.JobInvitation;
import com.rikkei.jobs.recruitment.model.JobInvitationStatus;
import com.rikkei.jobs.recruitment.repository.JobInvitationRepository;
import com.rikkei.jobs.recruitment.service.CandidateInvitationService;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Implements DN-03 candidate invitation listing and decline state transitions. */
@Service
public class CandidateInvitationServiceImpl implements CandidateInvitationService {

    private static final String APPROVED = "APPROVED";
    private static final String STATE_CONFLICT_CODE = "INVITATION_STATE_CONFLICT";
    private static final String INVITATION_NOT_FOUND = "Không tìm thấy lời mời ứng tuyển";

    private final JobInvitationRepository jobInvitationRepository;
    private final JobQueryService jobQueryService;
    private final Clock clock;

    public CandidateInvitationServiceImpl(
            JobInvitationRepository jobInvitationRepository,
            JobQueryService jobQueryService,
            Clock clock) {
        this.jobInvitationRepository = jobInvitationRepository;
        this.jobQueryService = jobQueryService;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public List<CandidateInvitationDto> listMyInvitations(UserPrincipal principal) {
        Long userId = requireCandidateUserId(principal);
        List<JobInvitation> invitations =
                jobInvitationRepository.findByUserIdOrderByCreatedAtDescIdDesc(userId);
        if (invitations.isEmpty()) {
            return List.of();
        }

        Set<Long> jobIds =
                invitations.stream().map(JobInvitation::getJobId).collect(Collectors.toSet());
        Map<Long, JobApplicationInfoDto> jobsById = jobQueryService.findJobSummariesByIds(jobIds);

        Set<Long> companyIds =
                jobsById.values().stream()
                        .map(JobApplicationInfoDto::companyId)
                        .filter(Objects::nonNull)
                        .collect(Collectors.toSet());
        Map<Long, Boolean> companyLockedById =
                jobQueryService.findCompanyLockStatusesByIds(companyIds);

        OffsetDateTime now = OffsetDateTime.now(clock);
        return invitations.stream()
                .map(
                        inv -> {
                            JobApplicationInfoDto job = jobsById.get(inv.getJobId());
                            boolean companyLocked =
                                    job != null
                                            && job.companyId() != null
                                            && Boolean.TRUE.equals(
                                                    companyLockedById.get(job.companyId()));
                            return toCandidateDto(inv, job, companyLocked, now);
                        })
                .toList();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public CandidateInvitationDto declineInvitation(UserPrincipal principal, Long invitationId) {
        Long userId = requireCandidateUserId(principal);
        if (invitationId == null || invitationId <= 0) {
            throw new ValidationException("ID lời mời không hợp lệ");
        }
        JobInvitation invitation =
                jobInvitationRepository
                        .findByIdAndUserIdForUpdate(invitationId, userId)
                        .orElseThrow(() -> new ResourceNotFoundException(INVITATION_NOT_FOUND));

        if (invitation.getStatus() != JobInvitationStatus.SENT) {
            throw new ConflictException(
                    STATE_CONFLICT_CODE,
                    "Chỉ có thể từ chối lời mời ở trạng thái đang chờ phản hồi");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        invitation.decline(now);
        JobInvitation saved = jobInvitationRepository.saveAndFlush(invitation);

        JobApplicationInfoDto job =
                jobQueryService.findJobForApplication(saved.getJobId()).orElse(null);
        boolean companyLocked =
                job != null
                        && job.companyId() != null
                        && jobQueryService.isCompanyLocked(job.companyId());
        return toCandidateDto(saved, job, companyLocked, now);
    }

    private static CandidateInvitationDto toCandidateDto(
            JobInvitation invitation,
            JobApplicationInfoDto job,
            boolean companyLocked,
            OffsetDateTime now) {
        String jobTitle = job != null ? job.title() : "Tin tuyển dụng #" + invitation.getJobId();
        String companyName = job != null ? job.companyName() : "";
        String jobStatus = job != null ? job.status() : "CLOSED";
        OffsetDateTime deadline = job != null ? job.deadline() : null;
        boolean eligible =
                job != null
                        && APPROVED.equals(job.status())
                        && deadline != null
                        && deadline.isAfter(now)
                        && !companyLocked;

        return new CandidateInvitationDto(
                invitation.getId(),
                invitation.getJobId(),
                jobTitle,
                companyName,
                jobStatus,
                deadline,
                eligible,
                invitation.getMessage(),
                invitation.getStatus().name(),
                invitation.getCreatedAt(),
                invitation.getUpdatedAt());
    }

    private static Long requireCandidateUserId(UserPrincipal principal) {
        if (principal == null
                || principal.getId() == null
                || !OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_CANDIDATE)) {
            throw new ResourceNotFoundException(INVITATION_NOT_FOUND);
        }
        return principal.getId();
    }
}
