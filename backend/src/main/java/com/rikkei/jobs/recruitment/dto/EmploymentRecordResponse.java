package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.time.OffsetDateTime;

@Schema(description = "Bản ghi kinh nghiệm làm việc khi ứng viên nhận Offer (UT-07)")
public record EmploymentRecordResponse(
        @Schema(description = "ID bản ghi nhận việc", example = "1") Long id,
        @Schema(description = "ID ứng viên", example = "3") Long userId,
        @Schema(description = "ID công ty", example = "2") Long companyId,
        @Schema(description = "Tên công ty", example = "FPT Software") String companyName,
        @Schema(description = "ID công việc", example = "2") Long jobId,
        @Schema(description = "ID đơn ứng tuyển", example = "7") Long applicationId,
        @Schema(description = "Vị trí công việc", example = "Fresher Java Developer")
                String position,
        @Schema(description = "Ngày bắt đầu làm việc", example = "2026-12-15") LocalDate startDate,
        @Schema(description = "Thời điểm HR xác nhận đã đi làm") OffsetDateTime confirmedAt,
        @Schema(description = "Thời điểm tạo bản ghi") OffsetDateTime createdAt) {}
