package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

@Schema(description = "Yêu cầu ứng viên chọn khung giờ phỏng vấn (UT-06)")
public record PickInterviewSlotRequest(
        @Schema(description = "ID khung giờ được chọn", example = "1")
                @NotNull(message = "ID khung giờ không được để trống")
                @Positive(message = "ID khung giờ phải là số dương")
                Long slotId) {}
