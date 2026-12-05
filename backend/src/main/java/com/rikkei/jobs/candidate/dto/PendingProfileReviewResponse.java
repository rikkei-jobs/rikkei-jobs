package com.rikkei.jobs.candidate.dto;

import java.time.OffsetDateTime;

/** One row of the staff review queue. */
public record PendingProfileReviewResponse(
        Long userId, String fullName, String email, OffsetDateTime submittedAt) {}
