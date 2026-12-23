package com.rikkei.jobs.candidate.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Size;

/**
 * NT-12: ADMIN correction of a candidate profile. Every field is optional except {@code reason}
 * (mandatory audit reason, recorded per changed field in change_logs).
 */
@Schema(description = "Sửa hồ sơ ứng viên kèm lý do bắt buộc (NT-12)")
public record AdminProfileRequest(
        @Schema(description = "Họ tên mới (null = giữ nguyên)") @Size(max = 100) String fullName,
        @Schema(description = "Tiêu đề nghề nghiệp mới (null = giữ nguyên)") @Size(max = 200)
                String headline,
        @Schema(description = "Giới thiệu mới (null = giữ nguyên)") String summary,
        @Schema(description = "Email mới (null = giữ nguyên)") @Email @Size(max = 100) String email,
        @Schema(description = "Số điện thoại mới (null = giữ nguyên)") @Size(max = 20) String phone,
        @Schema(description = "Chương trình mới (null = giữ nguyên)") @Size(max = 100)
                String program,
        @Schema(description = "Lớp mới (null = giữ nguyên)") @Size(max = 50) String classCode,
        @Schema(description = "Khoá mới (null = giữ nguyên)") @Size(max = 100) String courseName,
        @Schema(
                        description = "Lý do sửa (bắt buộc, ghi vào change_logs)",
                        example = "Sửa lỗi chính tả từ ứng viên")
                @Size(max = 500)
                String reason) {}
