package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

@Schema(description = "Thẻ ứng viên hiển thị trên cột Kanban Board (UT-04)")
public record BoardCardItemResponse(
        @Schema(description = "ID đơn ứng tuyển", example = "4") Long applicationId,
        @Schema(description = "ID ứng viên", example = "1") Long candidateUserId,
        @Schema(description = "Họ tên ứng viên", example = "Nguyễn Văn An") String candidateName,
        @Schema(description = "Email ứng viên", example = "candidate1@rikkeijobs.test")
                String candidateEmail,
        @Schema(description = "Điểm phù hợp (Matching score)", example = "84") int matchScore,
        @Schema(description = "Thời điểm nộp hồ sơ") OffsetDateTime appliedAt,
        @Schema(description = "Lịch phỏng vấn sắp tới (nếu có)") OffsetDateTime nextInterviewAt) {}
