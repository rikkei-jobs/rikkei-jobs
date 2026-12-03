package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.company.dto.JobRecruitmentInfoDto;
import com.rikkei.jobs.company.service.JobRecruitmentQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.CandidateInterviewInvitationResponse;
import com.rikkei.jobs.recruitment.dto.HrInterviewCalendarItemResponse;
import com.rikkei.jobs.recruitment.dto.InterviewScheduleResponse;
import com.rikkei.jobs.recruitment.dto.InterviewSlotInput;
import com.rikkei.jobs.recruitment.dto.InterviewSlotResponse;
import com.rikkei.jobs.recruitment.dto.PickInterviewSlotRequest;
import com.rikkei.jobs.recruitment.dto.ProposeInterviewSlotsRequest;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.InterviewRound;
import com.rikkei.jobs.recruitment.model.InterviewSchedule;
import com.rikkei.jobs.recruitment.model.InterviewScheduleStatus;
import com.rikkei.jobs.recruitment.model.InterviewSlot;
import com.rikkei.jobs.recruitment.model.InterviewSlotStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.InterviewRoundRepository;
import com.rikkei.jobs.recruitment.repository.InterviewScheduleRepository;
import com.rikkei.jobs.recruitment.repository.InterviewSlotRepository;
import com.rikkei.jobs.recruitment.service.InterviewScheduleService;
import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Service implementing UT-06 interview scheduling: slot proposal (1-5 future >=30m),
 * concurrent-safe candidate slot selection with Rikkei Meet room creation, .ics invite delivery, HR
 * rescheduling, weekly calendar query, and 24h/1h idempotent reminders.
 */
@Service
@Transactional
public class InterviewScheduleServiceImpl implements InterviewScheduleService {

    private static final Logger log = LoggerFactory.getLogger(InterviewScheduleServiceImpl.class);
    private static final long MIN_SLOT_DURATION_MINUTES = 30L;
    private static final String ROUND_NOT_FOUND = "Không tìm thấy vòng phỏng vấn";
    private static final String SLOT_NOT_FOUND = "Không tìm thấy khung giờ phỏng vấn";

    private final InterviewRoundRepository interviewRoundRepository;
    private final InterviewSlotRepository interviewSlotRepository;
    private final InterviewScheduleRepository interviewScheduleRepository;
    private final ApplicationRepository applicationRepository;
    private final JobRecruitmentQueryService jobRecruitmentQueryService;
    private final IdentityPublicService identityPublicService;
    private final ExternalApiClient externalApiClient;
    private final RecruitmentMailService recruitmentMailService;
    private final Clock clock;

    public InterviewScheduleServiceImpl(
            InterviewRoundRepository interviewRoundRepository,
            InterviewSlotRepository interviewSlotRepository,
            InterviewScheduleRepository interviewScheduleRepository,
            ApplicationRepository applicationRepository,
            JobRecruitmentQueryService jobRecruitmentQueryService,
            IdentityPublicService identityPublicService,
            ExternalApiClient externalApiClient,
            RecruitmentMailService recruitmentMailService,
            Clock clock) {
        this.interviewRoundRepository = interviewRoundRepository;
        this.interviewSlotRepository = interviewSlotRepository;
        this.interviewScheduleRepository = interviewScheduleRepository;
        this.applicationRepository = applicationRepository;
        this.jobRecruitmentQueryService = jobRecruitmentQueryService;
        this.identityPublicService = identityPublicService;
        this.externalApiClient = externalApiClient;
        this.recruitmentMailService = recruitmentMailService;
        this.clock = clock;
    }

    @Override
    public List<InterviewSlotResponse> proposeSlots(
            Long roundId, UserPrincipal principal, ProposeInterviewSlotsRequest request) {
        InterviewRound round = findRound(roundId);
        Application app = findApplication(round.getApplicationId());
        JobRecruitmentInfoDto job = jobRecruitmentQueryService.getJobById(app.getJobId());
        OwnershipGuard.requireCompanyAccess(principal, job.companyId(), ROUND_NOT_FOUND);

        if (app.getStatus().isTerminal()) {
            throw new ConflictException(
                    "APPLICATION_TERMINAL",
                    "Không thể đề xuất lịch cho đơn ứng tuyển đã kết thúc.");
        }
        if (interviewScheduleRepository
                .findByRoundIdAndStatus(roundId, InterviewScheduleStatus.SCHEDULED)
                .isPresent()) {
            throw new ConflictException(
                    "SCHEDULE_ALREADY_EXISTS",
                    "Vòng phỏng vấn đã có lịch xác nhận, vui lòng sử dụng chức năng Đổi lịch phỏng vấn.");
        }

        validateSlotsInput(request);

        List<InterviewSlot> existingSlots = interviewSlotRepository.findLockedByRoundId(roundId);
        for (InterviewSlot existing : existingSlots) {
            if (existing.getStatus() == InterviewSlotStatus.OPEN) {
                existing.setStatus(InterviewSlotStatus.CANCELLED);
                interviewSlotRepository.save(existing);
            }
        }

        return createOpenSlots(roundId, request.slots());
    }

    @Override
    public List<InterviewSlotResponse> rescheduleRound(
            Long roundId, UserPrincipal principal, ProposeInterviewSlotsRequest request) {
        InterviewRound round = findRound(roundId);
        Application app = findApplication(round.getApplicationId());
        JobRecruitmentInfoDto job = jobRecruitmentQueryService.getJobById(app.getJobId());
        OwnershipGuard.requireCompanyAccess(principal, job.companyId(), ROUND_NOT_FOUND);

        if (app.getStatus().isTerminal()) {
            throw new ConflictException(
                    "APPLICATION_TERMINAL", "Không thể đổi lịch cho đơn ứng tuyển đã kết thúc.");
        }

        validateSlotsInput(request);

        // Cancel existing schedules (SCHEDULED -> CANCELLED)
        List<InterviewSchedule> existingSchedules =
                interviewScheduleRepository.findByRoundIdOrderByCreatedAtDescIdDesc(roundId);
        for (InterviewSchedule schedule : existingSchedules) {
            if (schedule.getStatus() == InterviewScheduleStatus.SCHEDULED) {
                schedule.setStatus(InterviewScheduleStatus.CANCELLED);
                interviewScheduleRepository.save(schedule);
            }
        }

        // Cancel all previous OPEN / PICKED slots
        List<InterviewSlot> existingSlots = interviewSlotRepository.findLockedByRoundId(roundId);
        for (InterviewSlot slot : existingSlots) {
            if (slot.getStatus() == InterviewSlotStatus.OPEN
                    || slot.getStatus() == InterviewSlotStatus.PICKED) {
                slot.setStatus(InterviewSlotStatus.CANCELLED);
                interviewSlotRepository.save(slot);
            }
        }

        round.setScheduledAt(null);
        interviewRoundRepository.save(round);

        return createOpenSlots(roundId, request.slots());
    }

    @Override
    @Transactional(readOnly = true)
    public List<CandidateInterviewInvitationResponse> getCandidateInvitations(
            Long candidateUserId) {
        List<Application> apps =
                applicationRepository.findByUserIdOrderByCreatedAtDesc(candidateUserId);
        if (apps.isEmpty()) {
            return List.of();
        }
        Map<Long, Application> appsById =
                apps.stream().collect(Collectors.toMap(Application::getId, Function.identity()));
        List<InterviewRound> rounds =
                apps.stream()
                        .flatMap(
                                app ->
                                        interviewRoundRepository
                                                .findByApplicationIdOrderByRoundNoAsc(app.getId())
                                                .stream())
                        .toList();
        if (rounds.isEmpty()) {
            return List.of();
        }

        List<Long> roundIds = rounds.stream().map(InterviewRound::getId).toList();
        List<InterviewSlot> allSlots =
                interviewSlotRepository.findByRoundIdInOrderByStartAtAsc(roundIds);
        Map<Long, List<InterviewSlot>> slotsByRound =
                allSlots.stream().collect(Collectors.groupingBy(InterviewSlot::getRoundId));
        Map<Long, InterviewSlot> slotsById =
                allSlots.stream()
                        .collect(Collectors.toMap(InterviewSlot::getId, Function.identity()));

        Map<Long, List<InterviewSchedule>> schedulesByRound =
                interviewScheduleRepository
                        .findByRoundIdInOrderByCreatedAtDescIdDesc(roundIds)
                        .stream()
                        .collect(Collectors.groupingBy(InterviewSchedule::getRoundId));

        Set<Long> jobIds = apps.stream().map(Application::getJobId).collect(Collectors.toSet());
        Map<Long, JobRecruitmentInfoDto> jobs = jobRecruitmentQueryService.getJobsByIds(jobIds);
        Set<Long> companyIds =
                jobs.values().stream()
                        .map(JobRecruitmentInfoDto::companyId)
                        .filter(Objects::nonNull)
                        .collect(Collectors.toSet());
        Map<Long, String> companyNames =
                jobRecruitmentQueryService.getCompanyNamesByIds(companyIds);

        List<CandidateInterviewInvitationResponse> invitations = new ArrayList<>();
        for (InterviewRound round : rounds) {
            List<InterviewSlot> roundSlots = slotsByRound.getOrDefault(round.getId(), List.of());
            List<InterviewSchedule> roundSchedules =
                    schedulesByRound.getOrDefault(round.getId(), List.of());
            if (roundSlots.isEmpty() && roundSchedules.isEmpty()) {
                continue;
            }
            Application app = appsById.get(round.getApplicationId());
            JobRecruitmentInfoDto job = jobs.get(app.getJobId());
            String compName = resolveCompanyName(job, companyNames);
            List<InterviewSlotResponse> slotDtos =
                    roundSlots.stream().map(RecruitmentMapper::toSlotResponse).toList();
            List<InterviewScheduleResponse> scheduleDtos =
                    roundSchedules.stream()
                            .map(sch -> RecruitmentMapper.toScheduleResponse(sch, slotsById))
                            .toList();
            InterviewScheduleResponse activeSchedule =
                    scheduleDtos.stream()
                            .filter(s -> s.status() == InterviewScheduleStatus.SCHEDULED)
                            .findFirst()
                            .orElseGet(
                                    () ->
                                            scheduleDtos.stream()
                                                    .filter(
                                                            s ->
                                                                    s.status()
                                                                            == InterviewScheduleStatus
                                                                                    .DONE)
                                                    .findFirst()
                                                    .orElse(null));

            invitations.add(
                    new CandidateInterviewInvitationResponse(
                            round.getId(),
                            app.getId(),
                            round.getRoundNo(),
                            round.getName(),
                            round.getNote(),
                            round.getInterviewerEmail(),
                            app.getJobId(),
                            job != null ? job.title() : "",
                            job != null ? job.companyId() : null,
                            compName,
                            app.getStatus(),
                            slotDtos,
                            activeSchedule,
                            scheduleDtos));
        }
        return invitations;
    }

    @Override
    public InterviewScheduleResponse pickSlot(
            Long roundId, Long candidateUserId, PickInterviewSlotRequest request) {
        InterviewRound round = findRound(roundId);
        Application app = findApplication(round.getApplicationId());
        OwnershipGuard.requireSelf(candidateUserId, app.getUserId(), ROUND_NOT_FOUND);

        if (app.getStatus().isTerminal()) {
            throw new ConflictException(
                    "APPLICATION_TERMINAL",
                    "Đơn ứng tuyển đã ở trạng thái kết thúc, không thể chọn lịch phỏng vấn.");
        }

        // Acquire pessimistic lock on all slots in this round to serialize concurrent picks
        List<InterviewSlot> lockedSlots = interviewSlotRepository.findLockedByRoundId(roundId);

        if (interviewScheduleRepository
                .findByRoundIdAndStatus(roundId, InterviewScheduleStatus.SCHEDULED)
                .isPresent()) {
            throw new ConflictException(
                    "SCHEDULE_ALREADY_EXISTS",
                    "Vòng phỏng vấn này đã được xác nhận lịch trước đó.");
        }

        InterviewSlot pickedSlot =
                lockedSlots.stream()
                        .filter(s -> s.getId().equals(request.slotId()))
                        .findFirst()
                        .orElseThrow(() -> new ResourceNotFoundException(SLOT_NOT_FOUND));

        if (pickedSlot.getStatus() != InterviewSlotStatus.OPEN) {
            throw new ConflictException(
                    "SLOT_NOT_AVAILABLE", "Khung giờ này đã bị hủy hoặc đã được chọn trước đó.");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        if (!pickedSlot.getStartAt().isAfter(now)) {
            throw new ConflictException(
                    "SLOT_EXPIRED", "Khung giờ phỏng vấn này đã qua thời điểm hiện tại.");
        }

        JobRecruitmentInfoDto job = jobRecruitmentQueryService.getJobById(app.getJobId());
        String companyName = resolveCompanyName(job);
        String meetTitle = String.format("%s - %s (%s)", round.getName(), job.title(), companyName);
        String meetUrl =
                externalApiClient.createMeetRoom(
                        meetTitle, pickedSlot.getStartAt(), pickedSlot.getEndAt());

        pickedSlot.setStatus(InterviewSlotStatus.PICKED);
        interviewSlotRepository.save(pickedSlot);
        for (InterviewSlot other : lockedSlots) {
            if (!other.getId().equals(pickedSlot.getId())
                    && other.getStatus() == InterviewSlotStatus.OPEN) {
                other.setStatus(InterviewSlotStatus.CANCELLED);
                interviewSlotRepository.save(other);
            }
        }

        round.setScheduledAt(pickedSlot.getStartAt());
        interviewRoundRepository.save(round);

        InterviewSchedule savedSchedule =
                interviewScheduleRepository.save(
                        new InterviewSchedule(roundId, pickedSlot.getId(), meetUrl));

        UserSummaryDto candidate = identityPublicService.getUserById(app.getUserId());
        String candidateEmail = candidate != null ? candidate.email() : null;
        String candidateName = candidate != null ? candidate.fullName() : "Ứng viên";

        String icsContent =
                IcsCalendarBuilder.buildInterviewInvite(
                        savedSchedule.getId(),
                        meetTitle,
                        "Phòng họp trực tuyến Rikkei Meet: " + meetUrl,
                        meetUrl,
                        pickedSlot.getStartAt(),
                        pickedSlot.getEndAt(),
                        round.getInterviewerEmail(),
                        candidateEmail,
                        savedSchedule.getCreatedAt());

        // Notify Candidate + Interviewer/HR with .ics invite
        recruitmentMailService.sendInterviewConfirmedWithIcs(
                candidateEmail,
                candidateName,
                candidateName,
                job.title(),
                companyName,
                round.getName(),
                pickedSlot.getStartAt(),
                pickedSlot.getEndAt(),
                meetUrl,
                icsContent);

        recruitmentMailService.sendInterviewConfirmedWithIcs(
                round.getInterviewerEmail(),
                "Người phỏng vấn / HR",
                candidateName,
                job.title(),
                companyName,
                round.getName(),
                pickedSlot.getStartAt(),
                pickedSlot.getEndAt(),
                meetUrl,
                icsContent);

        return RecruitmentMapper.toScheduleResponse(
                savedSchedule, Map.of(pickedSlot.getId(), pickedSlot));
    }

    @Override
    @Transactional(readOnly = true)
    public List<HrInterviewCalendarItemResponse> getHrCompanyInterviews(
            UserPrincipal principal, OffsetDateTime from, OffsetDateTime to) {
        Long companyId = principal != null ? principal.getCompanyId() : null;
        if (companyId == null) {
            return List.of();
        }
        List<Long> companyJobIds = jobRecruitmentQueryService.getJobIdsByCompanyId(companyId);
        if (companyJobIds.isEmpty()) {
            return List.of();
        }

        List<Application> apps =
                applicationRepository
                        .findFilteredByJobIds(
                                companyJobIds,
                                null,
                                null,
                                org.springframework.data.domain.PageRequest.of(0, 500))
                        .getContent();
        if (apps.isEmpty()) {
            return List.of();
        }
        Map<Long, Application> appsById =
                apps.stream().collect(Collectors.toMap(Application::getId, Function.identity()));

        List<InterviewRound> rounds =
                apps.stream()
                        .flatMap(
                                a ->
                                        interviewRoundRepository
                                                .findByApplicationIdOrderByRoundNoAsc(a.getId())
                                                .stream())
                        .toList();
        if (rounds.isEmpty()) {
            return List.of();
        }
        Map<Long, InterviewRound> roundsById =
                rounds.stream()
                        .collect(Collectors.toMap(InterviewRound::getId, Function.identity()));

        List<InterviewSchedule> schedules =
                interviewScheduleRepository.findByRoundIdInOrderByCreatedAtDescIdDesc(
                        roundsById.keySet());
        if (schedules.isEmpty()) {
            return List.of();
        }

        List<Long> slotIds =
                schedules.stream().map(InterviewSchedule::getSlotId).distinct().toList();
        Map<Long, InterviewSlot> slotsById =
                interviewSlotRepository.findAllById(slotIds).stream()
                        .collect(Collectors.toMap(InterviewSlot::getId, Function.identity()));

        Map<Long, JobRecruitmentInfoDto> jobsById =
                jobRecruitmentQueryService.getJobsByIds(companyJobIds);
        Set<Long> candidateIds =
                apps.stream().map(Application::getUserId).collect(Collectors.toSet());
        Map<Long, UserSummaryDto> usersById = identityPublicService.getUsersByIds(candidateIds);

        List<HrInterviewCalendarItemResponse> result = new ArrayList<>();
        for (InterviewSchedule sch : schedules) {
            InterviewSlot slot = slotsById.get(sch.getSlotId());
            if (slot == null) {
                continue;
            }
            if (from != null && slot.getEndAt().isBefore(from)) {
                continue;
            }
            if (to != null && slot.getStartAt().isAfter(to)) {
                continue;
            }
            InterviewRound round = roundsById.get(sch.getRoundId());
            Application app = round != null ? appsById.get(round.getApplicationId()) : null;
            if (round == null || app == null) {
                continue;
            }
            JobRecruitmentInfoDto job = jobsById.get(app.getJobId());
            UserSummaryDto candidate = usersById.get(app.getUserId());

            result.add(
                    new HrInterviewCalendarItemResponse(
                            sch.getId(),
                            round.getId(),
                            app.getId(),
                            round.getRoundNo(),
                            round.getName(),
                            round.getInterviewerEmail(),
                            app.getUserId(),
                            candidate != null ? candidate.fullName() : "",
                            candidate != null ? candidate.email() : "",
                            app.getJobId(),
                            job != null ? job.title() : "",
                            slot.getStartAt(),
                            slot.getEndAt(),
                            sch.getMeetUrl(),
                            sch.getStatus(),
                            sch.getReminded24hAt(),
                            sch.getReminded1hAt()));
        }
        result.sort(Comparator.comparing(HrInterviewCalendarItemResponse::startAt));
        return result;
    }

    @Override
    public int sendScheduledReminders() {
        List<InterviewSchedule> scheduledList =
                interviewScheduleRepository.findByStatus(InterviewScheduleStatus.SCHEDULED);
        if (scheduledList.isEmpty()) {
            return 0;
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        int sentCount = 0;

        for (InterviewSchedule schedule : scheduledList) {
            InterviewSlot slot =
                    interviewSlotRepository.findById(schedule.getSlotId()).orElse(null);
            if (slot == null || !slot.getStartAt().isAfter(now)) {
                continue;
            }
            long minutesUntilStart = Duration.between(now, slot.getStartAt()).toMinutes();

            boolean shouldSend24h =
                    minutesUntilStart > 60L
                            && minutesUntilStart <= 24L * 60L
                            && schedule.getReminded24hAt() == null;
            boolean shouldSend1h =
                    minutesUntilStart >= 0L
                            && minutesUntilStart <= 60L
                            && schedule.getReminded1hAt() == null;

            if (!shouldSend24h && !shouldSend1h) {
                continue;
            }

            InterviewRound round =
                    interviewRoundRepository.findById(schedule.getRoundId()).orElse(null);
            Application app =
                    round != null
                            ? applicationRepository.findById(round.getApplicationId()).orElse(null)
                            : null;
            if (round == null || app == null) {
                continue;
            }

            JobRecruitmentInfoDto job =
                    jobRecruitmentQueryService.findJobById(app.getJobId()).orElse(null);
            String jobTitle = job != null ? job.title() : "";
            String companyName = resolveCompanyName(job);
            UserSummaryDto candidate = identityPublicService.getUserById(app.getUserId());
            String candidateEmail = candidate != null ? candidate.email() : null;
            String candidateName = candidate != null ? candidate.fullName() : "Ứng viên";

            String milestoneLabel = shouldSend1h ? "Trước 1 giờ" : "Trước 24 giờ";

            recruitmentMailService.sendInterviewReminderEmail(
                    candidateEmail,
                    candidateName,
                    candidateName,
                    jobTitle,
                    companyName,
                    round.getName(),
                    slot.getStartAt(),
                    slot.getEndAt(),
                    schedule.getMeetUrl(),
                    milestoneLabel);

            recruitmentMailService.sendInterviewReminderEmail(
                    round.getInterviewerEmail(),
                    "Người phỏng vấn / HR",
                    candidateName,
                    jobTitle,
                    companyName,
                    round.getName(),
                    slot.getStartAt(),
                    slot.getEndAt(),
                    schedule.getMeetUrl(),
                    milestoneLabel);

            if (shouldSend24h) {
                schedule.setReminded24hAt(now);
            }
            if (shouldSend1h) {
                schedule.setReminded1hAt(now);
            }
            interviewScheduleRepository.save(schedule);
            sentCount++;
        }

        if (sentCount > 0) {
            log.info("Sent {} interview schedule reminder batch(es) at {}", sentCount, now);
        }
        return sentCount;
    }

    private void validateSlotsInput(ProposeInterviewSlotsRequest request) {
        if (request == null || request.slots() == null || request.slots().isEmpty()) {
            throw new ValidationException("Phải đề xuất ít nhất 1 khung giờ phỏng vấn.");
        }
        if (request.slots().size() > 5) {
            throw new ValidationException("Chỉ được đề xuất tối đa 5 khung giờ phỏng vấn.");
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        for (InterviewSlotInput input : request.slots()) {
            if (input.startAt() == null || input.endAt() == null) {
                throw new ValidationException(
                        "Thời gian bắt đầu và kết thúc khung giờ không được để trống.");
            }
            if (!input.startAt().isAfter(now)) {
                throw new ValidationException(
                        "Thời gian bắt đầu khung giờ phỏng vấn phải nằm trong tương lai.");
            }
            if (!input.endAt().isAfter(input.startAt())) {
                throw new ValidationException("Thời gian kết thúc phải sau thời gian bắt đầu.");
            }
            long durationMinutes = Duration.between(input.startAt(), input.endAt()).toMinutes();
            if (durationMinutes < MIN_SLOT_DURATION_MINUTES) {
                throw new ValidationException(
                        "Mỗi khung giờ phỏng vấn phải có thời lượng tối thiểu 30 phút.");
            }
        }
    }

    private List<InterviewSlotResponse> createOpenSlots(
            Long roundId, List<InterviewSlotInput> inputs) {
        List<InterviewSlot> created = new ArrayList<>();
        for (InterviewSlotInput input : inputs) {
            created.add(
                    interviewSlotRepository.save(
                            new InterviewSlot(roundId, input.startAt(), input.endAt())));
        }
        created.sort(Comparator.comparing(InterviewSlot::getStartAt));
        return created.stream().map(RecruitmentMapper::toSlotResponse).toList();
    }

    private InterviewRound findRound(Long roundId) {
        return interviewRoundRepository
                .findById(roundId)
                .orElseThrow(() -> new ResourceNotFoundException(ROUND_NOT_FOUND));
    }

    private Application findApplication(Long applicationId) {
        return applicationRepository
                .findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException(ROUND_NOT_FOUND));
    }

    private String resolveCompanyName(JobRecruitmentInfoDto job) {
        if (job == null) {
            return "";
        }
        if (job.companyId() != null) {
            Map<Long, String> names =
                    jobRecruitmentQueryService.getCompanyNamesByIds(List.of(job.companyId()));
            String mapped = names.get(job.companyId());
            if (mapped != null && !mapped.isBlank()) {
                return mapped;
            }
        }
        return job.companyName() != null ? job.companyName() : "";
    }

    private static String resolveCompanyName(
            JobRecruitmentInfoDto job, Map<Long, String> companyNames) {
        if (job == null) {
            return "";
        }
        if (job.companyId() != null) {
            String mapped = companyNames.get(job.companyId());
            if (mapped != null && !mapped.isBlank()) {
                return mapped;
            }
        }
        return job.companyName() != null ? job.companyName() : "";
    }
}
