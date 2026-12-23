package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.OffsetDateTime;

@Schema(description = "Yêu cầu gửi Offer tuyển dụng cho ứng viên (UT-07)")
public record CreateOfferRequest(
        @Schema(description = "Vị trí công việc đề nghị", example = "Backend Developer")
                @NotBlank(message = "Vị trí công việc không được để trống")
                @Size(max = 200, message = "Vị trí công việc tối đa 200 ký tự")
                String position,
        @Schema(description = "Mức lương và đãi ngộ", example = "22.000.000 VND / tháng")
                @NotBlank(message = "Mức lương không được để trống")
                @Size(max = 150, message = "Mức lương tối đa 150 ký tự")
                String salary,
        @Schema(description = "Ngày bắt đầu làm việc dự kiến", example = "2026-12-20")
                @NotNull(message = "Ngày bắt đầu làm việc không được để trống")
                LocalDate startDate,
        @Schema(
                        description = "Địa điểm làm việc",
                        example = "Tầng 8, Tòa nhà Sông Đà, Phạm Hùng, Hà Nội")
                @NotBlank(message = "Địa điểm làm việc không được để trống")
                @Size(max = 255, message = "Địa điểm làm việc tối đa 255 ký tự")
                String workLocation,
        @Schema(description = "Ghi chú thêm dành cho ứng viên (không bắt buộc)")
                @Size(max = 2000, message = "Ghi chú tối đa 2000 ký tự")
                String note,
        @Schema(description = "Hạn cuối ứng viên phản hồi Offer (ISO-8601)")
                @NotNull(message = "Hạn cuối phản hồi Offer không được để trống")
                OffsetDateTime responseDeadline) {}
