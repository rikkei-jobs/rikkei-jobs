package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/** Breakdown of one JD skill requirement against the candidate's verified score (DN-06). */
@Schema(description = "Chi tiết một kỹ năng trong kết quả tính điểm khớp JD")
public record JobMatchSkillItemDto(
        @Schema(description = "Tên kỹ năng", example = "Lập trình Java") String skill,
        @Schema(description = "Mã kỹ năng chuẩn", example = "JAVA") String skillCode,
        @Schema(description = "Kỹ năng bắt buộc (true) hay ưu tiên (false)", example = "true")
                boolean required,
        @Schema(description = "Điểm tối thiểu theo JD (0-100)", example = "75") int minScore,
        @Schema(description = "Điểm đã xác thực của ứng viên (0-100)", example = "80")
                int candidateScore,
        @Schema(description = "Số điểm còn thiếu so với minScore (0 nếu đã đạt)", example = "0")
                int gap) {}
