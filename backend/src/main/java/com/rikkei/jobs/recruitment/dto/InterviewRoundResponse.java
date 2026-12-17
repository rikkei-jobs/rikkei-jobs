package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.InterviewResult;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * DTO representing an interview round response with proposed slots and schedules (UT-02 & UT-06).
 */
@Schema(
        description =
                "Thông tin chi tiết một vòng phỏng vấn kèm khung giờ và lịch họp (UT-02 & UT-06)")
public record InterviewRoundResponse(
        @Schema(description = "ID vòng phỏng vấn", example = "1") Long id,
        @Schema(description = "ID đơn ứng tuyển", example = "10") Long applicationId,
        @Schema(description = "Số thứ tự vòng phỏng vấn", example = "1") Integer roundNo,
        @Schema(description = "Tên vòng phỏng vấn", example = "Phỏng vấn kỹ thuật") String name,
        @Schema(description = "Email người phỏng vấn", example = "techlead@company.com")
                String interviewerEmail,
        @Schema(description = "Thời gian lên lịch") OffsetDateTime scheduledAt,
        @Schema(description = "Kết quả đánh giá", example = "PASS") InterviewResult result,
        @Schema(description = "Điểm đánh giá (0 - 100)", example = "85.0") BigDecimal score,
        @Schema(description = "Ghi chú / nhận xét") String note,
        @Schema(description = "Phiên bản optimistic locking", example = "0") Long version,
        @Schema(description = "Thời điểm tạo") OffsetDateTime createdAt,
        @Schema(description = "Thời điểm cập nhật mới nhất") OffsetDateTime updatedAt,
        @Schema(description = "Danh sách khung giờ đề xuất (UT-06)")
                List<InterviewSlotResponse> slots,
        @Schema(description = "Lịch phỏng vấn đang có hiệu lực (UT-06)")
                InterviewScheduleResponse activeSchedule,
        @Schema(description = "Lịch sử lịch phỏng vấn của vòng (gồm CANCELLED/DONE)")
                List<InterviewScheduleResponse> schedules) {

    public InterviewRoundResponse {
        slots = slots == null ? List.of() : List.copyOf(slots);
        schedules = schedules == null ? List.of() : List.copyOf(schedules);
    }

    public InterviewRoundResponse(
            Long id,
            Long applicationId,
            Integer roundNo,
            String name,
            String interviewerEmail,
            OffsetDateTime scheduledAt,
            InterviewResult result,
            BigDecimal score,
            String note,
            Long version,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt) {
        this(
                id,
                applicationId,
                roundNo,
                name,
                interviewerEmail,
                scheduledAt,
                result,
                score,
                note,
                version,
                createdAt,
                updatedAt,
                List.of(),
                null,
                List.of());
    }
}
