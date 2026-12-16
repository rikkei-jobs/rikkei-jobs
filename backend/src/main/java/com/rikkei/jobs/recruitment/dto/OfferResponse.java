package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.OfferStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.time.OffsetDateTime;

@Schema(description = "Thông tin chi tiết Offer tuyển dụng (UT-07)")
public record OfferResponse(
        @Schema(description = "ID Offer", example = "1") Long id,
        @Schema(description = "ID đơn ứng tuyển", example = "5") Long applicationId,
        @Schema(description = "ID tin tuyển dụng", example = "6") Long jobId,
        @Schema(description = "Tên vị trí JD", example = "Database & Backend Specialist")
                String jobTitle,
        @Schema(description = "ID công ty", example = "1") Long companyId,
        @Schema(description = "Tên công ty", example = "Công ty Cổ phần Công nghệ Nam Phương")
                String companyName,
        @Schema(description = "ID ứng viên", example = "1") Long candidateUserId,
        @Schema(description = "Họ tên ứng viên", example = "Nguyễn Văn An") String candidateName,
        @Schema(description = "Email ứng viên", example = "candidate1@rikkeijobs.test")
                String candidateEmail,
        @Schema(description = "Vị trí công việc trong Offer", example = "Backend Developer")
                String position,
        @Schema(description = "Mức lương đề nghị", example = "22.000.000 VND / tháng")
                String salary,
        @Schema(description = "Ngày bắt đầu làm việc dự kiến", example = "2026-12-15")
                LocalDate startDate,
        @Schema(description = "Địa điểm làm việc", example = "Tầng 8, Tòa nhà Sông Đà, Hà Nội")
                String workLocation,
        @Schema(description = "Ghi chú thêm của HR") String note,
        @Schema(description = "Hạn cuối phản hồi Offer") OffsetDateTime responseDeadline,
        @Schema(description = "Trạng thái Offer", example = "SENT") OfferStatus status,
        @Schema(description = "Thời điểm ứng viên phản hồi") OffsetDateTime respondedAt,
        @Schema(description = "Lý do từ chối (nếu trạng thái DECLINED)") String declineReason,
        @Schema(description = "Thời điểm HR xác nhận ứng viên đã đi làm")
                OffsetDateTime confirmedAt,
        @Schema(description = "Thời điểm gửi Offer") OffsetDateTime createdAt,
        @Schema(description = "Thời điểm cập nhật Offer") OffsetDateTime updatedAt) {}
