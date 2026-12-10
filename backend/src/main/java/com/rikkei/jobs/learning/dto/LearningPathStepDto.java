package com.rikkei.jobs.learning.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

/** One ordered step of a supplementary learning path (DT-03). */
@Schema(description = "Một bước của lộ trình học bổ sung")
public record LearningPathStepDto(
        @Schema(description = "Thứ tự bước trong lộ trình", example = "1") int stepOrder,
        @Schema(description = "ID kỹ năng", example = "9") Integer skillId,
        @Schema(description = "Mã kỹ năng", example = "DOCKER") String skillCode,
        @Schema(description = "Tên kỹ năng", example = "Đóng gói ứng dụng Docker") String skillName,
        @Schema(description = "Khoảng thiếu của kỹ năng khi tạo lộ trình", example = "60.00")
                java.math.BigDecimal gapAtStart,
        @Schema(description = "Mức ưu tiên của kỹ năng", example = "HIGH") String priority,
        @Schema(description = "Mã khoá học LMS", example = "LMS-C-DOCKER-01") String lmsCourseId,
        @Schema(description = "Tên khoá học LMS", example = "Docker căn bản") String courseName,
        @Schema(
                        description = "Trạng thái bước suy ra từ ghi danh DT-02",
                        example = "DOING",
                        allowableValues = {"PENDING", "DOING", "DONE"})
                String status,
        @Schema(description = "Tiến độ ghi danh hiện tại (0-100)", example = "40") int progress,
        @Schema(description = "Thời điểm hoàn thành bước (DONE), null nếu chưa")
                OffsetDateTime doneAt) {}
