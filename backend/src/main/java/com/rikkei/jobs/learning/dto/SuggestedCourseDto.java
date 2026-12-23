package com.rikkei.jobs.learning.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;

/** One LMS course suggested for a missing skill, including its mapping level band. */
@Schema(description = "Khoá học LMS gợi ý cho một kỹ năng còn thiếu")
public record SuggestedCourseDto(
        @Schema(description = "Mã khoá học trên LMS", example = "LMS-C-DOCKER-01")
                String lmsCourseId,
        @Schema(description = "Tên khoá học", example = "Docker căn bản") String courseName,
        @Schema(description = "Gợi ý nội dung cần học", example = "Học Dockerfile và compose")
                String lessonHint,
        @Schema(description = "Bậc năng lực thấp nhất phù hợp", example = "BASIC") String levelFrom,
        @Schema(description = "Bậc năng lực cao nhất phù hợp", example = "INTERMEDIATE")
                String levelTo,
        @Schema(
                        description = "Trạng thái ghi danh hiện tại (null khi chưa ghi danh)",
                        example = "IN_PROGRESS",
                        allowableValues = {"ENROLLED", "IN_PROGRESS", "COMPLETED"},
                        nullable = true)
                String enrollmentStatus,
        @Schema(description = "Tiến độ học (%) đã ghi nhận", example = "40") Integer progress,
        @Schema(description = "Điểm khoá học (0-100) khi đã hoàn thành", example = "92")
                BigDecimal score) {}
