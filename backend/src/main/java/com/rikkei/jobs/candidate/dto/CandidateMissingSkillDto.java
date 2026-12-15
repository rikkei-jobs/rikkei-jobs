package com.rikkei.jobs.candidate.dto;

import com.rikkei.jobs.candidate.model.GapPriority;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;

/**
 * One missing skill of the candidate saved target, shared with the learning module (DT-02) so
 * course suggestions can be driven by the DT-01 gap analysis.
 */
@Schema(description = "Một kỹ năng còn thiếu so với mục tiêu của ứng viên")
public record CandidateMissingSkillDto(
        @Schema(description = "ID kỹ năng", example = "9") Integer skillId,
        @Schema(description = "Mã kỹ năng", example = "DOCKER") String skillCode,
        @Schema(description = "Tên kỹ năng", example = "Đóng gói ứng dụng Docker") String skillName,
        @Schema(description = "Điểm yêu cầu", example = "60") BigDecimal required,
        @Schema(description = "Điểm đã xác thực hiện tại", example = "0") BigDecimal current,
        @Schema(description = "Khoảng thiếu = required - current", example = "60") BigDecimal gap,
        @Schema(description = "Mức ưu tiên", example = "HIGH") GapPriority priority,
        @Schema(
                        description = "Bậc năng lực hiện tại theo điểm đã xác thực",
                        example = "BASIC",
                        allowableValues = {"BASIC", "INTERMEDIATE", "ADVANCED", "EXPERT"})
                String currentLevel,
        @Schema(description = "Kỹ năng có bắt buộc đối với mục tiêu hay không", example = "true")
                boolean mandatory) {}
