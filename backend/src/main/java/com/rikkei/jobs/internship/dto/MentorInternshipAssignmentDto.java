package com.rikkei.jobs.internship.dto;

import java.time.LocalDate;

/** Immutable public DTO representing an internship assignment for a mentor (Rule 14). */
public record MentorInternshipAssignmentDto(
        Long internshipId, Long userId, String batchId, String batchName, LocalDate endDate) {}
