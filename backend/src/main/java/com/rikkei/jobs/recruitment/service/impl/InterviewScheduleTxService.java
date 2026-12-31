package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.InterviewScheduleResponse;
import com.rikkei.jobs.recruitment.integration.InterviewConfirmedNotificationEvent;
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
import com.rikkei.jobs.recruitment.repository.InterviewSlotRepository;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactional persistence coordinator for candidate slot picking (UT-06). Isolates read-only
 * pre-validation and final atomic commit from the external Rikkei Meet HTTP call so HikariCP
 * connections are never held across external network I/O (Rule 13 section 5).
 */
@Service
public class InterviewScheduleTxService {

    static final String ROUND_NOT_FOUND = "Không tìm thấy vòng phỏng vấn";
    static final String SLOT_NOT_FOUND = "Không tìm thấy khung giờ phỏng vấn";

    public record PickSlotPrep(
            Long roundId,
            Long applicationId,
            Long candidateUserId,
            Long slotId,
            OffsetDateTime startAt,
            OffsetDateTime endAt,
            String roundName,
            String interviewerEmail,
            String jobTitle,
            String companyName) {}

    private final InterviewRoundRepository interviewRoundRepository;
    private final InterviewSlotRepository interviewSlotRepository;
    private final InterviewScheduleRepository interviewScheduleRepository;
    private final ApplicationRepository applicationRepository;
    private final JobVerificationClient jobVerificationClient;
    private final IdentityPublicService identityPublicService;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;

    public InterviewScheduleTxService(
            InterviewRoundRepository interviewRoundRepository,
            InterviewSlotRepository interviewSlotRepository,
            InterviewScheduleRepository interviewScheduleRepository,
            ApplicationRepository applicationRepository,
            JobVerificationClient jobVerificationClient,
            IdentityPublicService identityPublicService,
            ApplicationEventPublisher eventPublisher,
            Clock clock) {
        this.interviewRoundRepository = interviewRoundRepository;
        this.interviewSlotRepository = interviewSlotRepository;
        this.interviewScheduleRepository = interviewScheduleRepository;
        this.applicationRepository = applicationRepository;
        this.jobVerificationClient = jobVerificationClient;
        this.identityPublicService = identityPublicService;
        this.eventPublisher = eventPublisher;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PickSlotPrep preparePickSlot(Long roundId, Long candidateUserId, Long slotId) {
        if (roundId == null || roundId <= 0) {
            throw new ResourceNotFoundException(ROUND_NOT_FOUND);
        }
        if (slotId == null || slotId <= 0) {
            throw new ResourceNotFoundException(SLOT_NOT_FOUND);
        }
        InterviewRound round =
                interviewRoundRepository
                        .findById(roundId)
                        .orElseThrow(() -> new ResourceNotFoundException(ROUND_NOT_FOUND));
        Application app =
                applicationRepository
                        .findById(round.getApplicationId())
                        .orElseThrow(() -> new ResourceNotFoundException(ROUND_NOT_FOUND));
        OwnershipGuard.requireSelf(candidateUserId, app.getUserId(), ROUND_NOT_FOUND);
        validatePickEligibility(app, round);

        if (interviewScheduleRepository
                .findByRoundIdAndStatus(roundId, InterviewScheduleStatus.SCHEDULED)
                .isPresent()) {
            throw new ConflictException(
                    "SCHEDULE_ALREADY_EXISTS",
                    "Vòng phỏng vấn này đã được xác nhận lịch trước đó.");
        }

        InterviewSlot targetSlot =
                interviewSlotRepository.findByRoundIdOrderByStartAtAsc(roundId).stream()
                        .filter(s -> s.getId().equals(slotId))
                        .findFirst()
                        .orElseThrow(() -> new ResourceNotFoundException(SLOT_NOT_FOUND));

        if (targetSlot.getStatus() == InterviewSlotStatus.EXPIRED) {
            throw slotExpired();
        }
        if (targetSlot.getStatus() != InterviewSlotStatus.OPEN) {
            throw new ConflictException(
                    "SLOT_NOT_AVAILABLE", "Khung giờ này đã bị hủy hoặc đã được chọn trước đó.");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        if (!targetSlot.getStartAt().isAfter(now)) {
            throw slotExpired();
        }

        JobSummaryDto job = jobVerificationClient.getJobSummary(app.getJobId());
        String jobTitle = job.title() != null ? job.title() : "";
        String companyName = job.companyName() != null ? job.companyName() : "";

        return new PickSlotPrep(
                round.getId(),
                app.getId(),
                candidateUserId,
                targetSlot.getId(),
                targetSlot.getStartAt(),
                targetSlot.getEndAt(),
                round.getName(),
                round.getInterviewerEmail(),
                jobTitle,
                companyName);
    }

    @Transactional(rollbackFor = Exception.class)
    public InterviewScheduleResponse commitPickedSlot(PickSlotPrep prep, String meetUrl) {
        // Canonical AB-BA lock order: Application -> InterviewRound -> InterviewSlot -> Schedule.
        Application app =
                applicationRepository
                        .findByIdForUpdate(prep.applicationId())
                        .orElseThrow(() -> new ResourceNotFoundException(ROUND_NOT_FOUND));
        InterviewRound round =
                interviewRoundRepository
                        .findByIdForUpdate(prep.roundId())
                        .orElseThrow(() -> new ResourceNotFoundException(ROUND_NOT_FOUND));
        OwnershipGuard.requireSelf(prep.candidateUserId(), app.getUserId(), ROUND_NOT_FOUND);
        validatePickEligibility(app, round);

        List<InterviewSlot> lockedSlots =
                interviewSlotRepository.findLockedByRoundId(prep.roundId());

        if (interviewScheduleRepository
                .findByRoundIdAndStatusForUpdate(prep.roundId(), InterviewScheduleStatus.SCHEDULED)
                .isPresent()) {
            throw new ConflictException(
                    "SCHEDULE_ALREADY_EXISTS",
                    "Vòng phỏng vấn này đã được xác nhận lịch trước đó.");
        }

        InterviewSlot pickedSlot =
                lockedSlots.stream()
                        .filter(s -> s.getId().equals(prep.slotId()))
                        .findFirst()
                        .orElseThrow(() -> new ResourceNotFoundException(SLOT_NOT_FOUND));

        if (pickedSlot.getStatus() == InterviewSlotStatus.EXPIRED) {
            throw slotExpired();
        }
        if (pickedSlot.getStatus() != InterviewSlotStatus.OPEN) {
            throw new ConflictException(
                    "SLOT_NOT_AVAILABLE", "Khung giờ này đã bị hủy hoặc đã được chọn trước đó.");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        if (!pickedSlot.getStartAt().isAfter(now)) {
            throw slotExpired();
        }

        pickedSlot.setStatus(InterviewSlotStatus.PICKED);
        pickedSlot.setUpdatedAt(now);
        interviewSlotRepository.saveAndFlush(pickedSlot);

        for (InterviewSlot other : lockedSlots) {
            if (!other.getId().equals(pickedSlot.getId())
                    && other.getStatus() == InterviewSlotStatus.OPEN) {
                other.setStatus(InterviewSlotStatus.CANCELLED);
                other.setUpdatedAt(now);
                interviewSlotRepository.saveAndFlush(other);
            }
        }

        round.setScheduledAt(pickedSlot.getStartAt());
        round.setUpdatedAt(now);
        interviewRoundRepository.saveAndFlush(round);

        InterviewSchedule savedSchedule =
                interviewScheduleRepository.saveAndFlush(
                        new InterviewSchedule(
                                prep.roundId(), pickedSlot.getId(), meetUrl, now, now));

        UserSummaryDto candidate = identityPublicService.getUserById(app.getUserId());
        String candidateEmail = candidate != null ? candidate.email() : null;
        String candidateName = candidate != null ? candidate.fullName() : "Ứng viên";

        eventPublisher.publishEvent(
                new InterviewConfirmedNotificationEvent(
                        savedSchedule.getId(),
                        round.getId(),
                        app.getId(),
                        app.getUserId(),
                        candidateEmail,
                        candidateName,
                        round.getInterviewerEmail(),
                        prep.jobTitle(),
                        prep.companyName(),
                        round.getName(),
                        pickedSlot.getStartAt(),
                        pickedSlot.getEndAt(),
                        meetUrl,
                        savedSchedule.getCreatedAt()));

        return InterviewScheduleMapper.toScheduleResponse(
                savedSchedule, Map.of(pickedSlot.getId(), pickedSlot));
    }

    private static ConflictException slotExpired() {
        return new ConflictException(
                "SLOT_EXPIRED", "Khung giờ phỏng vấn này đã qua thời điểm hiện tại.");
    }

    private static void validatePickEligibility(Application app, InterviewRound round) {
        if (app.getStatus().isTerminal()) {
            throw new ConflictException(
                    "APPLICATION_TERMINAL",
                    "Đơn ứng tuyển đã ở trạng thái kết thúc, không thể chọn lịch phỏng vấn.");
        }
        if (app.getStatus() != ApplicationStatus.INTERVIEW
                && app.getStatus() != ApplicationStatus.SCREENING) {
            throw new ConflictException(
                    "INVALID_APPLICATION_STATE",
                    "Chỉ có thể chọn lịch phỏng vấn khi đơn ứng tuyển đang ở trạng thái SCREENING hoặc INTERVIEW.");
        }
        if (round.getResult() != InterviewResult.PENDING) {
            throw new ConflictException(
                    "ROUND_ALREADY_EVALUATED",
                    "Vòng phỏng vấn đã có kết quả đánh giá, không thể chọn lịch.");
        }
    }
}
