package com.rikkei.jobs.recruitment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.JobRecruitmentInfoDto;
import com.rikkei.jobs.company.service.JobRecruitmentQueryService;
import com.rikkei.jobs.identity.MutableClock;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.InterviewScheduleResponse;
import com.rikkei.jobs.recruitment.dto.InterviewSlotInput;
import com.rikkei.jobs.recruitment.dto.InterviewSlotResponse;
import com.rikkei.jobs.recruitment.dto.PickInterviewSlotRequest;
import com.rikkei.jobs.recruitment.dto.ProposeInterviewSlotsRequest;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.InterviewRound;
import com.rikkei.jobs.recruitment.model.InterviewSchedule;
import com.rikkei.jobs.recruitment.model.InterviewScheduleStatus;
import com.rikkei.jobs.recruitment.model.InterviewSlot;
import com.rikkei.jobs.recruitment.model.InterviewSlotStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.InterviewRoundRepository;
import com.rikkei.jobs.recruitment.repository.InterviewScheduleRepository;
import com.rikkei.jobs.recruitment.repository.InterviewSlotRepository;
import com.rikkei.jobs.recruitment.service.impl.InterviewScheduleServiceImpl;
import com.rikkei.jobs.recruitment.service.impl.RecruitmentMailService;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("UT-06 InterviewScheduleService Unit Tests")
class InterviewScheduleServiceTest {

    private static final Instant NOW_INSTANT = Instant.parse("2026-12-03T10:00:00Z");

    @Mock private InterviewRoundRepository interviewRoundRepository;
    @Mock private InterviewSlotRepository interviewSlotRepository;
    @Mock private InterviewScheduleRepository interviewScheduleRepository;
    @Mock private ApplicationRepository applicationRepository;
    @Mock private JobRecruitmentQueryService jobRecruitmentQueryService;
    @Mock private IdentityPublicService identityPublicService;
    @Mock private ExternalApiClient externalApiClient;
    @Mock private RecruitmentMailService recruitmentMailService;

    private MutableClock clock;
    private InterviewScheduleServiceImpl service;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(NOW_INSTANT, ZoneOffset.UTC);
        service =
                new InterviewScheduleServiceImpl(
                        interviewRoundRepository,
                        interviewSlotRepository,
                        interviewScheduleRepository,
                        applicationRepository,
                        jobRecruitmentQueryService,
                        identityPublicService,
                        externalApiClient,
                        recruitmentMailService,
                        clock);
    }

    @Test
    @DisplayName("proposeSlots rejects past slots and duration shorter than 30 minutes (400)")
    void proposeSlotsRejectsInvalidWindows() {
        UserPrincipal hr = new UserPrincipal(6L, "hr2@rikkeijobs.test", "HR", 2L, false);
        Application app = new Application(2L, 1L, 50L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(9L);
        InterviewRound round = new InterviewRound(9L, 1, "Vòng 1", "lead@company.test", null);
        round.setId(8L);
        JobRecruitmentInfoDto job =
                new JobRecruitmentInfoDto(
                        2L, "Java Dev", 2L, "Indochina", "Hà Nội", "20M", "OPEN", null);

        when(interviewRoundRepository.findById(8L)).thenReturn(Optional.of(round));
        when(applicationRepository.findById(9L)).thenReturn(Optional.of(app));
        when(jobRecruitmentQueryService.getJobById(2L)).thenReturn(job);
        when(interviewScheduleRepository.findByRoundIdAndStatus(
                        8L, InterviewScheduleStatus.SCHEDULED))
                .thenReturn(Optional.empty());

        OffsetDateTime now = OffsetDateTime.now(clock);
        ProposeInterviewSlotsRequest pastReq =
                new ProposeInterviewSlotsRequest(
                        List.of(new InterviewSlotInput(now.minusMinutes(10), now.plusMinutes(50))));
        assertThrows(ValidationException.class, () -> service.proposeSlots(8L, hr, pastReq));

        ProposeInterviewSlotsRequest shortReq =
                new ProposeInterviewSlotsRequest(
                        List.of(
                                new InterviewSlotInput(
                                        now.plusHours(2), now.plusHours(2).plusMinutes(20))));
        assertThrows(ValidationException.class, () -> service.proposeSlots(8L, hr, shortReq));
    }

    @Test
    @DisplayName("pickSlot creates Rikkei Meet room, cancels sibling OPEN slots, sends .ics emails")
    void pickSlotCreatesMeetCancelsOthersAndEmailsBothSides() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        Application app = new Application(2L, 1L, 50L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(9L);
        InterviewRound round =
                new InterviewRound(9L, 1, "Vòng 1 Kỹ thuật", "interviewer@company.test", null);
        round.setId(8L);

        InterviewSlot slot1 = new InterviewSlot(8L, now.plusDays(1), now.plusDays(1).plusHours(1));
        slot1.setId(101L);
        InterviewSlot slot2 = new InterviewSlot(8L, now.plusDays(2), now.plusDays(2).plusHours(1));
        slot2.setId(102L);

        JobRecruitmentInfoDto job =
                new JobRecruitmentInfoDto(
                        2L, "Java Dev", 2L, "Indochina", "Hà Nội", "20M", "OPEN", null);
        UserSummaryDto candidate =
                new UserSummaryDto(1L, "Nguyễn Văn An", "candidate1@rikkeijobs.test");

        when(interviewRoundRepository.findById(8L)).thenReturn(Optional.of(round));
        when(applicationRepository.findById(9L)).thenReturn(Optional.of(app));
        when(interviewSlotRepository.findLockedByRoundId(8L)).thenReturn(List.of(slot1, slot2));
        when(interviewScheduleRepository.findByRoundIdAndStatus(
                        8L, InterviewScheduleStatus.SCHEDULED))
                .thenReturn(Optional.empty());
        when(jobRecruitmentQueryService.getJobById(2L)).thenReturn(job);
        when(externalApiClient.createMeetRoom(
                        anyString(), eq(slot1.getStartAt()), eq(slot1.getEndAt())))
                .thenReturn("https://meet.rikkei.edu.vn/room-8-101");
        when(interviewSlotRepository.save(any(InterviewSlot.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(interviewRoundRepository.save(any(InterviewRound.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(interviewScheduleRepository.save(any(InterviewSchedule.class)))
                .thenAnswer(
                        inv -> {
                            InterviewSchedule s = inv.getArgument(0);
                            s.setId(77L);
                            return s;
                        });
        when(identityPublicService.getUserById(1L)).thenReturn(candidate);

        InterviewScheduleResponse response =
                service.pickSlot(8L, 1L, new PickInterviewSlotRequest(101L));

        assertEquals(InterviewScheduleStatus.SCHEDULED, response.status());
        assertEquals("https://meet.rikkei.edu.vn/room-8-101", response.meetUrl());
        assertEquals(InterviewSlotStatus.PICKED, slot1.getStatus());
        assertEquals(InterviewSlotStatus.CANCELLED, slot2.getStatus());
        assertEquals(slot1.getStartAt(), round.getScheduledAt());

        ArgumentCaptor<String> icsCaptor = ArgumentCaptor.forClass(String.class);
        verify(recruitmentMailService, times(1))
                .sendInterviewConfirmedWithIcs(
                        eq("candidate1@rikkeijobs.test"),
                        eq("Nguyễn Văn An"),
                        anyString(),
                        eq("Java Dev"),
                        eq("Indochina"),
                        eq("Vòng 1 Kỹ thuật"),
                        eq(slot1.getStartAt()),
                        eq(slot1.getEndAt()),
                        eq("https://meet.rikkei.edu.vn/room-8-101"),
                        icsCaptor.capture());
        verify(recruitmentMailService, times(1))
                .sendInterviewConfirmedWithIcs(
                        eq("interviewer@company.test"),
                        anyString(),
                        anyString(),
                        eq("Java Dev"),
                        eq("Indochina"),
                        eq("Vòng 1 Kỹ thuật"),
                        eq(slot1.getStartAt()),
                        eq(slot1.getEndAt()),
                        eq("https://meet.rikkei.edu.vn/room-8-101"),
                        anyString());

        String ics = icsCaptor.getValue();
        assertTrue(ics.contains("BEGIN:VCALENDAR"));
        assertTrue(ics.contains("METHOD:REQUEST"));
        assertTrue(ics.contains("URL:https://meet.rikkei.edu.vn/room-8-101"));
    }

    @Test
    @DisplayName("pickSlot throws 409 for CANCELLED slot and 404 for wrong candidate")
    void pickSlotRejectsCancelledSlotAndOtherCandidate() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        Application app = new Application(2L, 1L, 50L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(9L);
        InterviewRound round = new InterviewRound(9L, 1, "Vòng 1", "lead@company.test", null);
        round.setId(8L);

        when(interviewRoundRepository.findById(8L)).thenReturn(Optional.of(round));
        when(applicationRepository.findById(9L)).thenReturn(Optional.of(app));

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.pickSlot(8L, 2L, new PickInterviewSlotRequest(101L)));

        InterviewSlot cancelledSlot =
                new InterviewSlot(8L, now.plusDays(1), now.plusDays(1).plusHours(1));
        cancelledSlot.setId(101L);
        cancelledSlot.setStatus(InterviewSlotStatus.CANCELLED);

        when(interviewSlotRepository.findLockedByRoundId(8L)).thenReturn(List.of(cancelledSlot));
        when(interviewScheduleRepository.findByRoundIdAndStatus(
                        8L, InterviewScheduleStatus.SCHEDULED))
                .thenReturn(Optional.empty());

        assertThrows(
                ConflictException.class,
                () -> service.pickSlot(8L, 1L, new PickInterviewSlotRequest(101L)));
    }

    @Test
    @DisplayName("rescheduleRound cancels active schedule and old slots, proposes new OPEN slots")
    void rescheduleRoundCancelsPreviousAndCreatesNewSlots() {
        UserPrincipal hr = new UserPrincipal(6L, "hr2@rikkeijobs.test", "HR", 2L, false);
        OffsetDateTime now = OffsetDateTime.now(clock);
        Application app = new Application(2L, 1L, 50L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(9L);
        InterviewRound round =
                new InterviewRound(9L, 1, "Vòng 1", "lead@company.test", now.plusDays(1));
        round.setId(8L);

        InterviewSlot oldSlot =
                new InterviewSlot(8L, now.plusDays(1), now.plusDays(1).plusHours(1));
        oldSlot.setId(101L);
        oldSlot.setStatus(InterviewSlotStatus.PICKED);
        InterviewSchedule oldSchedule =
                new InterviewSchedule(8L, 101L, "https://meet.rikkei.edu.vn/old");
        oldSchedule.setId(55L);

        JobRecruitmentInfoDto job =
                new JobRecruitmentInfoDto(
                        2L, "Java Dev", 2L, "Indochina", "Hà Nội", "20M", "OPEN", null);

        when(interviewRoundRepository.findById(8L)).thenReturn(Optional.of(round));
        when(applicationRepository.findById(9L)).thenReturn(Optional.of(app));
        when(jobRecruitmentQueryService.getJobById(2L)).thenReturn(job);
        when(interviewScheduleRepository.findByRoundIdOrderByCreatedAtDescIdDesc(8L))
                .thenReturn(List.of(oldSchedule));
        when(interviewSlotRepository.findLockedByRoundId(8L)).thenReturn(List.of(oldSlot));
        when(interviewSlotRepository.save(any(InterviewSlot.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(interviewScheduleRepository.save(any(InterviewSchedule.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(interviewRoundRepository.save(any(InterviewRound.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        List<InterviewSlotResponse> created =
                service.rescheduleRound(
                        8L,
                        hr,
                        new ProposeInterviewSlotsRequest(
                                List.of(
                                        new InterviewSlotInput(
                                                now.plusDays(3), now.plusDays(3).plusHours(1)))));

        assertEquals(InterviewScheduleStatus.CANCELLED, oldSchedule.getStatus());
        assertEquals(InterviewSlotStatus.CANCELLED, oldSlot.getStatus());
        assertEquals(1, created.size());
        assertEquals(InterviewSlotStatus.OPEN, created.get(0).status());
    }

    @Test
    @DisplayName("sendScheduledReminders sends 1h reminder exactly once and never duplicates")
    void sendScheduledRemindersIdempotentFor1HourMilestone() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        InterviewSlot slot = new InterviewSlot(8L, now.plusMinutes(45), now.plusMinutes(105));
        slot.setId(101L);
        slot.setStatus(InterviewSlotStatus.PICKED);

        InterviewSchedule schedule =
                new InterviewSchedule(8L, 101L, "https://meet.rikkei.edu.vn/room-1");
        schedule.setId(77L);

        InterviewRound round =
                new InterviewRound(9L, 1, "Vòng 1", "lead@company.test", slot.getStartAt());
        round.setId(8L);
        Application app = new Application(2L, 1L, 50L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(9L);
        JobRecruitmentInfoDto job =
                new JobRecruitmentInfoDto(
                        2L, "Java Dev", 2L, "Indochina", "Hà Nội", "20M", "OPEN", null);
        UserSummaryDto candidate =
                new UserSummaryDto(1L, "Nguyễn Văn An", "candidate1@rikkeijobs.test");

        when(interviewScheduleRepository.findByStatus(InterviewScheduleStatus.SCHEDULED))
                .thenReturn(List.of(schedule));
        when(interviewSlotRepository.findById(101L)).thenReturn(Optional.of(slot));
        when(interviewRoundRepository.findById(8L)).thenReturn(Optional.of(round));
        when(applicationRepository.findById(9L)).thenReturn(Optional.of(app));
        when(jobRecruitmentQueryService.findJobById(2L)).thenReturn(Optional.of(job));
        when(identityPublicService.getUserById(1L)).thenReturn(candidate);

        int firstRun = service.sendScheduledReminders();
        assertEquals(1, firstRun);
        assertNotNull(schedule.getReminded1hAt());

        verify(recruitmentMailService, times(1))
                .sendInterviewReminderEmail(
                        eq("candidate1@rikkeijobs.test"),
                        eq("Nguyễn Văn An"),
                        eq("Nguyễn Văn An"),
                        eq("Java Dev"),
                        eq("Indochina"),
                        eq("Vòng 1"),
                        eq(slot.getStartAt()),
                        eq(slot.getEndAt()),
                        eq("https://meet.rikkei.edu.vn/room-1"),
                        eq("Trước 1 giờ"));
        verify(recruitmentMailService, times(1))
                .sendInterviewReminderEmail(
                        eq("lead@company.test"),
                        anyString(),
                        eq("Nguyễn Văn An"),
                        eq("Java Dev"),
                        eq("Indochina"),
                        eq("Vòng 1"),
                        eq(slot.getStartAt()),
                        eq(slot.getEndAt()),
                        eq("https://meet.rikkei.edu.vn/room-1"),
                        eq("Trước 1 giờ"));

        int secondRun = service.sendScheduledReminders();
        assertEquals(0, secondRun);
        verifyNoMoreInteractions(recruitmentMailService);
    }
}
