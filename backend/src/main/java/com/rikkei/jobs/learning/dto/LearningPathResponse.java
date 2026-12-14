package com.rikkei.jobs.learning.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;
import java.util.List;

/** A supplementary learning path with its steps, radar comparison, and archived history. */
@Schema(description = "Lộ trình học bổ sung tới vị trí mục tiêu")
public record LearningPathResponse(
        @Schema(description = "ID lộ trình", example = "1") Long id,
        @Schema(
                        description = "Loại mục tiêu",
                        example = "POSITION",
                        allowableValues = {"POSITION", "JOB"})
                String targetType,
        @Schema(description = "ID mục tiêu", example = "1") Long targetId,
        @Schema(description = "Mã vị trí mục tiêu (null với JD)", example = "JAVA_BACKEND_FRESHER")
                String targetCode,
        @Schema(description = "Tên vị trí hoặc tiêu đề JD", example = "Java Backend Fresher")
                String targetName,
        @Schema(description = "Trạng thái lộ trình", example = "ACTIVE") String status,
        @Schema(description = "Mức sẵn sàng tại lúc tạo lộ trình (0-100)", example = "71")
                int readinessAtStart,
        @Schema(description = "Mức sẵn sàng hiện tại so với cùng mục tiêu (0-100)", example = "86")
                int currentReadiness,
        @Schema(description = "Phần trăm bước đã hoàn thành (0-100)", example = "50")
                int completionPercent,
        @Schema(description = "Các bước theo thứ tự học") List<LearningPathStepDto> steps,
        @Schema(description = "So sánh kỹ năng hiện tại và yêu cầu cho biểu đồ radar")
                List<LearningPathRadarSkillDto> radarSkills,
        @Schema(description = "Lịch sử các lộ trình đã lưu trữ (ARCHIVED)")
                List<LearningPathHistoryDto> history,
        @Schema(description = "Thời điểm tạo lộ trình") OffsetDateTime createdAt) {}
