package com.rikkei.jobs.recruitment.integration;

import java.time.OffsetDateTime;

/**
 * Domain event published when HR reschedules a round that had an active {@code SCHEDULED} meeting
 * so cancellation notice emails are dispatched strictly after commit.
 */
public record InterviewRescheduledNotificationEvent(
        Long cancelledScheduleId,
        Long roundId,
        Long applicationId,
        Long candidateUserId,
        String candidateEmail,
        String candidateName,
        String interviewerEmail,
        String jobTitle,
        String companyName,
        String roundName,
        OffsetDateTime previousStartAt,
        OffsetDateTime previousEndAt) {}
