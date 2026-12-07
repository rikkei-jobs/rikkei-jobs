package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.company.dto.JobRecruitmentInfoDto;
import com.rikkei.jobs.company.service.JobRecruitmentQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.BoardCardItemResponse;
import com.rikkei.jobs.recruitment.dto.BoardColumnResponse;
import com.rikkei.jobs.recruitment.dto.JobBoardResponse;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.BoardApplicationProjection;
import com.rikkei.jobs.recruitment.service.RecruitmentBoardService;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Loads the 6-column Kanban board for a job using a single indexed query on applications(job_id,
 * status) plus one batch user lookup (zero N+1 queries) and enforces HR/STAFF scoping.
 */
@Service
@Transactional(readOnly = true)
public class RecruitmentBoardServiceImpl implements RecruitmentBoardService {

    private static final String JOB_NOT_FOUND = "Không tìm thấy tin tuyển dụng";
    private static final List<ApplicationStatus> BOARD_COLUMNS =
            List.of(
                    ApplicationStatus.SUBMITTED,
                    ApplicationStatus.SCREENING,
                    ApplicationStatus.INTERVIEW,
                    ApplicationStatus.OFFER,
                    ApplicationStatus.HIRED,
                    ApplicationStatus.REJECTED);

    private final ApplicationRepository applicationRepository;
    private final JobRecruitmentQueryService jobRecruitmentQueryService;
    private final IdentityPublicService identityPublicService;

    public RecruitmentBoardServiceImpl(
            ApplicationRepository applicationRepository,
            JobRecruitmentQueryService jobRecruitmentQueryService,
            IdentityPublicService identityPublicService) {
        this.applicationRepository = applicationRepository;
        this.jobRecruitmentQueryService = jobRecruitmentQueryService;
        this.identityPublicService = identityPublicService;
    }

    @Override
    public JobBoardResponse getJobBoard(Long jobId, UserPrincipal principal) {
        JobRecruitmentInfoDto job = jobRecruitmentQueryService.getJobById(jobId);
        OwnershipGuard.requireCompanyAccess(principal, job.companyId(), JOB_NOT_FOUND);

        String companyName = resolveCompanyName(job);
        List<BoardApplicationProjection> rows = applicationRepository.findBoardRowsByJobId(jobId);

        Set<Long> userIds =
                rows.stream()
                        .map(BoardApplicationProjection::getCandidateUserId)
                        .collect(Collectors.toSet());
        Map<Long, UserSummaryDto> usersById =
                userIds.isEmpty() ? Map.of() : identityPublicService.getUsersByIds(userIds);

        Map<ApplicationStatus, List<BoardCardItemResponse>> grouped =
                new EnumMap<>(ApplicationStatus.class);
        for (ApplicationStatus colStatus : BOARD_COLUMNS) {
            grouped.put(colStatus, new ArrayList<>());
        }

        for (BoardApplicationProjection row : rows) {
            ApplicationStatus status = ApplicationStatus.valueOf(row.getStatus());
            List<BoardCardItemResponse> bucket = grouped.get(status);
            if (bucket == null) {
                continue;
            }
            UserSummaryDto candidate = usersById.get(row.getCandidateUserId());
            bucket.add(
                    new BoardCardItemResponse(
                            row.getApplicationId(),
                            row.getCandidateUserId(),
                            candidate != null ? candidate.fullName() : "",
                            candidate != null ? candidate.email() : "",
                            RecruitmentMapper.calculateDeterministicMatchScore(
                                    jobId, row.getCandidateUserId()),
                            toUtcOffset(row.getAppliedAt()),
                            toUtcOffset(row.getNextInterviewAt())));
        }

        List<BoardColumnResponse> columns =
                BOARD_COLUMNS.stream()
                        .map(
                                status -> {
                                    List<BoardCardItemResponse> items = grouped.get(status);
                                    return new BoardColumnResponse(status, items.size(), items);
                                })
                        .toList();

        boolean readOnly = OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_STAFF);
        return new JobBoardResponse(
                job.id(), job.title(), job.companyId(), companyName, readOnly, columns);
    }

    private String resolveCompanyName(JobRecruitmentInfoDto job) {
        if (job.companyName() != null && !job.companyName().isBlank()) {
            return job.companyName();
        }
        if (job.companyId() != null) {
            Map<Long, String> names =
                    jobRecruitmentQueryService.getCompanyNamesByIds(List.of(job.companyId()));
            String mapped = names.get(job.companyId());
            if (mapped != null && !mapped.isBlank()) {
                return mapped;
            }
        }
        return "";
    }

    private static OffsetDateTime toUtcOffset(Instant instant) {
        return instant != null ? instant.atOffset(ZoneOffset.UTC) : null;
    }
}
