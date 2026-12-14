package com.rikkei.jobs.candidate.dto;

/** Lightweight display summary of a target position or job description (DT-03 history). */
public record TargetSummaryDto(
        String targetType, Long targetId, String targetCode, String targetName) {}
