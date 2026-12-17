package com.rikkei.jobs.internship.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

@Schema(description = "Thông tin lượt ghép thực tập sinh đang hoạt động thuộc một JD thực tập")
public record ActivePlacementSummaryDto(
        @Schema(description = "ID lượt ghép thực tập", example = "1") Long placementId,
        @Schema(description = "ID ứng viên", example = "3") Long userId,
        @Schema(description = "Họ và tên ứng viên", example = "Lê Minh Châu") String fullName,
        @Schema(description = "Email ứng viên", example = "candidate3@rikkeijobs.test")
                String email,
        @Schema(description = "ID đơn ứng tuyển HIRED", example = "9") Long applicationId,
        @Schema(description = "Mã đợt IOC", example = "IOC-JB-2026-09") String batchId,
        @Schema(description = "Thời điểm ghép vào đợt") OffsetDateTime placedAt) {}
