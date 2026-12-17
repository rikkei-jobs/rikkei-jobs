package com.rikkei.jobs.company.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.rikkei.jobs.company.validation.NoControlCharacters;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = true)
@Schema(description = "Yêu cầu khóa tài khoản HR kèm lý do bắt buộc")
public record LockHrAccountRequest(
        @NotBlank(message = "Lý do khóa tài khoản không được để trống")
                @Size(max = 500, message = "Lý do khóa tài khoản không được vượt quá 500 ký tự")
                @NoControlCharacters(
                        allowNewlines = true,
                        message = "Lý do khóa tài khoản chứa ký tự điều khiển không hợp lệ")
                @Schema(
                        description = "Lý do khóa tài khoản HR",
                        example = "Tài khoản ngừng phụ trách tuyển dụng")
                String reason) {}
