package com.rikkei.jobs.recruitment.integration;

import java.time.OffsetDateTime;

/**
 * Published when an invitation lapses with no slot picked ({@code noShow} false) or a confirmed
 * meeting passes its grace period with no outcome ({@code noShow} true).
 */
public record InterviewExpiredNotificationEvent(
        Long roundId,
        String candidateEmail,
        String candidateName,
        String interviewerEmail,
        String jobTitle,
        String companyName,
        String roundName,
        boolean noShow,
        OffsetDateTime startAt,
        OffsetDateTime endAt) {}
