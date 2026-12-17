package com.rikkei.jobs.ai.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;

/** One interview practice question with the candidate answer and AI evaluation when available. */
public record InterviewPracticeQuestionResponse(
        @Schema(description = "ID câu hỏi", example = "1") Long id,
        @Schema(description = "ID bài luyện phỏng vấn", example = "1") Long practiceId,
        @Schema(description = "Thứ tự câu hỏi (1-5)", example = "1") Integer qOrder,
        @Schema(description = "Nội dung câu hỏi") String question,
        @Schema(description = "Loại câu hỏi", example = "TECH") String type,
        @Schema(description = "Câu trả lời của ứng viên", nullable = true) String answer,
        @Schema(description = "Điểm AI chấm 0-10", example = "7.5", nullable = true)
                BigDecimal score,
        @Schema(description = "Nhận xét kèm điểm 3 tiêu chí đúng/đủ/rõ ràng", nullable = true)
                String feedback,
        @Schema(description = "Gợi ý câu trả lời tốt hơn", nullable = true) String suggestion) {}
