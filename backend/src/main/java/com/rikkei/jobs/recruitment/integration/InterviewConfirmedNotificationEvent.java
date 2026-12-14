package com.rikkei.jobs.recruitment.integration;

import java.time.OffsetDateTime;

/**
 * Domain event published when a candidate picks an interview slot in UT-06 so confirmation emails
 * with the {@code .ics} calendar invite are dispatched strictly after commit.
 */
public record InterviewConfirmedNotificationEvent(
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
        OffsetDateTime createdAt) {}
