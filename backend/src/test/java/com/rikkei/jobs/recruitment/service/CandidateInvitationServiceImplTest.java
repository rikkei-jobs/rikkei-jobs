package com.rikkei.jobs.recruitment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.JobApplicationInfoDto;
import com.rikkei.jobs.company.service.JobQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.CandidateInvitationDto;
import com.rikkei.jobs.recruitment.model.JobInvitation;
import com.rikkei.jobs.recruitment.repository.JobInvitationRepository;
import com.rikkei.jobs.recruitment.service.impl.CandidateInvitationServiceImpl;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
@DisplayName("CandidateInvitationServiceImpl Unit Tests")
class CandidateInvitationServiceImplTest {

    private static final Instant NOW_INSTANT = Instant.parse("2026-10-15T08:00:00Z");
    private static final OffsetDateTime NOW = OffsetDateTime.ofInstant(NOW_INSTANT, ZoneOffset.UTC);

    @Mock private JobInvitationRepository jobInvitationRepository;
    @Mock private JobQueryService jobQueryService;

    private CandidateInvitationServiceImpl service;
    private UserPrincipal candidatePrincipal;

    @BeforeEach
    void setUp() {
        service =
                new CandidateInvitationServiceImpl(
                        jobInvitationRepository,
                        jobQueryService,
                        Clock.fixed(NOW_INSTANT, ZoneOffset.UTC));
        candidatePrincipal =
                new UserPrincipal(2L, "cand2@rikkeijobs.test", "CANDIDATE", null, false);
    }

    @Test
    @DisplayName(
            "listMyInvitations sets jobEligibleToApply accurately based on APPROVED, deadline, and company lock")
    void testListMyInvitationsComputesEligibility() {
        JobInvitation openInv =
                new JobInvitation(1L, 2L, "Moi ung tuyen #1", 4L, NOW.minusHours(2));
        ReflectionTestUtils.setField(openInv, "id", 10L);
        JobInvitation expiredInv =
                new JobInvitation(12L, 2L, "Moi ung tuyen #12", 5L, NOW.minusDays(1));
        ReflectionTestUtils.setField(expiredInv, "id", 11L);
        JobInvitation lockedInv =
                new JobInvitation(2L, 2L, "Moi ung tuyen #2", 5L, NOW.minusHours(5));
        ReflectionTestUtils.setField(lockedInv, "id", 12L);

        when(jobInvitationRepository.findByUserIdOrderByCreatedAtDescIdDesc(2L))
                .thenReturn(List.of(openInv, expiredInv, lockedInv));
        when(jobQueryService.findJobSummariesByIds(Set.of(1L, 12L, 2L)))
                .thenReturn(
                        Map.of(
                                1L,
                                new JobApplicationInfoDto(
                                        1L,
                                        "Java Dev",
                                        1L,
                                        "RikkeiSoft",
                                        "APPROVED",
                                        NOW.plusDays(5)),
                                12L,
                                new JobApplicationInfoDto(
                                        12L,
                                        "QA Lead",
                                        2L,
                                        "Partner Co",
                                        "APPROVED",
                                        NOW.minusDays(1)),
                                2L,
                                new JobApplicationInfoDto(
                                        2L,
                                        "React Dev",
                                        3L,
                                        "Locked Co",
                                        "APPROVED",
                                        NOW.plusDays(3))));
        when(jobQueryService.findCompanyLockStatusesByIds(Set.of(1L, 2L, 3L)))
                .thenReturn(Map.of(1L, false, 2L, false, 3L, true));

        List<CandidateInvitationDto> result = service.listMyInvitations(candidatePrincipal);

        assertEquals(3, result.size());
        assertTrue(result.get(0).jobEligibleToApply());
        assertFalse(result.get(1).jobEligibleToApply());
        assertFalse(result.get(2).jobEligibleToApply());
    }

    @Test
    @DisplayName("declineInvitation transitions SENT to DECLINED and rejects non-SENT with 409")
    void testDeclineInvitationTransitionsAndRejectsInvalidState() {
        JobInvitation sentInv = new JobInvitation(1L, 2L, "Moi ung tuyen", 4L, NOW.minusHours(2));
        ReflectionTestUtils.setField(sentInv, "id", 20L);
        when(jobInvitationRepository.findByIdAndUserIdForUpdate(20L, 2L))
                .thenReturn(Optional.of(sentInv));
        when(jobInvitationRepository.saveAndFlush(any(JobInvitation.class))).thenReturn(sentInv);
        when(jobQueryService.findJobForApplication(1L))
                .thenReturn(
                        Optional.of(
                                new JobApplicationInfoDto(
                                        1L,
                                        "Java Dev",
                                        1L,
                                        "RikkeiSoft",
                                        "APPROVED",
                                        NOW.plusDays(5))));
        when(jobQueryService.isCompanyLocked(1L)).thenReturn(false);

        CandidateInvitationDto declined = service.declineInvitation(candidatePrincipal, 20L);
        assertEquals("DECLINED", declined.status());

        ConflictException ex =
                assertThrows(
                        ConflictException.class,
                        () -> service.declineInvitation(candidatePrincipal, 20L));
        assertEquals("INVITATION_STATE_CONFLICT", ex.getCode());
    }

    @Test
    @DisplayName(
            "declineInvitation validates positive ID (400) and hides other user's invitation (404)")
    void testDeclineInvitationValidationAndAntiIdor() {
        assertThrows(
                ValidationException.class, () -> service.declineInvitation(candidatePrincipal, 0L));
        when(jobInvitationRepository.findByIdAndUserIdForUpdate(999L, 2L))
                .thenReturn(Optional.empty());
        assertThrows(
                ResourceNotFoundException.class,
                () -> service.declineInvitation(candidatePrincipal, 999L));
    }
}
