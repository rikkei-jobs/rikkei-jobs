package com.rikkei.jobs.learning.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

/** Current tracking state of one LMS enrollment of the candidate. */
@Schema(description = "Trạng thái theo dõi một khoá học đã ghi danh")
public record EnrollmentDto(
        @Schema(description = "ID bản ghi ghi danh", example = "1") Long id,
        @Schema(description = "Mã khoá học trên LMS", example = "LMS-C-DOCKER-01")
                String lmsCourseId,
        @Schema(description = "ID kỹ năng liên kết", example = "9") Integer skillId,
        @Schema(
                        description = "Trạng thái khoá học",
                        example = "IN_PROGRESS",
                        allowableValues = {"ENROLLED", "IN_PROGRESS", "COMPLETED"})
                String status,
        @Schema(description = "Tiến độ học (%)", example = "40") Integer progress,
        @Schema(description = "Điểm khoá học (0-100) sau khi hoàn thành", example = "92")
                BigDecimal score,
        @Schema(description = "Thời điểm ghi danh") OffsetDateTime enrolledAt,
        @Schema(description = "Thời điểm hoàn thành") OffsetDateTime completedAt) {}
