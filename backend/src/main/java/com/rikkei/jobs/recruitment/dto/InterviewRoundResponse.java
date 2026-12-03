package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.InterviewResult;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

@Schema(
        description =
                "Thông tin chi tiết một vòng phỏng vấn kèm khung giờ và lịch họp (UT-02 & UT-06)")
public record InterviewRoundResponse(
        @Schema(description = "ID vòng phỏng vấn", example = "1") Long id,
        @Schema(description = "ID đơn ứng tuyển", example = "1") Long applicationId,
        @Schema(description = "Số thứ tự vòng", example = "1") int roundNo,
        @Schema(description = "Tên vòng phỏng vấn", example = "Vòng 1: Phỏng vấn Kỹ thuật")
                String name,
        @Schema(description = "Email người phỏng vấn", example = "techlead@company.test")
                String interviewerEmail,
        @Schema(description = "Thời gian phỏng vấn dự kiến") OffsetDateTime scheduledAt,
        @Schema(description = "Kết quả đánh giá", example = "PASS") InterviewResult result,
        @Schema(description = "Điểm đánh giá (0 - 100)", example = "88.5") BigDecimal score,
        @Schema(description = "Nhận xét của người phỏng vấn") String note,
        @Schema(description = "Danh sách khung giờ đề xuất (UT-06)")
                List<InterviewSlotResponse> slots,
        @Schema(description = "Lịch phỏng vấn đang có hiệu lực (UT-06)")
                InterviewScheduleResponse activeSchedule,
        @Schema(description = "Lịch sử lịch phỏng vấn của vòng (gồm CANCELLED/DONE)")
                List<InterviewScheduleResponse> schedules,
        @Schema(description = "Thời điểm tạo") OffsetDateTime createdAt,
        @Schema(description = "Thời điểm cập nhật") OffsetDateTime updatedAt) {

    public InterviewRoundResponse {
        slots = slots == null ? List.of() : List.copyOf(slots);
        schedules = schedules == null ? List.of() : List.copyOf(schedules);
    }
}
