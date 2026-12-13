package com.rikkei.jobs.candidate.dto;

import java.math.BigDecimal;

/** Immutable public DTO carrying candidate verified and self-assessed scores for a skill. */
public record CandidateSelfVerifiedScoreDto(
        Integer skillId,
        String skillCode,
        String skillName,
        BigDecimal verifiedScore,
        BigDecimal selfScore) {}
