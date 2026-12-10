package com.rikkei.jobs.assessment.dto.response;

import java.time.OffsetDateTime;

public record SelfAssessmentSubmissionResponse(Long id, OffsetDateTime submittedAt) {}
