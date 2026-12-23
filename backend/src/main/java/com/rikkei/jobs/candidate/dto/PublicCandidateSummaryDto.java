package com.rikkei.jobs.candidate.dto;

/**
 * Public-profile candidate summary for HR sourcing (HS-05). Deliberately omits {@code email},
 * {@code phone}, {@code dob}, and {@code address} to enforce zero-PII sourcing boundaries (DN-03).
 */
public record PublicCandidateSummaryDto(
        Long userId,
        String fullName,
        String classCode,
        String courseName,
        String headline,
        String avatarUrl) {}
