package com.rikkei.jobs.recruitment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ExternalUnavailableException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.MutableClock;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.model.Role;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.CandidateInterviewInvitationResponse;
import com.rikkei.jobs.recruitment.dto.HrInterviewCalendarItemResponse;
import com.rikkei.jobs.recruitment.dto.InterviewScheduleResponse;
import com.rikkei.jobs.recruitment.dto.InterviewSlotInput;
import com.rikkei.jobs.recruitment.dto.InterviewSlotResponse;
import com.rikkei.jobs.recruitment.dto.PickInterviewSlotRequest;
import com.rikkei.jobs.recruitment.dto.ProposeInterviewSlotsRequest;
import com.rikkei.jobs.recruitment.integration.InterviewConfirmedNotificationEvent;
import com.rikkei.jobs.recruitment.integration.InterviewNotificationListener;
import com.rikkei.jobs.recruitment.integration.InterviewReminderNotificationEvent;
import com.rikkei.jobs.recruitment.integration.InterviewRescheduledNotificationEvent;
import com.rikkei.jobs.recruitment.integration.JobSummaryDto;
import com.rikkei.jobs.recruitment.integration.JobVerificationClient;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.InterviewResult;
import com.rikkei.jobs.recruitment.model.InterviewRound;
import com.rikkei.jobs.recruitment.model.InterviewSchedule;
import com.rikkei.jobs.recruitment.model.InterviewScheduleStatus;
import com.rikkei.jobs.recruitment.model.InterviewSlot;
import com.rikkei.jobs.recruitment.model.InterviewSlotStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.InterviewRoundRepository;
import com.rikkei.jobs.recruitment.repository.InterviewScheduleRepository;
import com.rikkei.jobs.recruitment.repository.InterviewScheduleRepository.CalendarScheduleRow;
import com.rikkei.jobs.recruitment.repository.InterviewScheduleRepository.ReminderCandidateRow;
import com.rikkei.jobs.recruitment.repository.InterviewSlotRepository;
import com.rikkei.jobs.recruitment.service.impl.IcsCalendarBuilder;
import com.rikkei.jobs.recruitment.service.impl.InterviewExpiryTxService;
import com.rikkei.jobs.recruitment.service.impl.InterviewReminderTxService;
import com.rikkei.jobs.recruitment.service.impl.InterviewScheduleServiceImpl;
import com.rikkei.jobs.recruitment.service.impl.InterviewScheduleTxService;
import com.rikkei.jobs.recruitment.service.impl.InterviewScheduleTxService.PickSlotPrep;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
class InterviewScheduleServiceTest {

    private static final OffsetDateTime NOW =
            OffsetDateTime.ofInstant(Instant.parse("2026-12-01T08:00:00Z"), ZoneOffset.UTC);

    @Mock private InterviewRoundRepository interviewRoundRepository;
    @Mock private InterviewSlotRepository interviewSlotRepository;
    @Mock private InterviewScheduleRepository interviewScheduleRepository;
    @Mock private ApplicationRepository applicationRepository;
    @Mock private JobVerificationClient jobVerificationClient;
    @Mock private IdentityPublicService identityPublicService;
    @Mock private ExternalApiClient externalApiClient;
    @Mock private InterviewScheduleTxService interviewScheduleTxService;
    @Mock private InterviewReminderTxService interviewReminderTxService;
    @Mock private InterviewExpiryTxService interviewExpiryTxService;
    @Mock private InterviewNotificationListener interviewNotificationListener;
    @Mock private ApplicationEventPublisher eventPublisher;

    private MutableClock clock;
    private InterviewScheduleServiceImpl service;
    private InterviewScheduleTxService realTxService;

    private UserPrincipal hrUser;
    private Application interviewApp;
    private InterviewRound pendingRound;
    private JobSummaryDto jobSummary;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(NOW.toInstant(), ZoneOffset.UTC);
        service =
                new InterviewScheduleServiceImpl(
                        interviewRoundRepository,
                        interviewSlotRepository,
                        interviewScheduleRepository,
                        applicationRepository,
                        jobVerificationClient,
                        identityPublicService,
                        externalApiClient,
                        interviewScheduleTxService,
                        interviewReminderTxService,
                        interviewExpiryTxService,
                        1440L,
                        interviewNotificationListener,
                        eventPublisher,
                        clock);
        realTxService =
                new InterviewScheduleTxService(
                        interviewRoundRepository,
                        interviewSlotRepository,
                        interviewScheduleRepository,
                        applicationRepository,
                        jobVerificationClient,
                        identityPublicService,
                        eventPublisher,
                        clock);

        hrUser = new UserPrincipal(20L, "hr@co1.test", Role.HR, 10L, false);

        interviewApp =
                new Application(100L, 50L, 500L, "cv.pdf", "cover", ApplicationStatus.INTERVIEW);
        ReflectionTestUtils.setField(interviewApp, "id", 1L);

        pendingRound = new InterviewRound(1L, 1, "Technical Round", "tech@co1.test", null);
        ReflectionTestUtils.setField(pendingRound, "id", 5L);
        pendingRound.setResult(InterviewResult.PENDING);

        jobSummary =
                new JobSummaryDto(
                        100L, "Java Engineer", 10L, "Rikkei Tech", "APPROVED", NOW.plusDays(30));

        lenient()
                .when(interviewRoundRepository.findApplicationIdById(5L))
                .thenReturn(Optional.of(1L));
        lenient()
                .when(applicationRepository.findByIdForUpdate(1L))
                .thenReturn(Optional.of(interviewApp));
        lenient()
                .when(interviewRoundRepository.findByIdForUpdate(5L))
                .thenReturn(Optional.of(pendingRound));
        lenient().when(jobVerificationClient.getJobSummary(100L)).thenReturn(jobSummary);
    }

    @Test
    void proposeSlots_cancelsPreviousOpenSlotsAndCreatesSortedSlots() {
        InterviewSlot oldOpen =
                new InterviewSlot(5L, NOW.plusDays(1), NOW.plusDays(1).plusHours(1), NOW, NOW);
        ReflectionTestUtils.setField(oldOpen, "id", 11L);

        when(interviewSlotRepository.findLockedByRoundId(5L)).thenReturn(List.of(oldOpen));
        when(interviewScheduleRepository.findByRoundIdAndStatusForUpdate(
                        5L, InterviewScheduleStatus.SCHEDULED))
                .thenReturn(Optional.empty());
        AtomicLong seq = new AtomicLong(20L);
        when(interviewSlotRepository.saveAndFlush(any(InterviewSlot.class)))
                .thenAnswer(
                        inv -> {
                            InterviewSlot slot = inv.getArgument(0);
                            if (slot.getId() == null) {
                                ReflectionTestUtils.setField(slot, "id", seq.incrementAndGet());
                            }
                            return slot;
                        });

        ProposeInterviewSlotsRequest req =
                new ProposeInterviewSlotsRequest(
                        List.of(
                                new InterviewSlotInput(
                                        NOW.plusDays(3), NOW.plusDays(3).plusHours(1)),
                                new InterviewSlotInput(
                                        NOW.plusDays(2), NOW.plusDays(2).plusHours(1))));

        List<InterviewSlotResponse> result = service.proposeSlots(5L, hrUser, req);

        assertEquals(2, result.size());
        assertEquals(NOW.plusDays(2), result.get(0).startAt());
        assertEquals(NOW.plusDays(3), result.get(1).startAt());
        assertEquals(InterviewSlotStatus.CANCELLED, oldOpen.getStatus());
    }

    @Test
    void proposeSlots_rejectsInvalidCountsDurationsPastAndOverlappingSlots() {
        assertThrows(
                ValidationException.class,
                () ->
                        service.proposeSlots(
                                5L, hrUser, new ProposeInterviewSlotsRequest(List.of())));

        assertThrows(
                ValidationException.class,
                () ->
                        service.proposeSlots(
                                5L,
                                hrUser,
                                new ProposeInterviewSlotsRequest(
                                        List.of(
                                                new InterviewSlotInput(
                                                        NOW.minusMinutes(5), NOW.plusHours(1))))));

        assertThrows(
                ValidationException.class,
                () ->
                        service.proposeSlots(
                                5L,
                                hrUser,
                                new ProposeInterviewSlotsRequest(
                                        List.of(
                                                new InterviewSlotInput(
                                                        NOW.plusHours(1),
                                                        NOW.plusHours(1).plusMinutes(20))))));

        assertThrows(
                ValidationException.class,
                () ->
                        service.proposeSlots(
                                5L,
                                hrUser,
                                new ProposeInterviewSlotsRequest(
                                        List.of(
                                                new InterviewSlotInput(
                                                        NOW.plusHours(2), NOW.plusHours(3)),
                                                new InterviewSlotInput(
                                                        NOW.plusHours(2).plusMinutes(30),
                                                        NOW.plusHours(4))))));

        List<InterviewSlotInput> sixSlots =
                List.of(
                        new InterviewSlotInput(NOW.plusDays(1), NOW.plusDays(1).plusHours(1)),
                        new InterviewSlotInput(NOW.plusDays(2), NOW.plusDays(2).plusHours(1)),
                        new InterviewSlotInput(NOW.plusDays(3), NOW.plusDays(3).plusHours(1)),
                        new InterviewSlotInput(NOW.plusDays(4), NOW.plusDays(4).plusHours(1)),
                        new InterviewSlotInput(NOW.plusDays(5), NOW.plusDays(5).plusHours(1)),
                        new InterviewSlotInput(NOW.plusDays(6), NOW.plusDays(6).plusHours(1)));
        assertThrows(
                ValidationException.class,
                () -> service.proposeSlots(5L, hrUser, new ProposeInterviewSlotsRequest(sixSlots)));
    }

    @Test
    void proposeSlots_rejectsEvaluatedRoundOrCrossCompanyIdorOrExistingSchedule() {
        pendingRound.setResult(InterviewResult.PASS);
        ProposeInterviewSlotsRequest validReq =
                new ProposeInterviewSlotsRequest(
                        List.of(
                                new InterviewSlotInput(
                                        NOW.plusDays(1), NOW.plusDays(1).plusHours(1))));

        ConflictException evaluated =
                assertThrows(
                        ConflictException.class, () -> service.proposeSlots(5L, hrUser, validReq));
        assertEquals("ROUND_ALREADY_EVALUATED", evaluated.getCode());

        pendingRound.setResult(InterviewResult.PENDING);
        UserPrincipal otherCompanyHr =
                new UserPrincipal(21L, "other@co2.test", Role.HR, 99L, false);
        assertThrows(
                ResourceNotFoundException.class,
                () -> service.proposeSlots(5L, otherCompanyHr, validReq));

        when(interviewSlotRepository.findLockedByRoundId(5L)).thenReturn(List.of());
        when(interviewScheduleRepository.findByRoundIdAndStatusForUpdate(
                        5L, InterviewScheduleStatus.SCHEDULED))
                .thenReturn(Optional.of(new InterviewSchedule(5L, 21L, "https://meet/1")));
        ConflictException duplicate =
                assertThrows(
                        ConflictException.class, () -> service.proposeSlots(5L, hrUser, validReq));
        assertEquals("SCHEDULE_ALREADY_EXISTS", duplicate.getCode());
    }

    @Test
    void pickSlot_callsExternalMeetOutsideTxAndTranslatesDbRaceExceptions() {
        PickSlotPrep prep =
                new PickSlotPrep(
                        5L,
                        1L,
                        50L,
                        30L,
                        NOW.plusDays(2),
                        NOW.plusDays(2).plusHours(1),
                        "Technical Round",
                        "tech@co1.test",
                        "Java Engineer",
                        "Rikkei Tech");
        InterviewScheduleResponse expected =
                new InterviewScheduleResponse(
                        77L,
                        5L,
                        30L,
                        "https://meet.rikkei.test/r-77",
                        NOW.plusDays(2),
                        NOW.plusDays(2).plusHours(1),
                        null,
                        null,
                        InterviewScheduleStatus.SCHEDULED,
                        NOW);

        when(interviewScheduleTxService.preparePickSlot(5L, 50L, 30L)).thenReturn(prep);
        when(externalApiClient.createMeetRoom(
                        eq("Technical Round - Java Engineer (Rikkei Tech)"),
                        eq(prep.startAt()),
                        eq(prep.endAt())))
                .thenReturn("https://meet.rikkei.test/r-77");
        when(interviewScheduleTxService.commitPickedSlot(prep, "https://meet.rikkei.test/r-77"))
                .thenReturn(expected);

        InterviewScheduleResponse actual =
                service.pickSlot(5L, 50L, new PickInterviewSlotRequest(30L));
        assertEquals("https://meet.rikkei.test/r-77", actual.meetUrl());

        doThrow(new DataIntegrityViolationException("uq_interview_slots_one_picked"))
                .when(interviewScheduleTxService)
                .commitPickedSlot(prep, "https://meet.rikkei.test/r-77");
        ConflictException race1 =
                assertThrows(
                        ConflictException.class,
                        () -> service.pickSlot(5L, 50L, new PickInterviewSlotRequest(30L)));
        assertEquals("SLOT_NOT_AVAILABLE", race1.getCode());

        doThrow(new ObjectOptimisticLockingFailureException(InterviewSlot.class, 30L))
                .when(interviewScheduleTxService)
                .commitPickedSlot(prep, "https://meet.rikkei.test/r-77");
        ConflictException race2 =
                assertThrows(
                        ConflictException.class,
                        () -> service.pickSlot(5L, 50L, new PickInterviewSlotRequest(30L)));
        assertEquals("SLOT_NOT_AVAILABLE", race2.getCode());
    }

    @Test
    void pickSlot_doesNotCommitWhenMeetServiceUnavailable() {
        PickSlotPrep prep =
                new PickSlotPrep(
                        5L,
                        1L,
                        50L,
                        30L,
                        NOW.plusDays(2),
                        NOW.plusDays(2).plusHours(1),
                        "Technical Round",
                        "tech@co1.test",
                        "Java Engineer",
                        "Rikkei Tech");
        when(interviewScheduleTxService.preparePickSlot(5L, 50L, 30L)).thenReturn(prep);
        when(externalApiClient.createMeetRoom(any(), any(), any()))
                .thenThrow(new ExternalUnavailableException("Meet down"));

        assertThrows(
                ExternalUnavailableException.class,
                () -> service.pickSlot(5L, 50L, new PickInterviewSlotRequest(30L)));
        verify(interviewScheduleTxService, never()).commitPickedSlot(any(), any());
    }

    @Test
    void txService_prepareAndCommitPickSlotEnforceOwnershipGuardsAndEmitEvent() {
        InterviewSlot openSlot =
                new InterviewSlot(5L, NOW.plusDays(2), NOW.plusDays(2).plusHours(1), NOW, NOW);
        ReflectionTestUtils.setField(openSlot, "id", 30L);
        InterviewSlot siblingSlot =
                new InterviewSlot(5L, NOW.plusDays(3), NOW.plusDays(3).plusHours(1), NOW, NOW);
        ReflectionTestUtils.setField(siblingSlot, "id", 31L);

        when(interviewRoundRepository.findById(5L)).thenReturn(Optional.of(pendingRound));
        when(applicationRepository.findById(1L)).thenReturn(Optional.of(interviewApp));
        when(interviewScheduleRepository.findByRoundIdAndStatus(
                        5L, InterviewScheduleStatus.SCHEDULED))
                .thenReturn(Optional.empty());
        when(interviewSlotRepository.findByRoundIdOrderByStartAtAsc(5L))
                .thenReturn(List.of(openSlot, siblingSlot));

        assertThrows(
                ResourceNotFoundException.class,
                () -> realTxService.preparePickSlot(5L, 999L, 30L));

        PickSlotPrep prep = realTxService.preparePickSlot(5L, 50L, 30L);
        assertEquals(30L, prep.slotId());

        when(interviewSlotRepository.findLockedByRoundId(5L))
                .thenReturn(List.of(openSlot, siblingSlot));
        when(interviewScheduleRepository.findByRoundIdAndStatusForUpdate(
                        5L, InterviewScheduleStatus.SCHEDULED))
                .thenReturn(Optional.empty());
        when(interviewSlotRepository.saveAndFlush(any(InterviewSlot.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(interviewRoundRepository.saveAndFlush(any(InterviewRound.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(interviewScheduleRepository.saveAndFlush(any(InterviewSchedule.class)))
                .thenAnswer(
                        inv -> {
                            InterviewSchedule s = inv.getArgument(0);
                            ReflectionTestUtils.setField(s, "id", 88L);
                            return s;
                        });
        when(identityPublicService.getUserById(50L))
                .thenReturn(new UserSummaryDto(50L, "Nguyen An", "an@rikkei.test"));

        InterviewScheduleResponse resp =
                realTxService.commitPickedSlot(prep, "https://meet.rikkei.test/r-88");

        assertEquals(88L, resp.id());
        assertEquals(InterviewSlotStatus.PICKED, openSlot.getStatus());
        assertEquals(InterviewSlotStatus.CANCELLED, siblingSlot.getStatus());
        assertEquals(openSlot.getStartAt(), pendingRound.getScheduledAt());

        ArgumentCaptor<InterviewConfirmedNotificationEvent> eventCaptor =
                ArgumentCaptor.forClass(InterviewConfirmedNotificationEvent.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        assertEquals("an@rikkei.test", eventCaptor.getValue().candidateEmail());
        assertEquals("tech@co1.test", eventCaptor.getValue().interviewerEmail());
    }

    @Test
    void
            rescheduleRound_cancelsActiveScheduleAndPublishesRescheduleEventOnlyWhenScheduledExisted() {
        InterviewSlot pickedSlot =
                new InterviewSlot(5L, NOW.plusDays(1), NOW.plusDays(1).plusHours(1), NOW, NOW);
        ReflectionTestUtils.setField(pickedSlot, "id", 15L);
        pickedSlot.setStatus(InterviewSlotStatus.PICKED);
        pendingRound.setScheduledAt(pickedSlot.getStartAt());

        InterviewSchedule activeSchedule =
                new InterviewSchedule(5L, 15L, "https://meet.rikkei.test/15", NOW, NOW);
        ReflectionTestUtils.setField(activeSchedule, "id", 70L);

        when(interviewSlotRepository.findLockedByRoundId(5L)).thenReturn(List.of(pickedSlot));
        when(interviewScheduleRepository.findByRoundIdAndStatusForUpdate(
                        5L, InterviewScheduleStatus.SCHEDULED))
                .thenReturn(Optional.of(activeSchedule));
        when(identityPublicService.getUserById(50L))
                .thenReturn(new UserSummaryDto(50L, "Nguyen An", "an@rikkei.test"));
        when(interviewScheduleRepository.saveAndFlush(any(InterviewSchedule.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(interviewSlotRepository.saveAndFlush(any(InterviewSlot.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(interviewRoundRepository.saveAndFlush(any(InterviewRound.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        ProposeInterviewSlotsRequest req =
                new ProposeInterviewSlotsRequest(
                        List.of(
                                new InterviewSlotInput(
                                        NOW.plusDays(4), NOW.plusDays(4).plusHours(1))));

        List<InterviewSlotResponse> created = service.rescheduleRound(5L, hrUser, req);

        assertEquals(1, created.size());
        assertEquals(InterviewScheduleStatus.CANCELLED, activeSchedule.getStatus());
        assertEquals(InterviewSlotStatus.CANCELLED, pickedSlot.getStatus());
        assertNull(pendingRound.getScheduledAt());

        ArgumentCaptor<InterviewRescheduledNotificationEvent> eventCaptor =
                ArgumentCaptor.forClass(InterviewRescheduledNotificationEvent.class);
        verify(eventPublisher, times(1)).publishEvent(eventCaptor.capture());
        assertEquals(70L, eventCaptor.getValue().cancelledScheduleId());

        // When no active SCHEDULED row exists, rescheduling open slots must NOT emit reschedule
        // email
        InterviewSlot openOnly =
                new InterviewSlot(5L, NOW.plusDays(1), NOW.plusDays(1).plusHours(1), NOW, NOW);
        ReflectionTestUtils.setField(openOnly, "id", 16L);
        when(interviewSlotRepository.findLockedByRoundId(5L)).thenReturn(List.of(openOnly));
        when(interviewScheduleRepository.findByRoundIdAndStatusForUpdate(
                        5L, InterviewScheduleStatus.SCHEDULED))
                .thenReturn(Optional.empty());

        service.rescheduleRound(5L, hrUser, req);
        verify(eventPublisher, times(1))
                .publishEvent(any(InterviewRescheduledNotificationEvent.class));
    }

    @Test
    void getCandidateInvitations_batchLoadsAndExcludesEmptyRounds() {
        Application app2 =
                new Application(101L, 50L, 500L, "cv2.pdf", null, ApplicationStatus.SCREENING);
        ReflectionTestUtils.setField(app2, "id", 2L);
        InterviewRound emptyRound = new InterviewRound(2L, 1, "Empty", "e@co1.test", null);
        ReflectionTestUtils.setField(emptyRound, "id", 6L);

        InterviewSlot openSlot =
                new InterviewSlot(5L, NOW.plusDays(2), NOW.plusDays(2).plusHours(1), NOW, NOW);
        ReflectionTestUtils.setField(openSlot, "id", 40L);

        when(applicationRepository.findByUserIdOrderByCreatedAtDescIdDesc(50L))
                .thenReturn(List.of(interviewApp, app2));
        when(interviewRoundRepository.findByApplicationIdInOrderByApplicationIdAscRoundNoAsc(
                        Set.of(1L, 2L)))
                .thenReturn(List.of(pendingRound, emptyRound));
        when(interviewSlotRepository.findByRoundIdInOrderByStartAtAsc(List.of(5L, 6L)))
                .thenReturn(List.of(openSlot));
        when(interviewScheduleRepository.findByRoundIdInOrderByCreatedAtDescIdDesc(List.of(5L, 6L)))
                .thenReturn(List.of());
        when(jobVerificationClient.getJobSummaries(Set.of(100L, 101L)))
                .thenReturn(Map.of(100L, jobSummary));

        List<CandidateInterviewInvitationResponse> result = service.getCandidateInvitations(50L);

        assertEquals(1, result.size());
        assertEquals(5L, result.get(0).roundId());
        assertEquals(1, result.get(0).slots().size());
    }

    @Test
    void getHrCompanyInterviews_validatesRangeAndBatchLoadsMetadata() {
        assertThrows(
                ValidationException.class,
                () -> service.getHrCompanyInterviews(hrUser, NOW.plusDays(2), NOW.plusDays(1)));

        when(jobVerificationClient.findJobIdsByCompanyId(10L)).thenReturn(Set.of(100L));
        CalendarScheduleRow row =
                new CalendarScheduleRow(
                        70L,
                        5L,
                        1L,
                        1,
                        "Technical Round",
                        "tech@co1.test",
                        50L,
                        100L,
                        NOW.plusDays(1),
                        NOW.plusDays(1).plusHours(1),
                        "https://meet/70",
                        InterviewScheduleStatus.SCHEDULED,
                        null,
                        null);
        when(interviewScheduleRepository.findCalendarSchedules(Set.of(100L), null, null))
                .thenReturn(List.of(row));
        when(jobVerificationClient.getJobSummaries(Set.of(100L)))
                .thenReturn(Map.of(100L, jobSummary));
        when(identityPublicService.getUsersByIds(Set.of(50L)))
                .thenReturn(Map.of(50L, new UserSummaryDto(50L, "Nguyen An", "an@rikkei.test")));

        List<HrInterviewCalendarItemResponse> calendar =
                service.getHrCompanyInterviews(hrUser, null, null);

        assertEquals(1, calendar.size());
        assertEquals("Nguyen An", calendar.get(0).candidateName());
        assertEquals("Java Engineer", calendar.get(0).jobTitle());
    }

    @Test
    void sendScheduledReminders_claims24hAnd1hOnceAndBatchesLookups() {
        ReminderCandidateRow due24h =
                new ReminderCandidateRow(
                        91L,
                        5L,
                        1L,
                        100L,
                        50L,
                        "Technical",
                        "tech@co1.test",
                        NOW.plusHours(10),
                        NOW.plusHours(11),
                        "https://meet/91",
                        null,
                        null);
        ReminderCandidateRow due1hClaimedElsewhere =
                new ReminderCandidateRow(
                        92L,
                        6L,
                        2L,
                        100L,
                        51L,
                        "Final",
                        "hr@co1.test",
                        NOW.plusMinutes(40),
                        NOW.plusMinutes(100),
                        "https://meet/92",
                        NOW.minusHours(20),
                        null);
        ReminderCandidateRow due1h =
                new ReminderCandidateRow(
                        93L,
                        7L,
                        3L,
                        100L,
                        52L,
                        "Culture",
                        "lead@co1.test",
                        NOW.plusMinutes(30),
                        NOW.plusMinutes(90),
                        "https://meet/93",
                        NOW.minusHours(20),
                        null);

        when(interviewScheduleRepository.findDueReminderCandidates(
                        eq(NOW), eq(NOW.plusHours(24)), anyList()))
                .thenReturn(List.of(due24h, due1hClaimedElsewhere, due1h));
        when(jobVerificationClient.getJobSummaries(Set.of(100L)))
                .thenReturn(Map.of(100L, jobSummary));
        when(identityPublicService.getUsersByIds(Set.of(50L, 51L, 52L)))
                .thenReturn(
                        Map.of(
                                50L, new UserSummaryDto(50L, "Cand 1", "c1@rikkei.test"),
                                51L, new UserSummaryDto(51L, "Cand 2", "c2@rikkei.test"),
                                52L, new UserSummaryDto(52L, "Cand 3", "c3@rikkei.test")));
        when(interviewReminderTxService.claimReminder(91L, false, NOW)).thenReturn(true);
        when(interviewReminderTxService.claimReminder(92L, true, NOW)).thenReturn(false);
        when(interviewReminderTxService.claimReminder(93L, true, NOW)).thenReturn(true);

        int count = service.sendScheduledReminders();

        assertEquals(2, count);
        ArgumentCaptor<InterviewReminderNotificationEvent> captor =
                ArgumentCaptor.forClass(InterviewReminderNotificationEvent.class);
        verify(interviewNotificationListener, times(2)).sendInterviewReminder(captor.capture());
        assertEquals("Trước 24 giờ", captor.getAllValues().get(0).milestoneLabel());
        assertEquals("Trước 1 giờ", captor.getAllValues().get(1).milestoneLabel());
    }

    @Test
    void icsCalendarBuilder_includesBothAttendeesAndNeutralizesCwe93Injection() {
        String ics =
                IcsCalendarBuilder.buildInterviewInvite(
                        42L,
                        "Interview: Tech, Round; 1\nInjected",
                        "Join via Meet",
                        "https://meet.rikkei.test/42",
                        NOW.plusDays(1),
                        NOW.plusDays(1).plusHours(1),
                        "noreply@rikkeijobs.test",
                        "Nguyen; An:\r\nEvil",
                        "an@rikkei.test\r\nBcc:evil@x.test",
                        "HR: Manager\nInject",
                        "hr@co1.test",
                        NOW);

        assertTrue(ics.contains("BEGIN:VCALENDAR"));
        assertTrue(ics.contains("METHOD:REQUEST"));
        assertTrue(ics.contains("ORGANIZER:MAILTO:noreply@rikkeijobs.test"));
        assertTrue(
                ics.contains(
                        "ATTENDEE;RSVP=TRUE;CN=Nguyen An Evil:MAILTO:an@rikkei.testBccevil@x.test"));
        assertTrue(ics.contains("ATTENDEE;RSVP=TRUE;CN=HR Manager Inject:MAILTO:hr@co1.test"));
        assertFalse(ics.contains("\nBcc:"));
        assertTrue(ics.contains("SUMMARY:Interview: Tech\\, Round\\; 1\\nInjected"));
        assertNotNull(ics);
        verifyNoInteractions(externalApiClient);
    }
}
