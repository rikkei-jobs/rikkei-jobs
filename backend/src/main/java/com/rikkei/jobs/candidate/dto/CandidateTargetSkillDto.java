package com.rikkei.jobs.candidate.dto;

import java.math.BigDecimal;

/** One target skill requirement compared against the candidate's current verified score. */
public record CandidateTargetSkillDto(
        Integer skillId,
        String skillCode,
        String skillName,
        BigDecimal required,
        BigDecimal current,
        BigDecimal gap,
        boolean mandatory) {}
