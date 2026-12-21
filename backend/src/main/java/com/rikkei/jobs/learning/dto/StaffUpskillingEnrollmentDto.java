package com.rikkei.jobs.learning.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;

/**
 * One supplementary course enrollment as shown to STAFF on the cohort monitoring screen (DT-04).
 */
@Schema(description = "Một khoá học bổ sung ứng viên đã ghi danh (DT-04)")
public record StaffUpskillingEnrollmentDto(
        @Schema(description = "Mã khoá học trên LMS", example = "LMS-C-SQL-01") String lmsCourseId,
        @Schema(
                        description = "Tên khoá học theo ánh xạ kỹ năng → khoá học",
                        example = "SQL thực hành")
                String courseName,
        @Schema(description = "ID kỹ năng liên kết", example = "5") Integer skillId,
        @Schema(
                        description = "Trạng thái học",
                        example = "IN_PROGRESS",
                        allowableValues = {"ENROLLED", "IN_PROGRESS", "COMPLETED"})
                String status,
        @Schema(description = "Tiến độ học (%)", example = "45") Integer progress,
        @Schema(description = "Điểm khoá học (0-100)", example = "92.00") BigDecimal score) {}
