package com.rikkei.jobs.ai.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

/** Lightweight history item for one AI interview practice session. */
public record InterviewPracticeSummaryResponse(
        @Schema(description = "ID bài luyện phỏng vấn", example = "1") Long id,
        @Schema(description = "ID JD đã chọn", example = "1") Long jobId,
        @Schema(description = "Tiêu đề JD") String jobTitle,
        @Schema(description = "Tên doanh nghiệp") String companyName,
        @Schema(description = "Trạng thái bài luyện", example = "DONE") String status,
        @Schema(description = "Điểm trung bình 0-10", example = "7.4", nullable = true)
                BigDecimal overallScore,
        @Schema(description = "Tóm tắt điểm mạnh/yếu", nullable = true) String summary,
        @Schema(description = "Số câu đã trả lời", example = "5") int answeredCount,
        @Schema(description = "Tổng số câu hỏi", example = "5") int totalQuestions,
        @Schema(description = "Thời điểm tạo") OffsetDateTime createdAt) {}
