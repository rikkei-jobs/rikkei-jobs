package com.rikkei.jobs.learning.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.util.List;

/** Courses suggested for one missing skill of the DT-01 gap analysis. */
@Schema(description = "Nhóm khoá học gợi ý theo một kỹ năng còn thiếu")
public record SkillCourseSuggestionDto(
        @Schema(description = "ID kỹ năng", example = "9") Integer skillId,
        @Schema(description = "Mã kỹ năng", example = "DOCKER") String skillCode,
        @Schema(description = "Tên kỹ năng", example = "Đóng gói ứng dụng Docker") String skillName,
        @Schema(description = "Điểm yêu cầu", example = "60") BigDecimal required,
        @Schema(description = "Điểm đã xác thực hiện tại", example = "0") BigDecimal current,
        @Schema(description = "Khoảng thiếu", example = "60") BigDecimal gap,
        @Schema(
                        description = "Mức ưu tiên",
                        example = "HIGH",
                        allowableValues = {"HIGH", "MEDIUM", "LOW"})
                String priority,
        @Schema(
                        description = "Bậc năng lực hiện tại",
                        example = "BASIC",
                        allowableValues = {"BASIC", "INTERMEDIATE", "ADVANCED", "EXPERT"})
                String currentLevel,
        @Schema(description = "Danh sách khoá học gợi ý") List<SuggestedCourseDto> courses) {}
