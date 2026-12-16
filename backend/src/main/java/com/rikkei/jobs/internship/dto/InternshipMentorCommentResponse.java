package com.rikkei.jobs.internship.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

@Schema(description = "Nhận xét của mentor từ phiếu đánh giá DG-01 đã nộp")
public record InternshipMentorCommentResponse(
        @Schema(description = "ID phiếu đánh giá", example = "1") Long evaluationId,
        @Schema(description = "ID mentor đánh giá", example = "6") Long mentorId,
        @Schema(description = "Họ và tên mentor", example = "Phạm Quốc Dũng") String mentorName,
        @Schema(description = "Mã đợt IOC gắn với phiếu đánh giá", example = "IOC-JB-2026-09")
                String batchId,
        @Schema(description = "Nhận xét tổng quan của mentor") String overallComment,
        @Schema(description = "Thời điểm nộp đánh giá") OffsetDateTime submittedAt) {}
