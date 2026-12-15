package com.rikkei.jobs.candidate.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/** Create/update payload for one certificate entry (HS-02). */
public record CertificateRequest(
        @NotBlank(message = "Tên chứng chỉ không được để trống")
                @Size(max = 200, message = "Tên chứng chỉ tối đa 200 ký tự")
                String name,
        @Size(max = 200, message = "Đơn vị cấp tối đa 200 ký tự") String issuer,
        LocalDate issuedAt,
        LocalDate expiresAt,
        @Size(max = 500, message = "Đường dẫn tệp tối đa 500 ký tự") String fileUrl,
        @Pattern(regexp = "PDF|JPG|PNG", message = "Loại tệp chỉ chấp nhận PDF, JPG hoặc PNG")
                String fileType) {}
