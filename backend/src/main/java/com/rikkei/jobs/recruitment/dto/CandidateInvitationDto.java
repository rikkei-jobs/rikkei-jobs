package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

/** Candidate-facing job invitation item returned by {@code GET /api/v1/me/invitations}. */
@Schema(description = "Lời mời ứng tuyển gửi tới ứng viên kèm khả năng nộp hồ sơ hiện tại")
public record CandidateInvitationDto(
        @Schema(description = "ID lời mời", example = "1") Long id,
        @Schema(description = "ID tin tuyển dụng", example = "1") Long jobId,
        @Schema(description = "Tiêu đề tin tuyển dụng", example = "Kỹ sư Lập trình Java Backend")
                String jobTitle,
        @Schema(description = "Tên doanh nghiệp", example = "Rikkeisoft") String companyName,
        @Schema(description = "Trạng thái hiện tại của JD", example = "APPROVED") String jobStatus,
        @Schema(description = "Hạn nộp hồ sơ của JD", nullable = true) OffsetDateTime jobDeadline,
        @Schema(
                        description =
                                "JD có còn đủ điều kiện ứng tuyển (APPROVED, còn hạn, công ty không bị khóa)",
                        example = "true")
                boolean jobEligibleToApply,
        @Schema(description = "Lời nhắn mời ứng tuyển từ HR") String message,
        @Schema(description = "Trạng thái lời mời (SENT|APPLIED|DECLINED)", example = "SENT")
                String status,
        @Schema(description = "Thời điểm nhận lời mời") OffsetDateTime createdAt,
        @Schema(description = "Thời điểm cập nhật gần nhất") OffsetDateTime updatedAt) {}
