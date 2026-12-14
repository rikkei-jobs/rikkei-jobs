package com.rikkei.jobs.recruitment.integration;

import java.time.OffsetDateTime;

/**
 * Payload for dispatching 24h and 1h interview reminder emails outside any database transaction
 * after {@code InterviewReminderTxService} claims the reminder timestamp.
 */
public record InterviewReminderNotificationEvent(
        Long scheduleId,
        Long roundId,
        Long applicationId,
        Long candidateUserId,
        String candidateEmail,
        String candidateName,
        String interviewerEmail,
        String jobTitle,
        String companyName,
        String roundName,
        OffsetDateTime startAt,
        OffsetDateTime endAt,
        String meetUrl,
        String milestoneLabel) {}
