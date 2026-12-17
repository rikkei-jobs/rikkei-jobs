package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.company.dto.JobApplicationInfoDto;
import com.rikkei.jobs.company.service.JobQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.JobMatchResponse;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.service.impl.JobMatchTxService;
import java.util.Objects;
import org.springframework.stereotype.Service;

/**
 * Orchestrates DN-06 JD-to-candidate match scoring with strict RBAC/anti-IDOR enforcement, HS-05
 * candidate privacy checks, and read-through caching via {@link JobMatchTxService}.
 */
@Service
public class JobMatchService implements JobMatchPublicService {

    private static final String JOB_NOT_FOUND_MESSAGE = "Không tìm thấy tin tuyển dụng";
    private static final String CANDIDATE_NOT_FOUND_MESSAGE = "Không tìm thấy hồ sơ ứng viên";

    private final JobMatchTxService jobMatchTxService;
    private final JobQueryService jobQueryService;
    private final CandidatePublicService candidatePublicService;
    private final IdentityPublicService identityPublicService;
    private final ApplicationRepository applicationRepository;

    public JobMatchService(
            JobMatchTxService jobMatchTxService,
            JobQueryService jobQueryService,
            CandidatePublicService candidatePublicService,
            IdentityPublicService identityPublicService,
            ApplicationRepository applicationRepository) {
        this.jobMatchTxService = jobMatchTxService;
        this.jobQueryService = jobQueryService;
        this.candidatePublicService = candidatePublicService;
        this.identityPublicService = identityPublicService;
        this.applicationRepository = applicationRepository;
    }

    public JobMatchResponse getCandidateMatch(Long jobId, UserPrincipal principal) {
        validatePositiveId(jobId, "ID tin tuyển dụng không hợp lệ");
        if (principal == null
                || principal.getId() == null
                || !OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_CANDIDATE)) {
            throw new ResourceNotFoundException(CANDIDATE_NOT_FOUND_MESSAGE);
        }
        jobQueryService.getOpenPublicJob(jobId);
        return getOrComputeMatch(jobId, principal.getId());
    }

    public JobMatchResponse getCandidateMatchForViewer(
            Long jobId, Long targetUserId, UserPrincipal principal) {
        validatePositiveId(jobId, "ID tin tuyển dụng không hợp lệ");
        validatePositiveId(targetUserId, "ID ứng viên không hợp lệ");
        if (principal == null || principal.getId() == null) {
            throw new ResourceNotFoundException(JOB_NOT_FOUND_MESSAGE);
        }

        if (OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_HR)) {
            if (principal.getCompanyId() == null) {
                throw new ResourceNotFoundException(JOB_NOT_FOUND_MESSAGE);
            }
            JobApplicationInfoDto job =
                    jobQueryService
                            .findJobForApplication(jobId)
                            .orElseThrow(
                                    () -> new ResourceNotFoundException(JOB_NOT_FOUND_MESSAGE));
            if (!Objects.equals(principal.getCompanyId(), job.companyId())) {
                throw new ResourceNotFoundException(JOB_NOT_FOUND_MESSAGE);
            }
            if (!identityPublicService.isCandidate(targetUserId)) {
                throw new ResourceNotFoundException(CANDIDATE_NOT_FOUND_MESSAGE);
            }
            boolean visibleToHr =
                    candidatePublicService.isProfilePublic(targetUserId)
                            || applicationRepository.existsByJobIdAndUserId(jobId, targetUserId);
            if (!visibleToHr) {
                throw new ResourceNotFoundException(CANDIDATE_NOT_FOUND_MESSAGE);
            }
        } else if (OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_STAFF)) {
            jobQueryService
                    .findJobForApplication(jobId)
                    .orElseThrow(() -> new ResourceNotFoundException(JOB_NOT_FOUND_MESSAGE));
            if (!identityPublicService.isCandidate(targetUserId)) {
                throw new ResourceNotFoundException(CANDIDATE_NOT_FOUND_MESSAGE);
            }
        } else {
            throw new ResourceNotFoundException(JOB_NOT_FOUND_MESSAGE);
        }

        return getOrComputeMatch(jobId, targetUserId);
    }

    @Override
    public JobMatchResponse getOrComputeMatch(Long jobId, Long userId) {
        validatePositiveId(jobId, "ID tin tuyển dụng không hợp lệ");
        validatePositiveId(userId, "ID ứng viên không hợp lệ");
        return jobMatchTxService
                .findFresh(jobId, userId)
                .orElseGet(() -> jobMatchTxService.computeAndCache(jobId, userId));
    }

    private static void validatePositiveId(Long id, String message) {
        if (id == null || id <= 0) {
            throw new ValidationException(message);
        }
    }
}
