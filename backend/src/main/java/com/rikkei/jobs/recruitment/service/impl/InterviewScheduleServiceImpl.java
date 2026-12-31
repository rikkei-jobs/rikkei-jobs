package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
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
import com.rikkei.jobs.recruitment.service.InterviewScheduleService;
import com.rikkei.jobs.recruitment.service.impl.InterviewScheduleTxService.PickSlotPrep;
import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Service implementing UT-06 interview scheduling: slot proposal (1-5 future non-overlapping slots
 * >=30m), concurrent-safe candidate slot selection with Rikkei Meet room creation outside DB
 * transactions, post-commit .ics invites, HR rescheduling, intra-module calendar query, and 24h/1h
 * idempotent reminders.
 */
@Service
@Transactional(readOnly = true)
public class InterviewScheduleServiceImpl implements InterviewScheduleService {

    private static final Logger log = LoggerFactory.getLogger(InterviewScheduleServiceImpl.class);
    private static final long MIN_SLOT_DURATION_MINUTES = 30L;
    private static final long HOURS_24_MINUTES = 24L * 60L;
    private static final long HOURS_1_MINUTES = 60L;
    private static final String ROUND_NOT_FOUND = "Không tìm thấy vòng phỏng vấn";
    private static final List<ApplicationStatus> TERMINAL_STATUSES =
            List.of(
                    ApplicationStatus.HIRED,
                    ApplicationStatus.REJECTED,
                    ApplicationStatus.WITHDRAWN);

    private final InterviewRoundRepository interviewRoundRepository;
    private final InterviewSlotRepository interviewSlotRepository;
    private final InterviewScheduleRepository interviewScheduleRepository;
    private final ApplicationRepository applicationRepository;
    private final JobVerificationClient jobVerificationClient;
    private final IdentityPublicService identityPublicService;
    private final ExternalApiClient externalApiClient;
    private final InterviewScheduleTxService interviewScheduleTxService;
    private final InterviewReminderTxService interviewReminderTxService;
    private final InterviewExpiryTxService interviewExpiryTxService;
    private final long noShowGraceMinutes;
    private final InterviewNotificationListener interviewNotificationListener;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;

    public InterviewScheduleServiceImpl(
            InterviewRoundRepository interviewRoundRepository,
            InterviewSlotRepository interviewSlotRepository,
            InterviewScheduleRepository interviewScheduleRepository,
            ApplicationRepository applicationRepository,
            JobVerificationClient jobVerificationClient,
            IdentityPublicService identityPublicService,
            ExternalApiClient externalApiClient,
            InterviewScheduleTxService interviewScheduleTxService,
            InterviewReminderTxService interviewReminderTxService,
            InterviewExpiryTxService interviewExpiryTxService,
            @Value("${app.recruitment.interview-no-show-grace-minutes:1440}")
                    long noShowGraceMinutes,
            InterviewNotificationListener interviewNotificationListener,
            ApplicationEventPublisher eventPublisher,
            Clock clock) {
        this.interviewRoundRepository = interviewRoundRepository;
        this.interviewSlotRepository = interviewSlotRepository;
        this.interviewScheduleRepository = interviewScheduleRepository;
        this.applicationRepository = applicationRepository;
        this.jobVerificationClient = jobVerificationClient;
        this.identityPublicService = identityPublicService;
        this.externalApiClient = externalApiClient;
        this.interviewScheduleTxService = interviewScheduleTxService;
        this.interviewReminderTxService = interviewReminderTxService;
        this.interviewExpiryTxService = interviewExpiryTxService;
        this.noShowGraceMinutes = noShowGraceMinutes;
        this.interviewNotificationListener = interviewNotificationListener;
        this.eventPublisher = eventPublisher;
        this.clock = clock;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public List<InterviewSlotResponse> proposeSlots(
            Long roundId, UserPrincipal principal, ProposeInterviewSlotsRequest request) {
        if (roundId == null || roundId <= 0) {
            throw new ResourceNotFoundException(ROUND_NOT_FOUND);
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        validateSlotsInput(request, now);

        Long applicationId =
                interviewRoundRepository
                        .findApplicationIdById(roundId)
                        .orElseThrow(() -> new ResourceNotFoundException(ROUND_NOT_FOUND));

        // Canonical AB-BA lock order: Application -> InterviewRound -> InterviewSlot -> Schedule.
        Application app =
                applicationRepository
                        .findByIdForUpdate(applicationId)
                        .orElseThrow(() -> new ResourceNotFoundException(ROUND_NOT_FOUND));
        InterviewRound round =
                interviewRoundRepository
                        .findByIdForUpdate(roundId)
                        .orElseThrow(() -> new ResourceNotFoundException(ROUND_NOT_FOUND));

        JobSummaryDto job = jobVerificationClient.getJobSummary(app.getJobId());
        OwnershipGuard.requireCompanyAccess(principal, job.companyId(), ROUND_NOT_FOUND);
        validateRoundEditable(app, round, "đề xuất lịch");

        List<InterviewSlot> existingSlots = interviewSlotRepository.findLockedByRoundId(roundId);
        if (interviewScheduleRepository
                .findByRoundIdAndStatusForUpdate(roundId, InterviewScheduleStatus.SCHEDULED)
                .isPresent()) {
            throw new ConflictException(
                    "SCHEDULE_ALREADY_EXISTS",
                    "Vòng phỏng vấn đã có lịch xác nhận, vui lòng sử dụng chức năng Đổi lịch phỏng vấn.");
        }

        for (InterviewSlot existing : existingSlots) {
            if (existing.getStatus() == InterviewSlotStatus.OPEN) {
                existing.setStatus(InterviewSlotStatus.CANCELLED);
                existing.setUpdatedAt(now);
                interviewSlotRepository.saveAndFlush(existing);
            }
        }

        return createOpenSlots(roundId, request.slots(), now);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public List<InterviewSlotResponse> rescheduleRound(
            Long roundId, UserPrincipal principal, ProposeInterviewSlotsRequest request) {
        if (roundId == null || roundId <= 0) {
            throw new ResourceNotFoundException(ROUND_NOT_FOUND);
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        validateSlotsInput(request, now);

        Long applicationId =
                interviewRoundRepository
                        .findApplicationIdById(roundId)
                        .orElseThrow(() -> new ResourceNotFoundException(ROUND_NOT_FOUND));

        // Canonical AB-BA lock order: Application -> InterviewRound -> InterviewSlot -> Schedule.
        Application app =
                applicationRepository
                        .findByIdForUpdate(applicationId)
                        .orElseThrow(() -> new ResourceNotFoundException(ROUND_NOT_FOUND));
        InterviewRound round =
                interviewRoundRepository
                        .findByIdForUpdate(roundId)
                        .orElseThrow(() -> new ResourceNotFoundException(ROUND_NOT_FOUND));

        JobSummaryDto job = jobVerificationClient.getJobSummary(app.getJobId());
        OwnershipGuard.requireCompanyAccess(principal, job.companyId(), ROUND_NOT_FOUND);
        validateRoundEditable(app, round, "đổi lịch");

        List<InterviewSlot> existingSlots = interviewSlotRepository.findLockedByRoundId(roundId);
        Map<Long, InterviewSlot> slotsById =
                existingSlots.stream()
                        .collect(Collectors.toMap(InterviewSlot::getId, Function.identity()));

        Optional<InterviewSchedule> activeScheduleOpt =
                interviewScheduleRepository.findByRoundIdAndStatusForUpdate(
                        roundId, InterviewScheduleStatus.SCHEDULED);
        if (activeScheduleOpt.isPresent()) {
            InterviewSchedule active = activeScheduleOpt.get();
            InterviewSlot prevSlot = slotsById.get(active.getSlotId());
            active.setStatus(InterviewScheduleStatus.CANCELLED);
            active.setUpdatedAt(now);
            interviewScheduleRepository.saveAndFlush(active);

            UserSummaryDto candidate = identityPublicService.getUserById(app.getUserId());
            eventPublisher.publishEvent(
                    new InterviewRescheduledNotificationEvent(
                            active.getId(),
                            round.getId(),
                            app.getId(),
                            app.getUserId(),
                            candidate != null ? candidate.email() : null,
                            candidate != null ? candidate.fullName() : "Ứng viên",
                            round.getInterviewerEmail(),
                            job.title() != null ? job.title() : "",
                            job.companyName() != null ? job.companyName() : "",
                            round.getName(),
                            prevSlot != null ? prevSlot.getStartAt() : null,
                            prevSlot != null ? prevSlot.getEndAt() : null));
        }

        for (InterviewSlot slot : existingSlots) {
            if (slot.getStatus() == InterviewSlotStatus.OPEN
                    || slot.getStatus() == InterviewSlotStatus.PICKED) {
                slot.setStatus(InterviewSlotStatus.CANCELLED);
                slot.setUpdatedAt(now);
                interviewSlotRepository.saveAndFlush(slot);
            }
        }

        round.setScheduledAt(null);
        round.setUpdatedAt(now);
        interviewRoundRepository.saveAndFlush(round);

        return createOpenSlots(roundId, request.slots(), now);
    }

    @Override
    public List<CandidateInterviewInvitationResponse> getCandidateInvitations(
            Long candidateUserId) {
        if (candidateUserId == null || candidateUserId <= 0) {
            return List.of();
        }
        List<Application> apps =
                applicationRepository.findByUserIdOrderByCreatedAtDescIdDesc(candidateUserId);
        if (apps.isEmpty()) {
            return List.of();
        }
        Map<Long, Application> appsById =
                apps.stream().collect(Collectors.toMap(Application::getId, Function.identity()));
        List<InterviewRound> rounds =
                interviewRoundRepository.findByApplicationIdInOrderByApplicationIdAscRoundNoAsc(
                        appsById.keySet());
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
        Map<Long, JobSummaryDto> jobsById = jobVerificationClient.getJobSummaries(jobIds);

        List<CandidateInterviewInvitationResponse> invitations = new ArrayList<>();
        for (InterviewRound round : rounds) {
            List<InterviewSlot> roundSlots = slotsByRound.getOrDefault(round.getId(), List.of());
            List<InterviewSchedule> roundSchedules =
                    schedulesByRound.getOrDefault(round.getId(), List.of());
            if (roundSlots.isEmpty() && roundSchedules.isEmpty()) {
                continue;
            }
            Application app = appsById.get(round.getApplicationId());
            JobSummaryDto job = jobsById.get(app.getJobId());
            String jobTitle = job != null && job.title() != null ? job.title() : "";
            Long companyId = job != null ? job.companyId() : null;
            String compName = job != null && job.companyName() != null ? job.companyName() : "";

            List<InterviewSlotResponse> slotDtos =
                    roundSlots.stream().map(InterviewScheduleMapper::toSlotResponse).toList();
            List<InterviewScheduleResponse> scheduleDtos =
                    roundSchedules.stream()
                            .map(sch -> InterviewScheduleMapper.toScheduleResponse(sch, slotsById))
                            .toList();
            InterviewScheduleResponse activeSchedule =
                    InterviewScheduleMapper.pickActiveSchedule(scheduleDtos);

            invitations.add(
                    new CandidateInterviewInvitationResponse(
                            round.getId(),
                            app.getId(),
                            round.getRoundNo(),
                            round.getName(),
                            round.getNote(),
                            round.getInterviewerEmail(),
                            app.getJobId(),
                            jobTitle,
                            companyId,
                            compName,
                            app.getStatus(),
                            slotDtos,
                            activeSchedule,
                            scheduleDtos));
        }
        return invitations;
    }

    @Override
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public InterviewScheduleResponse pickSlot(
            Long roundId, Long candidateUserId, PickInterviewSlotRequest request) {
        Long slotId = request != null ? request.slotId() : null;
        PickSlotPrep prep =
                interviewScheduleTxService.preparePickSlot(roundId, candidateUserId, slotId);

        String meetTitle =
                String.format(
                        "%s - %s (%s)", prep.roundName(), prep.jobTitle(), prep.companyName());
        String meetUrl = externalApiClient.createMeetRoom(meetTitle, prep.startAt(), prep.endAt());

        try {
            return interviewScheduleTxService.commitPickedSlot(prep, meetUrl);
        } catch (DataIntegrityViolationException | ObjectOptimisticLockingFailureException ex) {
            throw new ConflictException(
                    "SLOT_NOT_AVAILABLE",
                    "Khung giờ này đã được chọn hoặc lịch phỏng vấn đã thay đổi.");
        }
    }

    @Override
    public List<HrInterviewCalendarItemResponse> getHrCompanyInterviews(
            UserPrincipal principal, OffsetDateTime from, OffsetDateTime to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new ValidationException(
                    "Khoảng thời gian lọc không hợp lệ (from phải trước hoặc bằng to).");
        }
        Long companyId = principal != null ? principal.getCompanyId() : null;
        if (companyId == null) {
            return List.of();
        }
        Set<Long> companyJobIds = jobVerificationClient.findJobIdsByCompanyId(companyId);
        if (companyJobIds.isEmpty()) {
            return List.of();
        }

        List<CalendarScheduleRow> rows =
                interviewScheduleRepository.findCalendarSchedules(companyJobIds, from, to);
        if (rows.isEmpty()) {
            return List.of();
        }

        Set<Long> jobIds =
                rows.stream().map(CalendarScheduleRow::jobId).collect(Collectors.toSet());
        Set<Long> candidateIds =
                rows.stream().map(CalendarScheduleRow::candidateUserId).collect(Collectors.toSet());
        Map<Long, JobSummaryDto> jobsById = jobVerificationClient.getJobSummaries(jobIds);
        Map<Long, UserSummaryDto> usersById = identityPublicService.getUsersByIds(candidateIds);

        return rows.stream()
                .map(
                        row -> {
                            JobSummaryDto job = jobsById.get(row.jobId());
                            UserSummaryDto candidate = usersById.get(row.candidateUserId());
                            return new HrInterviewCalendarItemResponse(
                                    row.scheduleId(),
                                    row.roundId(),
                                    row.applicationId(),
                                    row.roundNo(),
                                    row.roundName(),
                                    row.interviewerEmail(),
                                    row.candidateUserId(),
                                    candidate != null && candidate.fullName() != null
                                            ? candidate.fullName()
                                            : "",
                                    candidate != null && candidate.email() != null
                                            ? candidate.email()
                                            : "",
                                    row.jobId(),
                                    job != null && job.title() != null ? job.title() : "",
                                    row.startAt(),
                                    row.endAt(),
                                    row.meetUrl(),
                                    row.status(),
                                    row.reminded24hAt(),
                                    row.reminded1hAt());
                        })
                .toList();
    }

    @Override
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public int sendScheduledReminders() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        OffsetDateTime cutoff24h = now.plusHours(24);
        List<ReminderCandidateRow> candidates =
                interviewScheduleRepository.findDueReminderCandidates(
                        now, cutoff24h, TERMINAL_STATUSES);
        if (candidates.isEmpty()) {
            return 0;
        }

        record DueReminder(ReminderCandidateRow row, boolean is1h) {}
        List<DueReminder> due = new ArrayList<>();
        for (ReminderCandidateRow row : candidates) {
            long minutesUntilStart = Duration.between(now, row.startAt()).toMinutes();
            boolean shouldSend24h =
                    minutesUntilStart > HOURS_1_MINUTES
                            && minutesUntilStart <= HOURS_24_MINUTES
                            && row.reminded24hAt() == null;
            boolean shouldSend1h =
                    minutesUntilStart >= 0L
                            && minutesUntilStart <= HOURS_1_MINUTES
                            && row.reminded1hAt() == null;
            if (shouldSend1h) {
                due.add(new DueReminder(row, true));
            } else if (shouldSend24h) {
                due.add(new DueReminder(row, false));
            }
        }
        if (due.isEmpty()) {
            return 0;
        }

        Set<Long> jobIds = due.stream().map(d -> d.row().jobId()).collect(Collectors.toSet());
        Set<Long> userIds =
                due.stream().map(d -> d.row().candidateUserId()).collect(Collectors.toSet());
        Map<Long, JobSummaryDto> jobsById = jobVerificationClient.getJobSummaries(jobIds);
        Map<Long, UserSummaryDto> usersById = identityPublicService.getUsersByIds(userIds);

        int sentCount = 0;
        for (DueReminder item : due) {
            ReminderCandidateRow row = item.row();
            boolean claimed =
                    interviewReminderTxService.claimReminder(row.scheduleId(), item.is1h(), now);
            if (!claimed) {
                continue;
            }
            JobSummaryDto job = jobsById.get(row.jobId());
            UserSummaryDto candidate = usersById.get(row.candidateUserId());
            String jobTitle = job != null && job.title() != null ? job.title() : "";
            String companyName = job != null && job.companyName() != null ? job.companyName() : "";
            String candidateEmail = candidate != null ? candidate.email() : null;
            String candidateName =
                    candidate != null && candidate.fullName() != null
                            ? candidate.fullName()
                            : "Ứng viên";
            String milestoneLabel = item.is1h() ? "Trước 1 giờ" : "Trước 24 giờ";

            interviewNotificationListener.sendInterviewReminder(
                    new InterviewReminderNotificationEvent(
                            row.scheduleId(),
                            row.roundId(),
                            row.applicationId(),
                            row.candidateUserId(),
                            candidateEmail,
                            candidateName,
                            row.interviewerEmail(),
                            jobTitle,
                            companyName,
                            row.roundName(),
                            row.startAt(),
                            row.endAt(),
                            row.meetUrl(),
                            milestoneLabel));
            sentCount++;
        }

        if (sentCount > 0) {
            log.info("Sent {} interview schedule reminder batch(es) at {}", sentCount, now);
        }
        return sentCount;
    }

    @Override
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public int expireOverdueInterviews() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        OffsetDateTime noShowCutoff = now.minusMinutes(noShowGraceMinutes);
        int changed = 0;
        for (Long roundId :
                interviewScheduleRepository.findRoundIdsDueForExpiry(
                        now, noShowCutoff, TERMINAL_STATUSES)) {
            try {
                changed += interviewExpiryTxService.expireRound(roundId, now, noShowCutoff);
            } catch (RuntimeException ex) {
                log.error(
                        "Interview expiry failed roundId={} exceptionType={}",
                        roundId,
                        ex.getClass().getName(),
                        ex);
            }
        }
        return changed;
    }

    private static void validateRoundEditable(
            Application app, InterviewRound round, String actionLabel) {
        if (app.getStatus().isTerminal()) {
            throw new ConflictException(
                    "APPLICATION_TERMINAL",
                    "Không thể " + actionLabel + " cho đơn ứng tuyển đã kết thúc.");
        }
        if (app.getStatus() != ApplicationStatus.INTERVIEW
                && app.getStatus() != ApplicationStatus.SCREENING) {
            throw new ConflictException(
                    "INVALID_APPLICATION_STATE",
                    "Chỉ có thể "
                            + actionLabel
                            + " khi đơn ứng tuyển đang ở trạng thái SCREENING hoặc INTERVIEW.");
        }
        if (round.getResult() != InterviewResult.PENDING) {
            throw new ConflictException(
                    "ROUND_ALREADY_EVALUATED",
                    "Vòng phỏng vấn đã có kết quả đánh giá, không thể " + actionLabel + ".");
        }
    }

    private static void validateSlotsInput(
            ProposeInterviewSlotsRequest request, OffsetDateTime now) {
        if (request == null || request.slots() == null || request.slots().isEmpty()) {
            throw new ValidationException("Phải đề xuất ít nhất 1 khung giờ phỏng vấn.");
        }
        if (request.slots().size() > 5) {
            throw new ValidationException("Chỉ được đề xuất tối đa 5 khung giờ phỏng vấn.");
        }
        List<InterviewSlotInput> sorted = new ArrayList<>(request.slots().size());
        for (InterviewSlotInput input : request.slots()) {
            if (input == null || input.startAt() == null || input.endAt() == null) {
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
            sorted.add(input);
        }
        sorted.sort(Comparator.comparing(InterviewSlotInput::startAt));
        for (int i = 1; i < sorted.size(); i++) {
            if (sorted.get(i - 1).endAt().isAfter(sorted.get(i).startAt())) {
                throw new ValidationException(
                        "Các khung giờ đề xuất trong cùng một lần gửi không được trùng lặp hoặc chồng chéo.");
            }
        }
    }

    private List<InterviewSlotResponse> createOpenSlots(
            Long roundId, List<InterviewSlotInput> inputs, OffsetDateTime now) {
        List<InterviewSlot> created = new ArrayList<>(inputs.size());
        for (InterviewSlotInput input : inputs) {
            created.add(
                    interviewSlotRepository.saveAndFlush(
                            new InterviewSlot(roundId, input.startAt(), input.endAt(), now, now)));
        }
        created.sort(Comparator.comparing(InterviewSlot::getStartAt));
        return created.stream().map(InterviewScheduleMapper::toSlotResponse).toList();
    }
}
