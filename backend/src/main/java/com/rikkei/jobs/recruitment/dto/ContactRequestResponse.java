package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.ContactRequestStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

/** Response representation of a candidate contact unlock request (UT-03). */
@Schema(description = "Thông tin yêu cầu mở liên hệ ứng viên (UT-03)")
public record ContactRequestResponse(
        @Schema(description = "ID yêu cầu mở liên hệ", example = "1") Long id,
        @Schema(description = "ID doanh nghiệp gửi yêu cầu", example = "1") Long companyId,
        @Schema(
                        description = "Tên doanh nghiệp gửi yêu cầu",
                        example = "Công ty Cổ phần Công nghệ Nam Phương")
                String companyName,
        @Schema(description = "ID ứng viên", example = "2") Long userId,
        @Schema(description = "Họ tên ứng viên", example = "Trần Thị Bình") String candidateName,
        @Schema(description = "ID tin tuyển dụng liên quan", example = "1") Long jobId,
        @Schema(
                        description = "Tiêu đề tin tuyển dụng liên quan",
                        example = "Kỹ sư Lập trình Java Backend (Junior/Middle)")
                String jobTitle,
        @Schema(description = "ID tài khoản HR tạo yêu cầu", example = "4") Long requestedBy,
        @Schema(description = "Họ tên HR tạo yêu cầu", example = "Đại diện Doanh nghiệp A")
                String requestedByName,
        @Schema(description = "Lý do xin mở liên hệ") String reason,
        @Schema(description = "Trạng thái yêu cầu", example = "PENDING")
                ContactRequestStatus status,
        @Schema(description = "Lý do từ chối nếu STAFF từ chối") String rejectReason,
        @Schema(description = "ID cán bộ xử lý") Long reviewedBy,
        @Schema(description = "Họ tên cán bộ xử lý") String reviewedByName,
        @Schema(description = "Thời điểm xét duyệt") OffsetDateTime reviewedAt,
        @Schema(description = "Thời điểm tạo yêu cầu") OffsetDateTime createdAt,
        @Schema(description = "Thời điểm cập nhật gần nhất") OffsetDateTime updatedAt) {}
