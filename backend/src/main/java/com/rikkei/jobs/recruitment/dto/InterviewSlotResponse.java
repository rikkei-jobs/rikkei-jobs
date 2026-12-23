package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.InterviewSlotStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

@Schema(description = "Thông tin một khung giờ phỏng vấn (UT-06)")
public record InterviewSlotResponse(
        @Schema(description = "ID khung giờ", example = "1") Long id,
        @Schema(description = "ID vòng phỏng vấn", example = "8") Long roundId,
        @Schema(description = "Thời gian bắt đầu") OffsetDateTime startAt,
        @Schema(description = "Thời gian kết thúc") OffsetDateTime endAt,
        @Schema(description = "Trạng thái khung giờ", example = "OPEN")
                InterviewSlotStatus status) {}
