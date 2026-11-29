package com.rikkei.jobs.assessment.dto.response;

import java.math.BigDecimal;

public record EvaluationScoreResponse(
        Long id,
        Long criterionId,
        Integer skillId,
        String skillCode,
        String skillName,
        String criterionDescription,
        BigDecimal weight,
        Integer score,
        String comment) {}
