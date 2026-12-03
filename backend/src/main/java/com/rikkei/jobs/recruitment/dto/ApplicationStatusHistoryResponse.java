package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

@Schema(description = "Lịch sử thay đổi trạng thái đơn ứng tuyển")
public record ApplicationStatusHistoryResponse(
        @Schema(description = "ID bản ghi lịch sử", example = "1") Long id,
        @Schema(description = "Trạng thái trước khi chuyển") ApplicationStatus fromStatus,
        @Schema(description = "Trạng thái sau khi chuyển", example = "OFFER")
                ApplicationStatus toStatus,
        @Schema(description = "ID người thực hiện (0 = hệ thống)", example = "4") Long actorId,
        @Schema(description = "Ghi chú / lý do chuyển trạng thái") String note,
        @Schema(description = "Thời điểm ghi nhận") OffsetDateTime createdAt) {}
