package com.rikkei.jobs.internship.dto;

import com.rikkei.jobs.internship.model.InternshipPlacementStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

@Schema(description = "Thông tin lượt ghép thực tập sinh vào đợt IOC")
public record InternshipPlacementResponse(
        @Schema(description = "ID lượt ghép", example = "1") Long id,
        @Schema(description = "ID JD thực tập", example = "14") Long jobId,
        @Schema(description = "ID ứng viên", example = "3") Long userId,
        @Schema(description = "ID đơn ứng tuyển HIRED", example = "9") Long applicationId,
        @Schema(description = "Mã đợt IOC", example = "IOC-JB-2026-09") String batchId,
        @Schema(description = "Trạng thái lượt ghép", example = "PLACED")
                InternshipPlacementStatus status,
        @Schema(description = "ID nhân sự STAFF thực hiện ghép", example = "7") Long placedBy,
        @Schema(description = "Thời điểm ghép") OffsetDateTime placedAt) {}
