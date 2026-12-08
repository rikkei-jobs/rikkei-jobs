package com.rikkei.jobs.candidate.dto;

import java.time.OffsetDateTime;

/** One visibility transition returned to the candidate and to staff. */
public record ProfileReviewResponse(
        Long id, String action, String reason, Long actorId, OffsetDateTime createdAt) {}
