package com.rikkei.jobs.recruitment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.company.dto.JobSkillRequirementDto;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.JobBoardResponse;
import com.rikkei.jobs.recruitment.integration.JobSummaryDto;
import com.rikkei.jobs.recruitment.integration.JobVerificationClient;
import com.rikkei.jobs.recruitment.integration.MatchScoreCalculator;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.BoardApplicationProjection;
import com.rikkei.jobs.recruitment.service.impl.RecruitmentBoardServiceImpl;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("UT-04 RecruitmentBoardService Unit Tests")
class RecruitmentBoardServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-01T08:00:00Z");

    @Mock private ApplicationRepository applicationRepository;
    @Mock private JobVerificationClient jobVerificationClient;
    @Mock private IdentityPublicService identityPublicService;
    @Mock private CandidatePublicService candidatePublicService;

    private Clock fixedClock;
    private MatchScoreCalculator matchScoreCalculator;
    private RecruitmentBoardServiceImpl service;

    @BeforeEach
    void setUp() {
        fixedClock = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);
        matchScoreCalculator =
                new MatchScoreCalculator(jobVerificationClient, candidatePublicService);
        service =
                new RecruitmentBoardServiceImpl(
                        applicationRepository,
                        jobVerificationClient,
                        identityPublicService,
                        candidatePublicService,
                        matchScoreCalculator,
                        fixedClock);
    }

    @Test
    @DisplayName(
            "Groups applications into 6 columns with single board query, batch hydration, and MatchScoreCalculator (no N+1)")
    void buildsSixColumnBoardWithBatchMatchScores() {
        UserPrincipal hr2 = new UserPrincipal(5L, "hr2@rikkeijobs.test", "HR", 2L, false);
        JobSummaryDto job2 =
                new JobSummaryDto(
                        2L,
                        "Fresher Java Developer",
                        2L,
                        "FPT Software",
                        "APPROVED",
                        OffsetDateTime.parse("2027-01-01T00:00:00Z"));
        OffsetDateTime now = OffsetDateTime.now(fixedClock);

        BoardApplicationProjection row1 =
                row(4L, 1L, "SUBMITTED", Instant.parse("2026-12-01T08:00:00Z"), null);
        BoardApplicationProjection row2 =
                row(
                        8L,
                        3L,
                        "INTERVIEW",
                        Instant.parse("2026-12-02T09:00:00Z"),
                        Instant.parse("2026-12-05T10:00:00Z"));

        when(jobVerificationClient.getJobSummary(2L)).thenReturn(job2);
        when(applicationRepository.findBoardRowsByJobId(2L, now)).thenReturn(List.of(row1, row2));
        when(identityPublicService.getUsersByIds(Set.of(1L, 3L)))
                .thenReturn(
                        Map.of(
                                1L,
                                new UserSummaryDto(
                                        1L, "Nguyễn Văn An", "candidate1@rikkeijobs.test"),
                                3L,
                                new UserSummaryDto(
                                        3L, "Lê Minh Châu", "candidate3@rikkeijobs.test")));
        when(jobVerificationClient.getJobRequiredSkills(2L))
                .thenReturn(List.of(new JobSkillRequirementDto("JAVA", "Java", 80, true)));
        when(candidatePublicService.getVerifiedSkillScoresByUserIds(Set.of(1L, 3L)))
                .thenReturn(
                        Map.of(
                                1L,
                                List.of(new CandidateSkillScoreDto("JAVA", 80)),
                                3L,
                                List.of(new CandidateSkillScoreDto("JAVA", 40))));

        JobBoardResponse board = service.getJobBoard(2L, hr2);

        assertFalse(board.readOnly());
        assertEquals("FPT Software", board.companyName());
        assertEquals(6, board.columns().size());
        assertEquals(ApplicationStatus.SUBMITTED, board.columns().get(0).status());
        assertEquals(1, board.columns().get(0).count());
        assertEquals("Nguyễn Văn An", board.columns().get(0).items().get(0).candidateName());
        assertEquals(100, board.columns().get(0).items().get(0).matchScore());

        assertEquals(ApplicationStatus.INTERVIEW, board.columns().get(2).status());
        assertEquals(1, board.columns().get(2).count());
        assertEquals(50, board.columns().get(2).items().get(0).matchScore());
        assertEquals(
                Instant.parse("2026-12-05T10:00:00Z"),
                board.columns().get(2).items().get(0).nextInterviewAt().toInstant());

        assertEquals(0, board.columns().get(5).count());

        verify(applicationRepository, times(1)).findBoardRowsByJobId(eq(2L), eq(now));
        verify(identityPublicService, times(1)).getUsersByIds(Set.of(1L, 3L));
        verify(jobVerificationClient, times(1)).getJobRequiredSkills(2L);
        verify(candidatePublicService, times(1)).getVerifiedSkillScoresByUserIds(Set.of(1L, 3L));
        verifyNoMoreInteractions(
                applicationRepository, identityPublicService, candidatePublicService);
    }

    @Test
    @DisplayName("Skips candidate skill score lookup when job has no required skills")
    void skipsSkillScoreLookupWhenJobHasNoSkills() {
        UserPrincipal hr2 = new UserPrincipal(5L, "hr2@rikkeijobs.test", "HR", 2L, false);
        JobSummaryDto job2 =
                new JobSummaryDto(2L, "Generalist", 2L, "FPT Software", "APPROVED", null);
        OffsetDateTime now = OffsetDateTime.now(fixedClock);
        BoardApplicationProjection row1 =
                row(4L, 1L, "SUBMITTED", Instant.parse("2026-12-01T08:00:00Z"), null);

        when(jobVerificationClient.getJobSummary(2L)).thenReturn(job2);
        when(applicationRepository.findBoardRowsByJobId(2L, now)).thenReturn(List.of(row1));
        when(identityPublicService.getUsersByIds(Set.of(1L)))
                .thenReturn(
                        Map.of(
                                1L,
                                new UserSummaryDto(
                                        1L, "Nguyễn Văn An", "candidate1@rikkeijobs.test")));
        when(jobVerificationClient.getJobRequiredSkills(2L)).thenReturn(List.of());

        JobBoardResponse board = service.getJobBoard(2L, hr2);

        assertEquals(0, board.columns().get(0).items().get(0).matchScore());
        verify(candidatePublicService, never()).getVerifiedSkillScoresByUserIds(any());
    }

    @Test
    @DisplayName(
            "Blocks HR of another company with 404 NOT_FOUND, skips hydration on empty rows, and marks STAFF readOnly = true")
    void enforcesOwnershipAndReadOnlyForStaff() {
        UserPrincipal hr1 = new UserPrincipal(4L, "hr1@rikkeijobs.test", "HR", 1L, false);
        UserPrincipal staff = new UserPrincipal(7L, "staff1@rikkeijobs.test", "STAFF", null, false);
        JobSummaryDto job2 =
                new JobSummaryDto(
                        2L,
                        "Fresher Java Developer",
                        2L,
                        "FPT Software",
                        "APPROVED",
                        OffsetDateTime.parse("2027-01-01T00:00:00Z"));
        OffsetDateTime now = OffsetDateTime.now(fixedClock);

        when(jobVerificationClient.getJobSummary(2L)).thenReturn(job2);

        ResourceNotFoundException crossCompanyEx =
                assertThrows(ResourceNotFoundException.class, () -> service.getJobBoard(2L, hr1));
        assertEquals("Không tìm thấy vị trí tuyển dụng.", crossCompanyEx.getMessage());

        when(applicationRepository.findBoardRowsByJobId(2L, now)).thenReturn(List.of());

        JobBoardResponse staffBoard = service.getJobBoard(2L, staff);
        assertTrue(staffBoard.readOnly());
        assertEquals(6, staffBoard.columns().size());
        verifyNoInteractions(identityPublicService, candidatePublicService);
        verify(jobVerificationClient, never()).getJobRequiredSkills(2L);
    }

    private static BoardApplicationProjection row(
            Long appId, Long userId, String status, Instant appliedAt, Instant nextInterviewAt) {
        return new BoardApplicationProjection() {
            @Override
            public Long getApplicationId() {
                return appId;
            }

            @Override
            public Long getCandidateUserId() {
                return userId;
            }

            @Override
            public String getStatus() {
                return status;
            }

            @Override
            public Instant getAppliedAt() {
                return appliedAt;
            }

            @Override
            public Instant getNextInterviewAt() {
                return nextInterviewAt;
            }
        };
    }
}
