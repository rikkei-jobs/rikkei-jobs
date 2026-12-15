package com.rikkei.jobs.learning.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;

/** One skill axis on the DT-03 2-layer radar chart (current vs required). */
@Schema(description = "Dữ liệu kỹ năng trên biểu đồ radar hiện tại so với yêu cầu")
public record LearningPathRadarSkillDto(
        @Schema(description = "ID kỹ năng", example = "9") Integer skillId,
        @Schema(description = "Mã kỹ năng", example = "DOCKER") String skillCode,
        @Schema(description = "Tên kỹ năng", example = "Đóng gói ứng dụng Docker") String skillName,
        @Schema(description = "Điểm yêu cầu", example = "60.00") BigDecimal required,
        @Schema(description = "Điểm đã xác thực hiện tại", example = "0.00") BigDecimal current,
        @Schema(description = "Khoảng thiếu = max(0, required - current)", example = "60.00")
                BigDecimal gap,
        @Schema(description = "Kỹ năng bắt buộc", example = "true") boolean mandatory) {}
