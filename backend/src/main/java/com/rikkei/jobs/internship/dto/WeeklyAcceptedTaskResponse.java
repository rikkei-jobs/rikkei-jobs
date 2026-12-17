package com.rikkei.jobs.internship.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Số lượng task đã nghiệm thu theo từng tuần (thứ Hai theo giờ Việt Nam)")
public record WeeklyAcceptedTaskResponse(
        @Schema(description = "Ngày thứ Hai đầu tuần (yyyy-MM-dd)", example = "2026-09-21")
                String weekStart,
        @Schema(description = "Nhãn hiển thị tuần (dd/MM)", example = "21/09") String weekLabel,
        @Schema(description = "Số task được nghiệm thu trong tuần", example = "1")
                int acceptedCount) {}
