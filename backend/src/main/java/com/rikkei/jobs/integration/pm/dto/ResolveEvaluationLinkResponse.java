package com.rikkei.jobs.integration.pm.dto;

import com.rikkei.jobs.assessment.model.EvaluationStatus;

public record ResolveEvaluationLinkResponse(
        String accessToken,
        EvaluationLinkUserResponse user,
        Long evaluationId,
        String batchId,
        EvaluationStatus status,
        boolean readOnly) {}
