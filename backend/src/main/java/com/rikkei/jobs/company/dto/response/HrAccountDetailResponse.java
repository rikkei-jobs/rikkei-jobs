package com.rikkei.jobs.company.dto.response;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

@Schema(description = "Thông tin chi tiết tài khoản HR của doanh nghiệp")
public record HrAccountDetailResponse(
        @Schema(description = "ID tài khoản HR", example = "5") Long id,
        @Schema(description = "ID doanh nghiệp trực thuộc", example = "2") Long companyId,
        @Schema(description = "Email đăng nhập", example = "hr2@rikkeijobs.test") String email,
        @Schema(description = "Họ và tên", example = "Lê Thị Mai") String fullName,
        @Schema(description = "Vai trò hệ thống", example = "HR") String role,
        @Schema(
                        description = "Trạng thái tài khoản",
                        allowableValues = {"ACTIVE", "LOCKED"})
                String status,
        @Schema(description = "Yêu cầu đổi mật khẩu lần đầu", example = "false")
                boolean mustChangePassword,
        @Schema(description = "Lý do khóa tài khoản (khi LOCKED)", nullable = true)
                String lockedReason,
        @Schema(description = "Thời điểm khóa tài khoản (khi LOCKED)", nullable = true)
                OffsetDateTime lockedAt,
        @Schema(description = "Thời điểm khởi tạo") OffsetDateTime createdAt) {}
