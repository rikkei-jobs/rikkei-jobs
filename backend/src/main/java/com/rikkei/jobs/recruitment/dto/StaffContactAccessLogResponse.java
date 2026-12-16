package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.ContactAccessVia;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

/** Audit log item displayed to STAFF in the contact access logs screen (UT-03). */
@Schema(description = "Nhật ký xem thông tin liên hệ ứng viên dành cho STAFF (UT-03)")
public record StaffContactAccessLogResponse(
        @Schema(description = "ID dòng nhật ký", example = "1") Long id,
        @Schema(description = "ID doanh nghiệp đã xem", example = "1") Long companyId,
        @Schema(
                        description = "Tên doanh nghiệp đã xem",
                        example = "Công ty Cổ phần Công nghệ Nam Phương")
                String companyName,
        @Schema(description = "ID tài khoản HR đã xem", example = "4") Long hrId,
        @Schema(description = "Họ tên tài khoản HR đã xem", example = "Đại diện Doanh nghiệp A")
                String hrName,
        @Schema(description = "ID ứng viên được xem", example = "1") Long userId,
        @Schema(description = "Họ tên ứng viên được xem", example = "Nguyễn Văn An")
                String candidateName,
        @Schema(description = "Hình thức mở quyền xem", example = "APPLICATION")
                ContactAccessVia via,
        @Schema(description = "Thời điểm xem liên hệ") OffsetDateTime createdAt) {}
