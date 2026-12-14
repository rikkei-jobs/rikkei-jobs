package com.rikkei.jobs.candidate.dto;

import java.time.OffsetDateTime;

/**
 * One row of the staff review queue (HS-06). Contacts (email, phone, address) are never included:
 * the queue shows name, class/course and submission facts only.
 */
public record PendingProfileReviewResponse(
        Long userId,
        String fullName,
        String classCode,
        String courseName,
        OffsetDateTime submittedAt,
        long rejectedTimes) {}
