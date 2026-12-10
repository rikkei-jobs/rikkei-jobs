package com.rikkei.jobs.candidate.dto;

import java.time.OffsetDateTime;

/**
 * One row of the staff review queue (HS-06). Contacts are never included: the queue shows name,
 * class/course and submission facts only.
 */
public record PendingProfileReviewResponse(
        Long userId,
        String fullName,
        String classCode,
        String courseName,
        OffsetDateTime submittedAt,
        long rejectedTimes) {

    /** HS-05 compatibility constructor (queue before class/course enrichment). */
    public PendingProfileReviewResponse(
            Long userId, String fullName, String email, OffsetDateTime submittedAt) {
        this(userId, fullName, null, null, submittedAt, 0L);
    }
}
