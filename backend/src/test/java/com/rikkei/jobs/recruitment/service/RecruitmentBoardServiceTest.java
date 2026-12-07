package com.rikkei.jobs.recruitment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.company.dto.JobRecruitmentInfoDto;
import com.rikkei.jobs.company.service.JobRecruitmentQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.JobBoardResponse;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.BoardApplicationProjection;
import com.rikkei.jobs.recruitment.service.impl.RecruitmentBoardServiceImpl;
import java.time.Instant;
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

    @Mock private ApplicationRepository applicationRepository;
    @Mock private JobRecruitmentQueryService jobRecruitmentQueryService;
    @Mock private IdentityPublicService identityPublicService;

    private RecruitmentBoardServiceImpl service;

    @BeforeEach
    void setUp() {
        service =
                new RecruitmentBoardServiceImpl(
                        applicationRepository, jobRecruitmentQueryService, identityPublicService);
    }

    @Test
    @DisplayName(
            "Groups applications into 6 columns with single board query and batch user lookup (no N+1)")
    void buildsSixColumnBoardWithoutNPlusOne() {
        UserPrincipal hr2 = new UserPrincipal(5L, "hr2@rikkeijobs.test", "HR", 2L, false);
        JobRecruitmentInfoDto job2 =
                new JobRecruitmentInfoDto(
                        2L,
                        "Fresher Java Developer",
                        2L,
                        "FPT Software",
                        "Đà Nẵng",
                        "10M",
                        "APPROVED",
                        null);

        BoardApplicationProjection row1 =
                row(4L, 1L, "SUBMITTED", Instant.parse("2026-12-01T08:00:00Z"), null);
        BoardApplicationProjection row2 =
                row(
                        8L,
                        3L,
                        "INTERVIEW",
                        Instant.parse("2026-12-02T09:00:00Z"),
                        Instant.parse("2026-12-05T10:00:00Z"));

        when(jobRecruitmentQueryService.getJobById(2L)).thenReturn(job2);
        when(applicationRepository.findBoardRowsByJobId(2L)).thenReturn(List.of(row1, row2));
        when(identityPublicService.getUsersByIds(Set.of(1L, 3L)))
                .thenReturn(
                        Map.of(
                                1L,
                                new UserSummaryDto(
                                        1L, "Nguyễn Văn An", "candidate1@rikkeijobs.test"),
                                3L,
                                new UserSummaryDto(
                                        3L, "Lê Minh Châu", "candidate3@rikkeijobs.test")));

        JobBoardResponse board = service.getJobBoard(2L, hr2);

        assertFalse(board.readOnly());
        assertEquals(6, board.columns().size());
        assertEquals(ApplicationStatus.SUBMITTED, board.columns().get(0).status());
        assertEquals(1, board.columns().get(0).count());
        assertEquals("Nguyễn Văn An", board.columns().get(0).items().get(0).candidateName());

        assertEquals(ApplicationStatus.INTERVIEW, board.columns().get(2).status());
        assertEquals(1, board.columns().get(2).count());
        assertEquals(
                Instant.parse("2026-12-05T10:00:00Z"),
                board.columns().get(2).items().get(0).nextInterviewAt().toInstant());

        assertEquals(0, board.columns().get(5).count());

        verify(applicationRepository, times(1)).findBoardRowsByJobId(eq(2L));
        verify(identityPublicService, times(1)).getUsersByIds(Set.of(1L, 3L));
        verifyNoMoreInteractions(applicationRepository, identityPublicService);
    }

    @Test
    @DisplayName("Blocks HR of another company with 404 NOT_FOUND and marks STAFF readOnly = true")
    void enforcesOwnershipAndReadOnlyForStaff() {
        UserPrincipal hr1 = new UserPrincipal(4L, "hr1@rikkeijobs.test", "HR", 1L, false);
        UserPrincipal staff = new UserPrincipal(7L, "staff1@rikkeijobs.test", "STAFF", null, false);
        JobRecruitmentInfoDto job2 =
                new JobRecruitmentInfoDto(
                        2L,
                        "Fresher Java Developer",
                        2L,
                        "FPT Software",
                        "Đà Nẵng",
                        "10M",
                        "APPROVED",
                        null);

        when(jobRecruitmentQueryService.getJobById(2L)).thenReturn(job2);

        assertThrows(ResourceNotFoundException.class, () -> service.getJobBoard(2L, hr1));

        when(applicationRepository.findBoardRowsByJobId(2L)).thenReturn(List.of());

        JobBoardResponse staffBoard = service.getJobBoard(2L, staff);
        assertTrue(staffBoard.readOnly());
        assertEquals(6, staffBoard.columns().size());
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
