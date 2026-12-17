package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;

@Schema(description = "Số liệu tuyển dụng theo từng ngày trong khoảng lọc (UT-05)")
public record RecruitmentReportDayRowDto(
        @Schema(description = "Ngày báo cáo (YYYY-MM-DD)", example = "2026-12-17") LocalDate day,
        @Schema(description = "Lượt xem JD trong ngày", example = "4") long views,
        @Schema(description = "Số lượt ứng tuyển trong ngày", example = "2") long applied,
        @Schema(description = "Số lượt bước vào phỏng vấn trong ngày", example = "1")
                long interview,
        @Schema(description = "Số Offer gửi trong ngày", example = "1") long offer,
        @Schema(description = "Số nhận việc (HIRED) trong ngày", example = "0") long hired) {}
