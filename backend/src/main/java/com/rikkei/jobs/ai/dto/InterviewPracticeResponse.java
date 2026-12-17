package com.rikkei.jobs.ai.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/** Full AI interview practice session including ordered questions and evaluation results. */
public record InterviewPracticeResponse(
        @Schema(description = "ID bài luyện phỏng vấn", example = "1") Long id,
        @Schema(description = "ID JD đã chọn", example = "1") Long jobId,
        @Schema(description = "Tiêu đề JD") String jobTitle,
        @Schema(description = "Tên doanh nghiệp") String companyName,
        @Schema(description = "Trạng thái bài luyện", example = "IN_PROGRESS") String status,
        @Schema(description = "Điểm trung bình 0-10 khi hoàn thành", nullable = true)
                BigDecimal overallScore,
        @Schema(description = "Tóm tắt điểm mạnh/yếu khi hoàn thành", nullable = true)
                String summary,
        @Schema(description = "Thời điểm tạo") OffsetDateTime createdAt,
        @Schema(description = "Danh sách 5 câu hỏi theo thứ tự")
                List<InterviewPracticeQuestionResponse> questions) {

    public InterviewPracticeResponse {
        questions = questions == null ? List.of() : List.copyOf(questions);
    }
}
