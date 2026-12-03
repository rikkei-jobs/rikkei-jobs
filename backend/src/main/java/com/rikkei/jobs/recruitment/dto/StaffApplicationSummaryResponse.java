package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

@Schema(description = "Tóm tắt đơn ứng tuyển trong danh sách quản lý của HR / Staff")
public record StaffApplicationSummaryResponse(
        @Schema(description = "ID đơn ứng tuyển", example = "1") Long id,
        @Schema(description = "ID tin tuyển dụng", example = "1") Long jobId,
        @Schema(description = "Tiêu đề JD", example = "Kỹ sư Lập trình Java Backend")
                String jobTitle,
        @Schema(description = "ID công ty", example = "1") Long companyId,
        @Schema(description = "Tên công ty", example = "Rikkeisoft") String companyName,
        @Schema(description = "ID ứng viên", example = "1") Long candidateUserId,
        @Schema(description = "Họ tên ứng viên", example = "Nguyễn Văn An") String candidateName,
        @Schema(description = "Email ứng viên", example = "candidate1@rikkeijobs.test")
                String candidateEmail,
        @Schema(description = "Trạng thái hiện tại", example = "INTERVIEW")
                ApplicationStatus status,
        @Schema(description = "Số vòng phỏng vấn đã tạo", example = "2") int roundCount,
        @Schema(description = "Điểm matching (%)", example = "86") Integer matchScore,
        @Schema(description = "Đã gửi Offer hay chưa", example = "false") boolean hasOffer,
        @Schema(description = "Thời điểm nộp đơn") OffsetDateTime createdAt,
        @Schema(description = "Thời điểm cập nhật") OffsetDateTime updatedAt) {}
