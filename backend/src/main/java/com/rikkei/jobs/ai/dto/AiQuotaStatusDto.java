package com.rikkei.jobs.ai.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

@Schema(description = "Trạng thái hạn mức sử dụng AI trong ngày theo cấu hình AI-05 (AI-04)")
public record AiQuotaStatusDto(
        @Schema(description = "Số lượt đã dùng hôm nay (UTC)", example = "5") int usedToday,
        @Schema(description = "Hạn mức mỗi ngày theo cấu hình AI-05", example = "30")
                int dailyLimit,
        @Schema(description = "Số lượt còn lại hôm nay", example = "25") int remainingToday,
        @Schema(description = "Thời điểm làm mới hạn mức (00:00 UTC ngày kế tiếp)")
                OffsetDateTime resetAt,
        @Schema(description = "Trạng thái bật/tắt trợ lý AI từ cấu hình AI-05", example = "true")
                boolean aiEnabled,
        @Schema(description = "Nhà cung cấp AI đang cấu hình", example = "MOCK") String provider) {}
