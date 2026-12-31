package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.integration.InterviewExpiredNotificationEvent;
import com.rikkei.jobs.recruitment.integration.JobSummaryDto;
import com.rikkei.jobs.recruitment.integration.JobVerificationClient;
import com.rikkei.jobs.recruitment.model.Application;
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
import java.time.OffsetDateTime;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Expires one interview round per transaction, so a failing round never rolls back the others.
 * Running it again on the same round changes nothing. It never changes the application status: what
 * happens next is HR's decision.
 */
@Service
public class InterviewExpiryTxService {

    private static final Logger log = LoggerFactory.getLogger(InterviewExpiryTxService.class);

    private final InterviewRoundRepository interviewRoundRepository;
    private final InterviewSlotRepository interviewSlotRepository;
    private final InterviewScheduleRepository interviewScheduleRepository;
    private final ApplicationRepository applicationRepository;
    private final JobVerificationClient jobVerificationClient;
    private final IdentityPublicService identityPublicService;
    private final ApplicationEventPublisher eventPublisher;

    public InterviewExpiryTxService(
            InterviewRoundRepository interviewRoundRepository,
            InterviewSlotRepository interviewSlotRepository,
            InterviewScheduleRepository interviewScheduleRepository,
            ApplicationRepository applicationRepository,
            JobVerificationClient jobVerificationClient,
            IdentityPublicService identityPublicService,
            ApplicationEventPublisher eventPublisher) {
        this.interviewRoundRepository = interviewRoundRepository;
        this.interviewSlotRepository = interviewSlotRepository;
        this.interviewScheduleRepository = interviewScheduleRepository;
        this.applicationRepository = applicationRepository;
        this.jobVerificationClient = jobVerificationClient;
        this.identityPublicService = identityPublicService;
        this.eventPublisher = eventPublisher;
    }

    /** Returns how many slots and schedules changed state. */
    @Transactional(propagation = Propagation.REQUIRES_NEW, rollbackFor = Exception.class)
    public int expireRound(Long roundId, OffsetDateTime now, OffsetDateTime noShowCutoff) {
        Long applicationId = interviewRoundRepository.findApplicationIdById(roundId).orElse(null);
        if (applicationId == null) {
            return 0;
        }
        // Canonical AB-BA lock order: Application -> InterviewRound -> InterviewSlot -> Schedule.
        Application app = applicationRepository.findByIdForUpdate(applicationId).orElse(null);
        InterviewRound round = interviewRoundRepository.findByIdForUpdate(roundId).orElse(null);
        if (app == null || round == null) {
            return 0;
        }
        List<InterviewSlot> slots = interviewSlotRepository.findLockedByRoundId(roundId);
        InterviewSchedule schedule =
                interviewScheduleRepository
                        .findByRoundIdAndStatusForUpdate(roundId, InterviewScheduleStatus.SCHEDULED)
                        .orElse(null);
        boolean awaitingOutcome =
                !app.getStatus().isTerminal() && round.getResult() == InterviewResult.PENDING;

        int expiredSlots = 0;
        for (InterviewSlot slot : slots) {
            if (slot.getStatus() == InterviewSlotStatus.OPEN && !slot.getEndAt().isAfter(now)) {
                expire(slot, now);
                expiredSlots++;
            }
        }
        boolean invitationLapsed =
                expiredSlots > 0
                        && schedule == null
                        && slots.stream().noneMatch(s -> s.getStatus() == InterviewSlotStatus.OPEN);
        if (awaitingOutcome && invitationLapsed) {
            publish(app, round, false, null);
        }

        int noShows = 0;
        if (awaitingOutcome && schedule != null) {
            InterviewSlot picked =
                    slots.stream()
                            .filter(s -> s.getId().equals(schedule.getSlotId()))
                            .findFirst()
                            .orElse(null);
            if (picked != null && !picked.getEndAt().isAfter(noShowCutoff)) {
                schedule.setStatus(InterviewScheduleStatus.NO_SHOW);
                schedule.setUpdatedAt(now);
                interviewScheduleRepository.saveAndFlush(schedule);
                // Frees the one-picked-slot-per-round index so new slots can be picked.
                expire(picked, now);
                publish(app, round, true, picked);
                noShows = 1;
            }
        }

        if (expiredSlots + noShows > 0) {
            log.info(
                    "Interview expiry roundId={} expiredSlots={} noShows={}",
                    roundId,
                    expiredSlots,
                    noShows);
        }
        return expiredSlots + noShows;
    }

    private void expire(InterviewSlot slot, OffsetDateTime now) {
        slot.setStatus(InterviewSlotStatus.EXPIRED);
        slot.setUpdatedAt(now);
        interviewSlotRepository.saveAndFlush(slot);
    }

    private void publish(
            Application app, InterviewRound round, boolean noShow, InterviewSlot slot) {
        JobSummaryDto job = jobVerificationClient.getJobSummary(app.getJobId());
        UserSummaryDto candidate = identityPublicService.getUserById(app.getUserId());
        eventPublisher.publishEvent(
                new InterviewExpiredNotificationEvent(
                        round.getId(),
                        candidate != null ? candidate.email() : null,
                        candidate != null ? candidate.fullName() : null,
                        round.getInterviewerEmail(),
                        job.title(),
                        job.companyName(),
                        round.getName(),
                        noShow,
                        slot != null ? slot.getStartAt() : null,
                        slot != null ? slot.getEndAt() : null));
    }
}
