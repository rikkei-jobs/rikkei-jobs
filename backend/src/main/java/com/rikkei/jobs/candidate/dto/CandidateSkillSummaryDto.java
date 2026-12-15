package com.rikkei.jobs.candidate.dto;

import java.math.BigDecimal;

/** Immutable DTO summarizing one candidate skill for mentor evaluation workspace (K14, Rule 14). */
public record CandidateSkillSummaryDto(
        Integer skillId,
        String skillCode,
        String skillName,
        BigDecimal verifiedScore,
        BigDecimal selfScore,
        String level) {}
