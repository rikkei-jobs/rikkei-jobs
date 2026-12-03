package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;

@Schema(description = "Khung giờ đề xuất cho buổi phỏng vấn")
public record InterviewSlotInput(
        @Schema(description = "Thời gian bắt đầu (ISO-8601)", example = "2026-12-10T09:00:00Z")
                @NotNull(message = "Thời gian bắt đầu khung giờ không được để trống")
                OffsetDateTime startAt,
        @Schema(description = "Thời gian kết thúc (ISO-8601)", example = "2026-12-10T10:00:00Z")
                @NotNull(message = "Thời gian kết thúc khung giờ không được để trống")
                OffsetDateTime endAt) {}
