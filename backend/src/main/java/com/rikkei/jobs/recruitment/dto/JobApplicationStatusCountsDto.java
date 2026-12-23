package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/** Per-status pipeline application counts for a single JD (DN-03). */
@Schema(description = "Số lượng đơn ứng tuyển theo từng trạng thái của một JD")
public record JobApplicationStatusCountsDto(
        @Schema(description = "Số đơn SUBMITTED (Mới nộp)", example = "2") long submitted,
        @Schema(description = "Số đơn SCREENING (Sàng lọc)", example = "1") long screening,
        @Schema(description = "Số đơn INTERVIEW (Phỏng vấn)", example = "1") long interview,
        @Schema(description = "Số đơn OFFER", example = "0") long offer,
        @Schema(description = "Số đơn HIRED (Trúng tuyển)", example = "1") long hired,
        @Schema(description = "Số đơn REJECTED (Từ chối)", example = "0") long rejected) {}
