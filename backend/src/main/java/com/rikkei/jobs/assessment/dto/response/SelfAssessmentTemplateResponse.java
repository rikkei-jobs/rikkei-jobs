package com.rikkei.jobs.assessment.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record SelfAssessmentTemplateResponse(
        Long templateId,
        String templateName,
        String position,
        OffsetDateTime lastSubmittedAt,
        OffsetDateTime nextAvailableAt,
        boolean canSubmit,
        List<SkillCriteriaResponse> criteria) {

    public record SkillCriteriaResponse(
            Integer skillId,
            String skillCode,
            String skillName,
            String description,
            BigDecimal weight) {}
}
