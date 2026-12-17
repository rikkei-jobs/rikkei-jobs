package com.rikkei.jobs.recruitment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.JobApplicationInfoDto;
import com.rikkei.jobs.company.dto.JobDetailDto;
import com.rikkei.jobs.company.service.JobQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.JobMatchResponse;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.service.impl.JobMatchTxService;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("DN-06 JobMatchService Unit Tests")
class JobMatchServiceTest {

    @Mock private JobMatchTxService jobMatchTxService;
    @Mock private JobQueryService jobQueryService;
    @Mock private CandidatePublicService candidatePublicService;
    @Mock private IdentityPublicService identityPublicService;
    @Mock private ApplicationRepository applicationRepository;

    private JobMatchService service;

    @BeforeEach
    void setUp() {
        service =
                new JobMatchService(
                        jobMatchTxService,
                        jobQueryService,
                        candidatePublicService,
                        identityPublicService,
                        applicationRepository);
    }

    @Test
    @DisplayName("Cache hit returns cached match without calling computeAndCache")
    void cacheHitSkipsRecompute() {
        JobMatchResponse cached =
                new JobMatchResponse(1L, 2L, 85, false, List.of(), List.of(), OffsetDateTime.now());
        when(jobMatchTxService.findFresh(1L, 2L)).thenReturn(Optional.of(cached));

        JobMatchResponse result = service.getOrComputeMatch(1L, 2L);

        assertEquals(85, result.score());
        verify(jobMatchTxService, never()).computeAndCache(anyLong(), anyLong());
    }

    @Test
    @DisplayName("Cache miss or stale entry delegates to computeAndCache")
    void cacheMissTriggersComputeAndCache() {
        JobMatchResponse computed =
                new JobMatchResponse(1L, 2L, 70, false, List.of(), List.of(), OffsetDateTime.now());
        when(jobMatchTxService.findFresh(1L, 2L)).thenReturn(Optional.empty());
        when(jobMatchTxService.computeAndCache(1L, 2L)).thenReturn(computed);

        JobMatchResponse result = service.getOrComputeMatch(1L, 2L);

        assertEquals(70, result.score());
        verify(jobMatchTxService).computeAndCache(1L, 2L);
    }

    @Test
    @DisplayName("/match/me rejects non-positive jobId with 400 ValidationException")
    void matchMeRejectsNonPositiveJobId() {
        UserPrincipal candidate =
                new UserPrincipal(1L, "candidate1@rikkeijobs.test", "CANDIDATE", null, false);
        assertThrows(ValidationException.class, () -> service.getCandidateMatch(0L, candidate));
        assertThrows(ValidationException.class, () -> service.getCandidateMatch(-5L, candidate));
    }

    @Test
    @DisplayName("/match/me checks open public job (incl. company LOCKED guard) before scoring")
    void matchMeRequiresOpenPublicJob() {
        UserPrincipal candidate =
                new UserPrincipal(1L, "candidate1@rikkeijobs.test", "CANDIDATE", null, false);
        when(jobQueryService.getOpenPublicJob(1L))
                .thenReturn(
                        new JobDetailDto(
                                1L,
                                "Java",
                                "Co",
                                "HN",
                                "15M",
                                OffsetDateTime.now().plusDays(10),
                                "Desc",
                                List.of(),
                                1L,
                                "Java Dev",
                                "JUNIOR",
                                "FULLTIME",
                                null,
                                null,
                                1,
                                "HN",
                                null,
                                "ONSITE",
                                null,
                                null,
                                null,
                                null,
                                "APPROVED",
                                "APPROVED",
                                false,
                                null,
                                null,
                                OffsetDateTime.now(),
                                OffsetDateTime.now(),
                                List.of()));
        JobMatchResponse cached =
                new JobMatchResponse(1L, 1L, 85, false, List.of(), List.of(), OffsetDateTime.now());
        when(jobMatchTxService.findFresh(1L, 1L)).thenReturn(Optional.of(cached));

        JobMatchResponse result = service.getCandidateMatch(1L, candidate);

        assertEquals(85, result.score());
        verify(jobQueryService).getOpenPublicJob(1L);
    }

    @Test
    @DisplayName("/match/{userId} enforces HS-05 privacy and anti-IDOR for HR and allows STAFF")
    void matchForViewerEnforcesPrivacyAndAntiIdor() {
        UserPrincipal hr = new UserPrincipal(4L, "hr1@rikkeijobs.test", "HR", 1L, false);
        UserPrincipal crossCompanyHr =
                new UserPrincipal(5L, "hr2@rikkeijobs.test", "HR", 2L, false);
        UserPrincipal staff = new UserPrincipal(7L, "staff1@rikkeijobs.test", "STAFF", null, false);

        JobApplicationInfoDto company1Job =
                new JobApplicationInfoDto(
                        1L, "Java", 1L, "Co1", "DRAFT", OffsetDateTime.now().plusDays(5));
        when(jobQueryService.findJobForApplication(1L)).thenReturn(Optional.of(company1Job));
        when(identityPublicService.isCandidate(1L)).thenReturn(true);
        when(identityPublicService.isCandidate(4L)).thenReturn(false);

        // Private candidate without application -> 404 for HR
        when(candidatePublicService.isProfilePublic(1L)).thenReturn(false);
        when(applicationRepository.existsByJobIdAndUserId(1L, 1L)).thenReturn(false);
        assertThrows(
                ResourceNotFoundException.class,
                () -> service.getCandidateMatchForViewer(1L, 1L, hr));

        // Cross-company HR -> 404
        assertThrows(
                ResourceNotFoundException.class,
                () -> service.getCandidateMatchForViewer(1L, 1L, crossCompanyHr));

        // Non-CANDIDATE target -> 404
        assertThrows(
                ResourceNotFoundException.class,
                () -> service.getCandidateMatchForViewer(1L, 4L, hr));

        // Invalid path params -> 400
        assertThrows(
                ValidationException.class, () -> service.getCandidateMatchForViewer(0L, 1L, hr));
        assertThrows(
                ValidationException.class, () -> service.getCandidateMatchForViewer(1L, 0L, hr));

        // Private candidate WITH application -> 200 for HR
        when(applicationRepository.existsByJobIdAndUserId(1L, 1L)).thenReturn(true);
        JobMatchResponse expected =
                new JobMatchResponse(1L, 1L, 85, false, List.of(), List.of(), OffsetDateTime.now());
        when(jobMatchTxService.findFresh(1L, 1L)).thenReturn(Optional.of(expected));
        assertEquals(85, service.getCandidateMatchForViewer(1L, 1L, hr).score());

        // STAFF can view even when private & not applied
        assertEquals(85, service.getCandidateMatchForViewer(1L, 1L, staff).score());
    }
}
