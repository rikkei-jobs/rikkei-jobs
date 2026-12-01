package com.rikkei.jobs.internship.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/** Immutable public DTO representing an accepted task in an internship batch (Rule 14). */
public record MentorInternshipTaskDto(
        Long id, String title, BigDecimal acceptedScore, OffsetDateTime acceptedAt) {}
