package com.rikkei.jobs.ai.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

/** Request body for starting an AI interview practice session on one open JD. */
public record CreateInterviewPracticeRequest(
        @Schema(description = "ID JD đang mở để luyện phỏng vấn", example = "1")
                @NotNull(message = "Cần chọn JD để luyện phỏng vấn")
                @Positive(message = "JD không hợp lệ")
                Long jobId) {}
