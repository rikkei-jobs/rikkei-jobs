package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.company.dto.JobSkillRequirementDto;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.BoardCardItemResponse;
import com.rikkei.jobs.recruitment.dto.BoardColumnResponse;
import com.rikkei.jobs.recruitment.dto.JobBoardResponse;
import com.rikkei.jobs.recruitment.integration.JobSummaryDto;
import com.rikkei.jobs.recruitment.integration.JobVerificationClient;
import com.rikkei.jobs.recruitment.integration.MatchScoreCalculator;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.BoardApplicationProjection;
import com.rikkei.jobs.recruitment.service.RecruitmentBoardService;
import java.time.Clock;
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
 * Loads the 6-column Kanban board for a job using a single intra-module SQL query on {@code
 * applications} + {@code interview_rounds}/{@code interview_schedules}/{@code interview_slots} and
 * O(1) cross-module batch hydration (zero N+1 queries) while enforcing HR/STAFF scoping.
 */
@Service
@Transactional(readOnly = true)
public class RecruitmentBoardServiceImpl implements RecruitmentBoardService {

    private static final String JOB_NOT_FOUND = "Không tìm thấy vị trí tuyển dụng.";
    private static final List<ApplicationStatus> BOARD_COLUMNS =
            List.of(
                    ApplicationStatus.SUBMITTED,
                    ApplicationStatus.SCREENING,
                    ApplicationStatus.INTERVIEW,
                    ApplicationStatus.OFFER,
                    ApplicationStatus.HIRED,
                    ApplicationStatus.REJECTED);

    private final ApplicationRepository applicationRepository;
    private final JobVerificationClient jobVerificationClient;
    private final IdentityPublicService identityPublicService;
    private final CandidatePublicService candidatePublicService;
    private final MatchScoreCalculator matchScoreCalculator;
    private final Clock clock;

    public RecruitmentBoardServiceImpl(
            ApplicationRepository applicationRepository,
            JobVerificationClient jobVerificationClient,
            IdentityPublicService identityPublicService,
            CandidatePublicService candidatePublicService,
            MatchScoreCalculator matchScoreCalculator,
            Clock clock) {
        this.applicationRepository = applicationRepository;
        this.jobVerificationClient = jobVerificationClient;
        this.identityPublicService = identityPublicService;
        this.candidatePublicService = candidatePublicService;
        this.matchScoreCalculator = matchScoreCalculator;
        this.clock = clock;
    }

    @Override
    public JobBoardResponse getJobBoard(Long jobId, UserPrincipal principal) {
        JobSummaryDto job = jobVerificationClient.getJobSummary(jobId);
        OwnershipGuard.requireCompanyAccess(principal, job.companyId(), JOB_NOT_FOUND);

        String companyName = job.companyName() != null ? job.companyName() : "";
        OffsetDateTime now = OffsetDateTime.now(clock);
        List<BoardApplicationProjection> rows =
                applicationRepository.findBoardRowsByJobId(jobId, now);

        Map<ApplicationStatus, List<BoardCardItemResponse>> grouped =
                new EnumMap<>(ApplicationStatus.class);
        for (ApplicationStatus colStatus : BOARD_COLUMNS) {
            grouped.put(colStatus, new ArrayList<>());
        }

        if (!rows.isEmpty()) {
            Set<Long> userIds =
                    rows.stream()
                            .map(BoardApplicationProjection::getCandidateUserId)
                            .collect(Collectors.toSet());
            Map<Long, UserSummaryDto> usersById = identityPublicService.getUsersByIds(userIds);
            List<JobSkillRequirementDto> jobSkills =
                    jobVerificationClient.getJobRequiredSkills(jobId);
            Map<Long, List<CandidateSkillScoreDto>> scoresByUserId =
                    jobSkills.isEmpty()
                            ? Map.of()
                            : candidatePublicService.getVerifiedSkillScoresByUserIds(userIds);

            for (BoardApplicationProjection row : rows) {
                ApplicationStatus status = ApplicationStatus.valueOf(row.getStatus());
                List<BoardCardItemResponse> bucket = grouped.get(status);
                if (bucket == null) {
                    continue;
                }
                UserSummaryDto candidate = usersById.get(row.getCandidateUserId());
                int matchScore =
                        jobSkills.isEmpty()
                                ? 0
                                : matchScoreCalculator.calculateMatchScore(
                                        jobSkills,
                                        scoresByUserId.getOrDefault(
                                                row.getCandidateUserId(), List.of()));
                bucket.add(
                        new BoardCardItemResponse(
                                row.getApplicationId(),
                                row.getCandidateUserId(),
                                candidate != null && candidate.fullName() != null
                                        ? candidate.fullName()
                                        : "",
                                candidate != null && candidate.email() != null
                                        ? candidate.email()
                                        : "",
                                matchScore,
                                toUtcOffset(row.getAppliedAt()),
                                toUtcOffset(row.getNextInterviewAt())));
            }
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

    private static OffsetDateTime toUtcOffset(Instant instant) {
        return instant != null ? instant.atOffset(ZoneOffset.UTC) : null;
    }
}
