package com.rikkei.jobs.internship.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

@Schema(description = "Yêu cầu ghép ứng viên đã HIRED vào đợt thực tập IOC")
public record CreateInternshipPlacementRequest(
        @Schema(description = "ID JD thực tập đã duyệt", example = "13")
                @NotNull(message = "ID JD thực tập không được để trống")
                @Positive(message = "ID JD thực tập phải lớn hơn 0")
                Long jobId,
        @Schema(description = "ID ứng viên đã đạt trạng thái HIRED", example = "3")
                @NotNull(message = "ID ứng viên không được để trống")
                @Positive(message = "ID ứng viên phải lớn hơn 0")
                Long userId,
        @Schema(description = "Mã đợt thực tập IOC trên hệ thống PM", example = "IOC-JB-2026-12")
                @NotBlank(message = "Mã đợt thực tập không được để trống")
                @Size(max = 255, message = "Mã đợt thực tập không được vượt quá 255 ký tự")
                String batchId) {}
