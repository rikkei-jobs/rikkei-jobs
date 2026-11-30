package com.rikkei.jobs.assessment.dto.response;

import com.rikkei.jobs.assessment.model.EvaluationContext;
import com.rikkei.jobs.assessment.model.EvaluationStatus;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record EvaluationResponse(
        Long id,
        Long templateId,
        String templateName,
        String templatePosition,
        Boolean templateActive,
        List<EvaluationTemplateCriterionSummary> templateCriteria,
        Long userId,
        Long mentorId,
        EvaluationContext context,
        String batchId,
        Long interviewRoundId,
        EvaluationStatus status,
        String overallComment,
        OffsetDateTime submittedAt,
        List<EvaluationScoreResponse> scores) {

    public record EvaluationTemplateCriterionSummary(
            Long criterionId,
            Integer skillId,
            String skillCode,
            String skillName,
            String description,
            BigDecimal weight) {}
}
