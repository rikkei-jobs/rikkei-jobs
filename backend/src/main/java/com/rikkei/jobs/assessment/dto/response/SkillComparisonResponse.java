package com.rikkei.jobs.assessment.dto.response;

import java.math.BigDecimal;

public record SkillComparisonResponse(
        Integer skillId,
        String skillCode,
        String skill,
        BigDecimal measured,
        BigDecimal self,
        BigDecimal gap,
        String flag) {}
