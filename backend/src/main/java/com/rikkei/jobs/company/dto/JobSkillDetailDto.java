package com.rikkei.jobs.company.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/** Detailed skill requirement entry on a job description for HR management and detail views. */
@Schema(description = "Chi tiết một kỹ năng yêu cầu của JD")
public record JobSkillDetailDto(
        @Schema(description = "ID bản ghi job_skills", example = "10", nullable = true) Long id,
        @Schema(description = "ID kỹ năng trong danh mục chuẩn", example = "1", nullable = true)
                Integer skillId,
        @Schema(description = "Mã kỹ năng", example = "JAVA") String skillCode,
        @Schema(description = "Tên kỹ năng", example = "Lập trình Java") String skillName,
        @Schema(description = "Bắt buộc hay không", example = "true") boolean required,
        @Schema(description = "Bắt buộc hay không (tương thích ngược)", example = "true")
                boolean mandatory,
        @Schema(description = "Điểm tối thiểu yêu cầu (0-100)", example = "75") Integer minScore,
        @Schema(description = "Mức độ yêu cầu (tương thích ngược)", example = "75")
                Integer requiredLevel) {}
