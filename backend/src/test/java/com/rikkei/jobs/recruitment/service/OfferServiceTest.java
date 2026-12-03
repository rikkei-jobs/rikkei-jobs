package com.rikkei.jobs.recruitment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.JobRecruitmentInfoDto;
import com.rikkei.jobs.company.service.JobRecruitmentQueryService;
import com.rikkei.jobs.identity.MutableClock;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.CreateOfferRequest;
import com.rikkei.jobs.recruitment.dto.DeclineOfferRequest;
import com.rikkei.jobs.recruitment.dto.OfferResponse;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.EmploymentRecord;
import com.rikkei.jobs.recruitment.model.InterviewResult;
import com.rikkei.jobs.recruitment.model.InterviewRound;
import com.rikkei.jobs.recruitment.model.Offer;
import com.rikkei.jobs.recruitment.model.OfferStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.ApplicationStatusHistoryRepository;
import com.rikkei.jobs.recruitment.repository.EmploymentRecordRepository;
import com.rikkei.jobs.recruitment.repository.InterviewRoundRepository;
import com.rikkei.jobs.recruitment.repository.OfferRepository;
import com.rikkei.jobs.recruitment.service.impl.OfferServiceImpl;
import com.rikkei.jobs.recruitment.service.impl.RecruitmentMailService;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("UT-07 OfferService Unit Tests")
class OfferServiceTest {

    private static final Instant NOW_INSTANT = Instant.parse("2026-12-03T10:00:00Z");

    @Mock private OfferRepository offerRepository;
    @Mock private ApplicationRepository applicationRepository;
    @Mock private InterviewRoundRepository interviewRoundRepository;
    @Mock private ApplicationStatusHistoryRepository historyRepository;
    @Mock private EmploymentRecordRepository employmentRecordRepository;
    @Mock private JobRecruitmentQueryService jobRecruitmentQueryService;
    @Mock private IdentityPublicService identityPublicService;
    @Mock private RecruitmentMailService recruitmentMailService;

    private MutableClock clock;
    private OfferServiceImpl offerService;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(NOW_INSTANT, ZoneOffset.UTC);
        offerService =
                new OfferServiceImpl(
                        offerRepository,
                        applicationRepository,
                        interviewRoundRepository,
                        historyRepository,
                        employmentRecordRepository,
                        jobRecruitmentQueryService,
                        identityPublicService,
                        recruitmentMailService,
                        clock);
    }

    @Test
    @DisplayName(
            "Rejects sending offer with 409 when last round is not PASS or status != INTERVIEW")
    void sendOfferFails409WhenNotEligible() {
        Application app =
                new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(5L);
        UserPrincipal hr = new UserPrincipal(4L, "hr@company.test", "HR", 1L, false);
        JobRecruitmentInfoDto job =
                new JobRecruitmentInfoDto(
                        1L, "Java Dev", 1L, "ABC Company", "HN", "20M", "APPROVED", null);

        InterviewRound pendingRound =
                new InterviewRound(5L, 1, "Round 1", "i@a.test", OffsetDateTime.now(clock));
        pendingRound.setResult(InterviewResult.PENDING);

        when(applicationRepository.findById(5L)).thenReturn(Optional.of(app));
        when(jobRecruitmentQueryService.getJobById(1L)).thenReturn(job);
        when(offerRepository.findByApplicationId(5L)).thenReturn(Optional.empty());
        when(interviewRoundRepository.findByApplicationIdOrderByRoundNoAsc(5L))
                .thenReturn(List.of(pendingRound));

        CreateOfferRequest req =
                new CreateOfferRequest(
                        "Backend Developer",
                        "25M VND",
                        LocalDate.of(2026, 12, 20),
                        "Ha Noi",
                        null,
                        OffsetDateTime.now(clock).plusDays(5));

        assertThrows(ConflictException.class, () -> offerService.sendOffer(5L, hr, req));
    }

    @Test
    @DisplayName("Sends offer cleanly when INTERVIEW and last round PASS")
    void sendOfferSucceeds() {
        Application app =
                new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(5L);
        UserPrincipal hr = new UserPrincipal(4L, "hr@company.test", "HR", 1L, false);
        JobRecruitmentInfoDto job =
                new JobRecruitmentInfoDto(
                        1L, "Java Dev", 1L, "ABC Company", "HN", "20M", "APPROVED", null);

        InterviewRound passRound =
                new InterviewRound(5L, 1, "Round 1", "i@a.test", OffsetDateTime.now(clock));
        passRound.setResult(InterviewResult.PASS);

        when(applicationRepository.findById(5L)).thenReturn(Optional.of(app));
        when(jobRecruitmentQueryService.getJobById(1L)).thenReturn(job);
        when(jobRecruitmentQueryService.getCompanyNamesByIds(List.of(1L)))
                .thenReturn(Map.of(1L, "ABC Company"));
        when(offerRepository.findByApplicationId(5L)).thenReturn(Optional.empty());
        when(interviewRoundRepository.findByApplicationIdOrderByRoundNoAsc(5L))
                .thenReturn(List.of(passRound));
        when(offerRepository.save(any(Offer.class)))
                .thenAnswer(
                        inv -> {
                            Offer o = inv.getArgument(0);
                            o.setId(99L);
                            return o;
                        });
        when(identityPublicService.getUserById(10L))
                .thenReturn(new UserSummaryDto(10L, "An", "an@test.vn"));

        CreateOfferRequest req =
                new CreateOfferRequest(
                        "Backend Developer",
                        "25M VND",
                        LocalDate.of(2026, 12, 20),
                        "Ha Noi",
                        "Welcome",
                        OffsetDateTime.now(clock).plusDays(5));

        OfferResponse res = offerService.sendOffer(5L, hr, req);
        assertEquals(OfferStatus.SENT, res.status());
        assertEquals(ApplicationStatus.OFFER, app.getStatus());
        verify(historyRepository).save(any());
        verify(recruitmentMailService)
                .sendOfferSentEmail(any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    @DisplayName("Returns 404 when another candidate opens or responds to someone else's offer")
    void crossCandidateOfferThrows404() {
        Application app = new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.OFFER);
        app.setId(5L);
        Offer offer =
                new Offer(
                        5L,
                        "Backend Developer",
                        "20M",
                        LocalDate.of(2026, 12, 20),
                        "HN",
                        null,
                        OffsetDateTime.now(clock).plusDays(3));
        offer.setId(77L);

        when(offerRepository.findById(77L)).thenReturn(Optional.of(offer));
        when(applicationRepository.findById(5L)).thenReturn(Optional.of(app));

        assertThrows(
                ResourceNotFoundException.class, () -> offerService.getMyOfferDetail(77L, 999L));
        assertThrows(ResourceNotFoundException.class, () -> offerService.acceptMyOffer(77L, 999L));
    }

    @Test
    @DisplayName("Accepting expired offer throws 409 and marks EXPIRED / REJECTED")
    void acceptExpiredOfferThrows409() {
        Application app = new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.OFFER);
        app.setId(5L);
        Offer offer =
                new Offer(
                        5L,
                        "Backend Developer",
                        "20M",
                        LocalDate.of(2026, 12, 20),
                        "HN",
                        null,
                        OffsetDateTime.now(clock).minusMinutes(5));
        offer.setId(77L);

        when(offerRepository.findById(77L)).thenReturn(Optional.of(offer));
        when(applicationRepository.findById(5L)).thenReturn(Optional.of(app));

        assertThrows(ConflictException.class, () -> offerService.acceptMyOffer(77L, 10L));
        assertEquals(OfferStatus.EXPIRED, offer.getStatus());
        assertEquals(ApplicationStatus.REJECTED, app.getStatus());
    }

    @Test
    @DisplayName("Declining offer requires non-blank reason and marks DECLINED / REJECTED")
    void declineOfferValidationAndUpdate() {
        Application app = new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.OFFER);
        app.setId(5L);
        Offer offer =
                new Offer(
                        5L,
                        "Backend Developer",
                        "20M",
                        LocalDate.of(2026, 12, 20),
                        "HN",
                        null,
                        OffsetDateTime.now(clock).plusDays(2));
        offer.setId(77L);

        when(offerRepository.findById(77L)).thenReturn(Optional.of(offer));
        when(applicationRepository.findById(5L)).thenReturn(Optional.of(app));
        assertThrows(
                ValidationException.class,
                () -> offerService.declineMyOffer(77L, 10L, new DeclineOfferRequest("   ")));

        when(offerRepository.save(any(Offer.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jobRecruitmentQueryService.getJobById(1L))
                .thenReturn(
                        new JobRecruitmentInfoDto(
                                1L, "Java Dev", 1L, "ABC Company", "HN", "20M", "APPROVED", null));
        when(jobRecruitmentQueryService.getCompanyNamesByIds(List.of(1L)))
                .thenReturn(Map.of(1L, "ABC Company"));
        when(identityPublicService.getUserById(10L))
                .thenReturn(new UserSummaryDto(10L, "An", "an@test.vn"));

        OfferResponse res =
                offerService.declineMyOffer(77L, 10L, new DeclineOfferRequest("Chọn hướng khác"));
        assertEquals(OfferStatus.DECLINED, res.status());
        assertEquals("Chọn hướng khác", res.declineReason());
        assertEquals(ApplicationStatus.REJECTED, app.getStatus());
    }

    @Test
    @DisplayName(
            "Accepting offer sets HIRED, creates EmploymentRecord, and confirmOnboard sets confirmedAt")
    void acceptAndConfirmOnboardFlow() {
        Application app = new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.OFFER);
        app.setId(5L);
        Offer offer =
                new Offer(
                        5L,
                        "Backend Developer",
                        "25M",
                        LocalDate.of(2026, 12, 20),
                        "HN",
                        null,
                        OffsetDateTime.now(clock).plusDays(2));
        offer.setId(77L);

        when(offerRepository.findById(77L)).thenReturn(Optional.of(offer));
        when(applicationRepository.findById(5L)).thenReturn(Optional.of(app));
        when(offerRepository.save(any(Offer.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jobRecruitmentQueryService.getJobById(1L))
                .thenReturn(
                        new JobRecruitmentInfoDto(
                                1L, "Java Dev", 1L, "ABC Company", "HN", "25M", "APPROVED", null));
        when(jobRecruitmentQueryService.getCompanyNamesByIds(List.of(1L)))
                .thenReturn(Map.of(1L, "ABC Company"));
        when(identityPublicService.getUserById(10L))
                .thenReturn(new UserSummaryDto(10L, "An", "an@test.vn"));
        when(employmentRecordRepository.findByApplicationId(5L)).thenReturn(Optional.empty());
        when(employmentRecordRepository.save(any(EmploymentRecord.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        OfferResponse accepted = offerService.acceptMyOffer(77L, 10L);
        assertEquals(OfferStatus.ACCEPTED, accepted.status());
        assertEquals(ApplicationStatus.HIRED, app.getStatus());
        verify(employmentRecordRepository).save(any(EmploymentRecord.class));

        // Now HR confirms onboard
        UserPrincipal hr = new UserPrincipal(4L, "hr@company.test", "HR", 1L, false);
        EmploymentRecord storedRec =
                new EmploymentRecord(
                        10L, 1L, 1L, 5L, "Backend Developer", LocalDate.of(2026, 12, 20));
        when(offerRepository.findByApplicationId(5L)).thenReturn(Optional.of(offer));
        when(employmentRecordRepository.findByApplicationId(5L)).thenReturn(Optional.of(storedRec));

        OfferResponse onboarded = offerService.confirmOnboard(5L, hr);
        assertNotNull(onboarded.confirmedAt());
    }
}
