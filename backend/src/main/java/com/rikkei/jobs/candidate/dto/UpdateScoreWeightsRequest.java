package com.rikkei.jobs.candidate.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;

/** NT-12: full replacement of the four source weights. The total must equal 100. */
@Schema(description = "Bộ trọng số đầy đủ do ADMIN lưu (NT-12)")
public record UpdateScoreWeightsRequest(
        @Schema(description = "Đủ 4 nguồn LMS/EXAM/INTERNSHIP/MENTOR, tổng bằng 100")
                @NotEmpty
                @Valid
                List<ScoreWeightDto> weights) {}
