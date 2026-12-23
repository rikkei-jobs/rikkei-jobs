package com.rikkei.jobs.candidate.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

/** One source weight of the composite score (NT-12 admin view of DG-03 score_weights). */
@Schema(description = "Trọng số của một nguồn điểm (NT-12)")
public record ScoreWeightDto(
        @Schema(
                        description = "Nguồn điểm",
                        example = "LMS",
                        allowableValues = {"LMS", "EXAM", "INTERNSHIP", "MENTOR"})
                @NotBlank
                String source,
        @Schema(description = "Trọng số phần trăm (tổng 4 nguồn phải bằng 100)", example = "30")
                @Min(0)
                @Max(100)
                int weight) {}
