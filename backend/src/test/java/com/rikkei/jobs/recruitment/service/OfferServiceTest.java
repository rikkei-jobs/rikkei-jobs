package com.rikkei.jobs.recruitment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.MutableClock;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.CreateOfferRequest;
import com.rikkei.jobs.recruitment.dto.DeclineOfferRequest;
import com.rikkei.jobs.recruitment.dto.OfferResponse;
import com.rikkei.jobs.recruitment.integration.JobSummaryDto;
import com.rikkei.jobs.recruitment.integration.JobVerificationClient;
import com.rikkei.jobs.recruitment.integration.OfferSentNotificationEvent;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.EmploymentRecord;
import com.rikkei.jobs.recruitment.model.Offer;
import com.rikkei.jobs.recruitment.model.OfferStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.ApplicationStatusHistoryRepository;
import com.rikkei.jobs.recruitment.repository.EmploymentRecordRepository;
import com.rikkei.jobs.recruitment.repository.OfferRepository;
import com.rikkei.jobs.recruitment.repository.OfferRepository.OverdueOfferRef;
import com.rikkei.jobs.recruitment.service.impl.OfferExpirationTxService;
import com.rikkei.jobs.recruitment.service.impl.OfferServiceImpl;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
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
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

@ExtendWith(MockitoExtension.class)
@DisplayName("UT-07 OfferService Unit Tests")
class OfferServiceTest {

    private static final Instant NOW_INSTANT = Instant.parse("2026-12-03T10:00:00Z");

    @Mock private OfferRepository offerRepository;
    @Mock private ApplicationRepository applicationRepository;
    @Mock private ApplicationStatusHistoryRepository historyRepository;
    @Mock private EmploymentRecordRepository employmentRecordRepository;
    @Mock private JobVerificationClient jobVerificationClient;
    @Mock private IdentityPublicService identityPublicService;
    @Mock private RecruitmentProcessService recruitmentProcessService;
    @Mock private OfferExpirationTxService offerExpirationTxService;
    @Mock private ApplicationEventPublisher eventPublisher;

    private MutableClock clock;
    private OfferServiceImpl offerService;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(NOW_INSTANT, ZoneOffset.UTC);
        offerService =
                new OfferServiceImpl(
                        offerRepository,
                        applicationRepository,
                        historyRepository,
                        employmentRecordRepository,
                        jobVerificationClient,
                        identityPublicService,
                        recruitmentProcessService,
                        offerExpirationTxService,
                        eventPublisher,
                        clock);
    }

    @Test
    @DisplayName(
            "Rejects sending offer with 409 OFFER_NOT_ELIGIBLE when RecruitmentProcessService disallows")
    void sendOfferFails409WhenNotEligible() {
        Application app =
                new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(5L);
        UserPrincipal hr = new UserPrincipal(4L, "hr@company.test", "HR", 1L, false);
        JobSummaryDto job = jobSummary(1L, 1L);

        when(applicationRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(app));
        when(jobVerificationClient.getJobSummary(1L)).thenReturn(job);
        when(offerRepository.findByApplicationId(5L)).thenReturn(Optional.empty());
        when(recruitmentProcessService.isOfferAllowed(5L)).thenReturn(false);

        CreateOfferRequest req =
                new CreateOfferRequest(
                        "Java Dev",
                        "20M",
                        LocalDate.of(2026, 12, 15),
                        "HN",
                        null,
                        OffsetDateTime.now(clock).plusDays(3));

        ConflictException ex =
                assertThrows(ConflictException.class, () -> offerService.sendOffer(5L, hr, req));
        assertEquals("OFFER_NOT_ELIGIBLE", ex.getCode());
    }

    @Test
    @DisplayName(
            "Rejects sending offer with 409 OFFER_ALREADY_EXISTS when application already has offer")
    void sendOfferFails409WhenAlreadyExists() {
        Application app = new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.OFFER);
        app.setId(5L);
        UserPrincipal hr = new UserPrincipal(4L, "hr@company.test", "HR", 1L, false);
        JobSummaryDto job = jobSummary(1L, 1L);

        when(applicationRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(app));
        when(jobVerificationClient.getJobSummary(1L)).thenReturn(job);
        when(offerRepository.findByApplicationId(5L)).thenReturn(Optional.of(new Offer()));

        CreateOfferRequest req =
                new CreateOfferRequest(
                        "Java Dev",
                        "20M",
                        LocalDate.of(2026, 12, 15),
                        "HN",
                        null,
                        OffsetDateTime.now(clock).plusDays(3));

        ConflictException ex =
                assertThrows(ConflictException.class, () -> offerService.sendOffer(5L, hr, req));
        assertEquals("OFFER_ALREADY_EXISTS", ex.getCode());
    }

    @Test
    @DisplayName("Rejects cross-company HR sending offer with 404 IDOR guard")
    void sendOfferFails404WhenCrossCompanyHr() {
        Application app =
                new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(5L);
        UserPrincipal hrCompany2 = new UserPrincipal(9L, "hr2@company.test", "HR", 2L, false);

        when(applicationRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(app));
        when(jobVerificationClient.getJobSummary(1L)).thenReturn(jobSummary(1L, 1L));

        CreateOfferRequest req =
                new CreateOfferRequest(
                        "Java Dev",
                        "20M",
                        LocalDate.of(2026, 12, 15),
                        "HN",
                        null,
                        OffsetDateTime.now(clock).plusDays(3));

        assertThrows(
                ResourceNotFoundException.class, () -> offerService.sendOffer(5L, hrCompany2, req));
    }

    @Test
    @DisplayName("Rejects sending offer with 400 when responseDeadline is not strictly in future")
    void sendOfferFails400WhenDeadlineNotFuture() {
        Application app =
                new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(5L);
        UserPrincipal hr = new UserPrincipal(4L, "hr@company.test", "HR", 1L, false);

        when(applicationRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(app));
        when(jobVerificationClient.getJobSummary(1L)).thenReturn(jobSummary(1L, 1L));
        when(offerRepository.findByApplicationId(5L)).thenReturn(Optional.empty());
        when(recruitmentProcessService.isOfferAllowed(5L)).thenReturn(true);

        CreateOfferRequest reqAtNow =
                new CreateOfferRequest(
                        "Java Dev",
                        "20M",
                        LocalDate.of(2026, 12, 15),
                        "HN",
                        null,
                        OffsetDateTime.now(clock));

        assertThrows(ValidationException.class, () -> offerService.sendOffer(5L, hr, reqAtNow));
    }

    @Test
    @DisplayName(
            "sendOffer updates Application status=OFFER & updatedAt, persists Offer, and publishes OfferSentNotificationEvent")
    void sendOfferSuccessUpdatesAppAndPublishesEvent() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        Application app =
                new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(5L);
        app.setUpdatedAt(now.minusDays(1));
        UserPrincipal hr = new UserPrincipal(4L, "hr@company.test", "HR", 1L, false);
        JobSummaryDto job = jobSummary(1L, 1L);
        OffsetDateTime deadline = now.plusDays(4);

        when(applicationRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(app));
        when(jobVerificationClient.getJobSummary(1L)).thenReturn(job);
        when(offerRepository.findByApplicationId(5L)).thenReturn(Optional.empty());
        when(recruitmentProcessService.isOfferAllowed(5L)).thenReturn(true);
        when(offerRepository.saveAndFlush(any(Offer.class)))
                .thenAnswer(
                        inv -> {
                            Offer o = inv.getArgument(0);
                            o.setId(99L);
                            return o;
                        });
        when(identityPublicService.getUserById(10L))
                .thenReturn(new UserSummaryDto(10L, "Nguyen Van A", "a@candidate.test"));

        OfferResponse response =
                offerService.sendOffer(
                        5L,
                        hr,
                        new CreateOfferRequest(
                                " Backend Dev ",
                                " 25M ",
                                LocalDate.of(2026, 12, 20),
                                " Ha Noi ",
                                "   ",
                                deadline));

        assertEquals(99L, response.id());
        assertEquals(OfferStatus.SENT, response.status());
        assertEquals("Backend Dev", response.position());
        assertEquals(ApplicationStatus.OFFER, app.getStatus());
        assertEquals(now, app.getUpdatedAt());
        verify(applicationRepository).saveAndFlush(app);
        verify(historyRepository).save(any());

        ArgumentCaptor<OfferSentNotificationEvent> eventCaptor =
                ArgumentCaptor.forClass(OfferSentNotificationEvent.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        OfferSentNotificationEvent event = eventCaptor.getValue();
        assertEquals(99L, event.offerId());
        assertEquals(5L, event.applicationId());
        assertEquals(10L, event.candidateUserId());
        assertEquals("a@candidate.test", event.candidateEmail());
        assertEquals("Backend Dev", event.position());
        assertEquals("ABC Company", event.companyName());
    }

    @Test
    @DisplayName(
            "getMyOffers and getMyOfferDetail return effective EXPIRED after deadline without DB mutation and map confirmedAt")
    void getMyOffersComputesEffectiveExpiredWithoutMutatingDb() {
        OffsetDateTime createdAt = OffsetDateTime.now(clock);
        OffsetDateTime deadline = createdAt.plusHours(2);

        Application app = new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.OFFER);
        app.setId(5L);

        Offer overdueOffer =
                new Offer(
                        5L,
                        "Java Dev",
                        "20M",
                        LocalDate.of(2026, 12, 15),
                        "HN",
                        null,
                        deadline,
                        createdAt,
                        createdAt);
        overdueOffer.setId(10L);

        EmploymentRecord record =
                new EmploymentRecord(
                        10L,
                        1L,
                        1L,
                        5L,
                        "Java Dev",
                        LocalDate.of(2026, 12, 15),
                        createdAt,
                        createdAt);
        OffsetDateTime confirmedAt = createdAt.plusDays(1);
        record.setConfirmedAt(confirmedAt);

        when(applicationRepository.findByUserIdOrderByCreatedAtDescIdDesc(10L))
                .thenReturn(List.of(app));
        when(offerRepository.findByApplicationIdInOrderByCreatedAtDescIdDesc(Set.of(5L)))
                .thenReturn(List.of(overdueOffer));
        when(jobVerificationClient.getJobSummaries(Set.of(1L)))
                .thenReturn(Map.of(1L, jobSummary(1L, 1L)));
        when(employmentRecordRepository.findByApplicationIdIn(Set.of(5L)))
                .thenReturn(List.of(record));
        when(identityPublicService.getUserById(10L))
                .thenReturn(new UserSummaryDto(10L, "Candidate", "c@test.vn"));

        // Advance clock to exact responseDeadline (<= cutoff means expired)
        clock.setInstant(NOW_INSTANT.plus(Duration.ofHours(2)));

        List<OfferResponse> offers = offerService.getMyOffers(10L);
        assertEquals(1, offers.size());
        assertEquals(OfferStatus.EXPIRED, offers.get(0).status());
        assertEquals(confirmedAt, offers.get(0).confirmedAt());
        verify(offerRepository, never()).saveAndFlush(any());
        verify(applicationRepository, never()).saveAndFlush(any());

        when(offerRepository.findById(10L)).thenReturn(Optional.of(overdueOffer));
        when(applicationRepository.findById(5L)).thenReturn(Optional.of(app));
        when(jobVerificationClient.getJobSummary(1L)).thenReturn(jobSummary(1L, 1L));
        when(employmentRecordRepository.findByApplicationId(5L)).thenReturn(Optional.of(record));

        OfferResponse detail = offerService.getMyOfferDetail(10L, 10L);
        assertEquals(OfferStatus.EXPIRED, detail.status());
        assertEquals(confirmedAt, detail.confirmedAt());

        assertThrows(
                ResourceNotFoundException.class, () -> offerService.getMyOfferDetail(10L, 99L));
    }

    @Test
    @DisplayName(
            "acceptMyOffer acquires Application lock before Offer lock, sets HIRED + updatedAt, and creates EmploymentRecord")
    void acceptOfferTransitionsToHiredWithCanonicalLockOrder() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        Application app = new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.OFFER);
        app.setId(5L);
        app.setUpdatedAt(now.minusHours(5));

        Offer offer =
                new Offer(
                        5L,
                        "Java Dev",
                        "20M",
                        LocalDate.of(2026, 12, 15),
                        "HN",
                        null,
                        now.plusDays(2),
                        now.minusHours(1),
                        now.minusHours(1));
        offer.setId(10L);

        when(offerRepository.findApplicationIdById(10L)).thenReturn(Optional.of(5L));
        when(applicationRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(app));
        when(offerRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(offer));
        when(jobVerificationClient.getJobSummary(1L)).thenReturn(jobSummary(1L, 1L));
        when(offerRepository.saveAndFlush(any(Offer.class))).thenAnswer(inv -> inv.getArgument(0));
        when(employmentRecordRepository.findByApplicationId(5L)).thenReturn(Optional.empty());
        when(employmentRecordRepository.saveAndFlush(any(EmploymentRecord.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(identityPublicService.getUserById(10L))
                .thenReturn(new UserSummaryDto(10L, "Candidate", "c@test.vn"));

        OfferResponse response = offerService.acceptMyOffer(10L, 10L);

        assertEquals(OfferStatus.ACCEPTED, response.status());
        assertEquals(ApplicationStatus.HIRED, app.getStatus());
        assertEquals(now, app.getUpdatedAt());

        verify(offerRepository, never()).findById(any());
        InOrder lockOrder = inOrder(applicationRepository, offerRepository);
        lockOrder.verify(offerRepository).findApplicationIdById(10L);
        lockOrder.verify(applicationRepository).findByIdForUpdate(5L);
        lockOrder.verify(offerRepository).findByIdForUpdate(10L);

        ArgumentCaptor<EmploymentRecord> empCaptor =
                ArgumentCaptor.forClass(EmploymentRecord.class);
        verify(employmentRecordRepository).saveAndFlush(empCaptor.capture());
        assertEquals(1L, empCaptor.getValue().getCompanyId());
        assertEquals("Java Dev", empCaptor.getValue().getPosition());
    }

    @Test
    @DisplayName(
            "acceptMyOffer marks EXPIRED/REJECTED + updatedAt and throws 409 OFFER_EXPIRED when deadline passed")
    void acceptExpiredOfferThrows409() {
        OffsetDateTime pastDeadline = OffsetDateTime.now(clock).minusHours(1);
        OffsetDateTime now = OffsetDateTime.now(clock);
        Application app = new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.OFFER);
        app.setId(5L);
        Offer offer =
                new Offer(
                        5L,
                        "Java Dev",
                        "20M",
                        LocalDate.of(2026, 12, 15),
                        "HN",
                        null,
                        pastDeadline,
                        pastDeadline.minusDays(2),
                        pastDeadline.minusDays(2));
        offer.setId(10L);

        when(offerRepository.findApplicationIdById(10L)).thenReturn(Optional.of(5L));
        when(applicationRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(app));
        when(offerRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(offer));

        ConflictException ex =
                assertThrows(ConflictException.class, () -> offerService.acceptMyOffer(10L, 10L));
        assertEquals("OFFER_EXPIRED", ex.getCode());
        assertEquals(OfferStatus.EXPIRED, offer.getStatus());
        assertEquals(ApplicationStatus.REJECTED, app.getStatus());
        assertEquals(now, app.getUpdatedAt());
        verify(offerRepository, never()).findById(any());
        verify(employmentRecordRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName(
            "declineMyOffer rejects blank reason with 400 and transitions Application to REJECTED with updatedAt")
    void declineOfferValidatesReasonAndSetsRejected() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        Application app = new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.OFFER);
        app.setId(5L);
        Offer offer =
                new Offer(
                        5L,
                        "Java Dev",
                        "20M",
                        LocalDate.of(2026, 12, 15),
                        "HN",
                        null,
                        now.plusDays(2),
                        now.minusHours(1),
                        now.minusHours(1));
        offer.setId(10L);

        when(offerRepository.findApplicationIdById(10L)).thenReturn(Optional.of(5L));
        when(applicationRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(app));
        when(offerRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(offer));

        assertThrows(
                ValidationException.class,
                () -> offerService.declineMyOffer(10L, 10L, new DeclineOfferRequest("   ")));

        when(jobVerificationClient.getJobSummary(1L)).thenReturn(jobSummary(1L, 1L));
        when(offerRepository.saveAndFlush(any(Offer.class))).thenAnswer(inv -> inv.getArgument(0));
        when(identityPublicService.getUserById(10L))
                .thenReturn(new UserSummaryDto(10L, "Candidate", "c@test.vn"));

        OfferResponse resp =
                offerService.declineMyOffer(
                        10L, 10L, new DeclineOfferRequest("  Đang cân nhắc cơ hội khác  "));
        assertEquals(OfferStatus.DECLINED, resp.status());
        assertEquals("Đang cân nhắc cơ hội khác", resp.declineReason());
        assertEquals(ApplicationStatus.REJECTED, app.getStatus());
        assertEquals(now, app.getUpdatedAt());
        verify(offerRepository, never()).findById(any());
        InOrder declineLockOrder = inOrder(applicationRepository, offerRepository);
        declineLockOrder.verify(offerRepository).findApplicationIdById(10L);
        declineLockOrder.verify(applicationRepository).findByIdForUpdate(5L);
        declineLockOrder.verify(offerRepository).findByIdForUpdate(10L);
    }

    @Test
    @DisplayName("confirmOnboard requires HIRED/ACCEPTED and keeps confirmedAt idempotent")
    void confirmOnboardValidatesStateAndIsIdempotent() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        Application app = new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.OFFER);
        app.setId(5L);
        UserPrincipal hr = new UserPrincipal(4L, "hr@company.test", "HR", 1L, false);
        Offer offer =
                new Offer(
                        5L,
                        "Java Dev",
                        "20M",
                        LocalDate.of(2026, 12, 15),
                        "HN",
                        null,
                        now.plusDays(2),
                        now.minusHours(1),
                        now.minusHours(1));
        offer.setId(10L);

        when(applicationRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(app));
        when(jobVerificationClient.getJobSummary(1L)).thenReturn(jobSummary(1L, 1L));
        when(offerRepository.findByApplicationIdForUpdate(5L)).thenReturn(Optional.of(offer));

        ConflictException notEligible =
                assertThrows(ConflictException.class, () -> offerService.confirmOnboard(5L, hr));
        assertEquals("ONBOARD_NOT_ELIGIBLE", notEligible.getCode());

        app.setStatus(ApplicationStatus.HIRED);
        offer.setStatus(OfferStatus.ACCEPTED);
        EmploymentRecord record =
                new EmploymentRecord(
                        10L, 1L, 1L, 5L, "Java Dev", LocalDate.of(2026, 12, 15), now, now);
        when(employmentRecordRepository.findByApplicationId(5L)).thenReturn(Optional.of(record));
        when(employmentRecordRepository.saveAndFlush(any(EmploymentRecord.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(identityPublicService.getUserById(10L))
                .thenReturn(new UserSummaryDto(10L, "Candidate", "c@test.vn"));

        OfferResponse first = offerService.confirmOnboard(5L, hr);
        assertNotNull(first.confirmedAt());
        assertEquals(now, first.confirmedAt());

        clock.setInstant(NOW_INSTANT.plus(Duration.ofHours(5)));
        OfferResponse second = offerService.confirmOnboard(5L, hr);
        assertEquals(now, second.confirmedAt());
        verify(employmentRecordRepository).saveAndFlush(record);
    }

    @Test
    @DisplayName(
            "expireOverdueOffers delegates each offer to OfferExpirationTxService and isolates per-offer errors")
    void expireOverdueOffersDelegatesAndIsolatesFailures() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        OverdueOfferRef ref1 = overdueRef(10L, 5L);
        OverdueOfferRef ref2 = overdueRef(11L, 6L);

        when(offerRepository.findOverdueOfferIds(OfferStatus.SENT, now))
                .thenReturn(List.of(ref1, ref2));
        when(offerExpirationTxService.expireSingleOffer(eq(10L), eq(5L), eq(now)))
                .thenThrow(new IllegalStateException("Transient failure"));
        when(offerExpirationTxService.expireSingleOffer(eq(11L), eq(6L), eq(now))).thenReturn(true);

        int count = offerService.expireOverdueOffers();
        assertEquals(1, count);
    }

    private static JobSummaryDto jobSummary(Long id, Long companyId) {
        return new JobSummaryDto(
                id, "Java Dev", companyId, "ABC Company", "APPROVED", OffsetDateTime.MAX);
    }

    private static OverdueOfferRef overdueRef(Long offerId, Long applicationId) {
        return new OverdueOfferRef() {
            @Override
            public Long getId() {
                return offerId;
            }

            @Override
            public Long getApplicationId() {
                return applicationId;
            }
        };
    }
}
