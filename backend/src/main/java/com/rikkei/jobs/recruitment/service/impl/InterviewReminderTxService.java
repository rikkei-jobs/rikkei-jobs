package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.recruitment.model.InterviewSchedule;
import com.rikkei.jobs.recruitment.model.InterviewScheduleStatus;
import com.rikkei.jobs.recruitment.repository.InterviewScheduleRepository;
import java.time.OffsetDateTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Isolated per-schedule reminder claim service using {@link Propagation#REQUIRES_NEW} so each
 * 24h/1h reminder milestone is claimed atomically before dispatching emails outside the
 * transaction.
 */
@Service
public class InterviewReminderTxService {

    private final InterviewScheduleRepository interviewScheduleRepository;

    public InterviewReminderTxService(InterviewScheduleRepository interviewScheduleRepository) {
        this.interviewScheduleRepository = interviewScheduleRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW, rollbackFor = Exception.class)
    public boolean claimReminder(Long scheduleId, boolean is1h, OffsetDateTime now) {
        if (scheduleId == null || now == null) {
            return false;
        }
        InterviewSchedule schedule =
                interviewScheduleRepository.findByIdForUpdate(scheduleId).orElse(null);
        if (schedule == null || schedule.getStatus() != InterviewScheduleStatus.SCHEDULED) {
            return false;
        }
        if (is1h) {
            if (schedule.getReminded1hAt() != null) {
                return false;
            }
            schedule.setReminded1hAt(now);
        } else {
            if (schedule.getReminded24hAt() != null) {
                return false;
            }
            schedule.setReminded24hAt(now);
        }
        schedule.setUpdatedAt(now);
        interviewScheduleRepository.saveAndFlush(schedule);
        return true;
    }
}
