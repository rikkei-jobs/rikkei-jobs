package com.rikkei.jobs.recruitment.scheduler;

import com.rikkei.jobs.recruitment.service.InterviewScheduleService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Scheduled job running every 15 minutes to send 24h and 1h interview reminders (UT-06). */
@Component
public class InterviewReminderScheduler {

    private final InterviewScheduleService interviewScheduleService;

    public InterviewReminderScheduler(InterviewScheduleService interviewScheduleService) {
        this.interviewScheduleService = interviewScheduleService;
    }

    @Scheduled(cron = "0 */15 * * * *")
    public void sendInterviewRemindersEvery15Minutes() {
        interviewScheduleService.sendScheduledReminders();
    }
}
