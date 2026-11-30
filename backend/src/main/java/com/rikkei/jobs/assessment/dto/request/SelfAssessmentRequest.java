package com.rikkei.jobs.assessment.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record SelfAssessmentRequest(
        @NotNull(message = "Template ID is required") Long templateId,
        @NotEmpty(message = "Scores must not be empty") List<@NotNull @Valid ScoreRequest> scores) {

    public record ScoreRequest(
            @NotNull(message = "Skill ID is required") Long skillId,
            @NotNull(message = "Score is required")
                    @Min(value = 0, message = "Score must be at least 0")
                    @Max(value = 100, message = "Score must not exceed 100")
                    Integer score,
            String note) {}
}
