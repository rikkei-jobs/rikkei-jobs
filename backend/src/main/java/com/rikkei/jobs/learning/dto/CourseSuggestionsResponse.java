package com.rikkei.jobs.learning.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

/** Suggestion payload grouped by missing skill, in DT-01 priority order. */
@Schema(description = "Khoá học bổ sung gợi ý cho các kỹ năng còn thiếu so với mục tiêu")
public record CourseSuggestionsResponse(
        @Schema(description = "Gợi ý khoá học theo từng kỹ năng còn thiếu")
                List<SkillCourseSuggestionDto> skills) {}
