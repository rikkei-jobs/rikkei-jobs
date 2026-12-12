package com.rikkei.jobs.candidate.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/**
 * Editable fields of the HS-02 profile. LMS-owned fields (program, classCode, courseName) are
 * deliberately absent so a caller cannot change them.
 */
public record UpdateProfileRequest(
        @NotBlank(message = "Họ và tên không được để trống")
                @Size(max = 100, message = "Họ và tên tối đa 100 ký tự")
                String fullName,
        @Past(message = "Ngày sinh phải là ngày trong quá khứ") LocalDate dob,
        @Pattern(regexp = "MALE|FEMALE|OTHER", message = "Giới tính không hợp lệ") String gender,
        @Pattern(
                        regexp = "^0\\d{9}$",
                        message = "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0")
                String phone,
        @Email(message = "Email không đúng định dạng")
                @Size(max = 100, message = "Email tối đa 100 ký tự")
                String email,
        @Size(max = 255, message = "Địa chỉ tối đa 255 ký tự") String address,
        @Size(max = 500, message = "Đường dẫn ảnh đại diện tối đa 500 ký tự") String avatarUrl,
        @Size(max = 200, message = "Tiêu đề nghề nghiệp tối đa 200 ký tự") String headline,
        @Size(max = 2000, message = "Giới thiệu tối đa 2000 ký tự") String summary,
        @Schema(
                        deprecated = true,
                        description =
                                "Legacy field. True is rejected with 400 VALIDATION_ERROR; omitted,"
                                        + " null, or false are accepted for backwards"
                                        + " compatibility. Use the HS-05 publish/withdraw"
                                        + " endpoints instead.")
                Boolean publicProfile) {}
