package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;
import java.util.List;

/** Candidate-to-JD verified skill match result with breakdown (DN-06). */
@Schema(description = "Kết quả phân tích điểm khớp kỹ năng giữa ứng viên và JD (70/30)")
public record JobMatchResponse(
        @Schema(description = "ID tin tuyển dụng", example = "1") Long jobId,
        @Schema(description = "ID ứng viên", example = "1") Long userId,
        @Schema(description = "Điểm khớp tổng thể (0-100)", example = "85") int score,
        @Schema(
                        description =
                                "Cờ cảnh báo khi có ít nhất 1 kỹ năng bắt buộc dưới 50% minScore",
                        example = "false")
                boolean belowMinimum,
        @Schema(description = "Danh sách kỹ năng đạt yêu cầu (candidateScore >= minScore)")
                List<JobMatchSkillItemDto> met,
        @Schema(description = "Danh sách kỹ năng còn thiếu (candidateScore < minScore)")
                List<JobMatchSkillItemDto> missing,
        @Schema(
                        description = "Thời điểm tính toán điểm khớp (UTC)",
                        example = "2026-12-17T10:00:00Z")
                OffsetDateTime computedAt) {

    public JobMatchResponse {
        met = met == null ? List.of() : List.copyOf(met);
        missing = missing == null ? List.of() : List.copyOf(missing);
    }
}
