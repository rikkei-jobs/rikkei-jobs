package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.InterviewScheduleStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

@Schema(description = "Thông tin lịch phỏng vấn đã chốt kèm link Rikkei Meet (UT-06)")
public record InterviewScheduleResponse(
        @Schema(description = "ID lịch phỏng vấn", example = "1") Long id,
        @Schema(description = "ID vòng phỏng vấn", example = "9") Long roundId,
        @Schema(description = "ID khung giờ đã chọn", example = "6") Long slotId,
        @Schema(
                        description = "Đường dẫn phòng họp trực tuyến Rikkei Meet",
                        example = "https://meet.rikkei.edu.vn/room-a1b2c3d4")
                String meetUrl,
        @Schema(description = "Thời gian bắt đầu") OffsetDateTime startAt,
        @Schema(description = "Thời gian kết thúc") OffsetDateTime endAt,
        @Schema(description = "Thời điểm gửi nhắc lịch trước 24h") OffsetDateTime reminded24hAt,
        @Schema(description = "Thời điểm gửi nhắc lịch trước 1h") OffsetDateTime reminded1hAt,
        @Schema(description = "Trạng thái lịch phỏng vấn", example = "SCHEDULED")
                InterviewScheduleStatus status,
        @Schema(description = "Thời điểm xác nhận lịch") OffsetDateTime createdAt) {}
