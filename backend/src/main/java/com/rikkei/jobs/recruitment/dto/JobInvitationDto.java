package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

/** HR response DTO for {@code POST /api/v1/jobs/{id}/invite/{userId}} (zero candidate PII). */
@Schema(description = "Thông tin lời mời ứng tuyển vừa gửi (không chứa email/phone)")
public record JobInvitationDto(
        @Schema(description = "ID lời mời", example = "1") Long id,
        @Schema(description = "ID tin tuyển dụng", example = "1") Long jobId,
        @Schema(description = "ID ứng viên", example = "2") Long userId,
        @Schema(description = "Trạng thái lời mời (SENT|APPLIED|DECLINED)", example = "SENT")
                String status,
        @Schema(description = "Lời nhắn của HR") String message,
        @Schema(description = "Thời điểm gửi lời mời") OffsetDateTime createdAt) {}
