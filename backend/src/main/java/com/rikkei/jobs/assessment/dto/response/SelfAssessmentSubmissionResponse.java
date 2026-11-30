package com.rikkei.jobs.assessment.dto.response;

import java.time.LocalDateTime;

public record SelfAssessmentSubmissionResponse(Long id, LocalDateTime submittedAt) {}
