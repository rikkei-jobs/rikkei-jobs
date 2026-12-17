package com.rikkei.jobs.company.dto;

import java.time.OffsetDateTime;

/**
 * Immutable job summary contract exposed by the company module for internship demand and placement
 * workflows (Rule 14).
 */
public record InternshipJobSummaryDto(
        Long id,
        String title,
        Long companyId,
        String companyName,
        String type,
        String status,
        String preferredBatch,
        Integer durationWeeks,
        OffsetDateTime deadline,
        OffsetDateTime createdAt) {}
