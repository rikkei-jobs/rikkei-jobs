package com.rikkei.jobs.internship.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record CreateInternshipPlacementRequest(
        @NotNull @Positive Long jobId, @NotNull @Positive Long userId, @NotBlank String batchId) {}
