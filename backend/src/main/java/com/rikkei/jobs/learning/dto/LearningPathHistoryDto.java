package com.rikkei.jobs.learning.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

/** One archived learning path entry in the candidate's roadmap history (DT-03). */
@Schema(description = "Lịch sử lộ trình học bổ sung đã lưu trữ")
public record LearningPathHistoryDto(
        @Schema(description = "ID lộ trình đã lưu trữ", example = "1") Long id,
        @Schema(
                        description = "Loại mục tiêu",
                        example = "POSITION",
                        allowableValues = {"POSITION", "JOB"})
                String targetType,
        @Schema(description = "ID mục tiêu", example = "2") Long targetId,
        @Schema(
                        description = "Mã vị trí mục tiêu (null với JD)",
                        example = "FRONTEND_REACTJS_FRESHER")
                String targetCode,
        @Schema(description = "Tên vị trí hoặc tiêu đề JD", example = "Frontend ReactJS Fresher")
                String targetName,
        @Schema(description = "Trạng thái lộ trình", example = "ARCHIVED") String status,
        @Schema(description = "Mức sẵn sàng tại lúc tạo lộ trình (0-100)", example = "20")
                int readinessAtStart,
        @Schema(description = "Phần trăm bước đã hoàn thành (0-100)", example = "0")
                int completionPercent,
        @Schema(description = "Tổng số bước của lộ trình", example = "1") int stepCount,
        @Schema(description = "Số bước đã hoàn thành", example = "0") int completedSteps,
        @Schema(description = "Thời điểm tạo lộ trình") OffsetDateTime createdAt,
        @Schema(description = "Thời điểm lưu trữ lộ trình") OffsetDateTime archivedAt) {}
