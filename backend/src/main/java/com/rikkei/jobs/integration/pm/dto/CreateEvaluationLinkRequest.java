package com.rikkei.jobs.integration.pm.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateEvaluationLinkRequest(
        @NotBlank @Email @Size(max = 100) String mentorEmail,
        @NotBlank @Size(max = 50) String lmsUserId,
        @NotBlank @Size(max = 255) String batchId) {}
