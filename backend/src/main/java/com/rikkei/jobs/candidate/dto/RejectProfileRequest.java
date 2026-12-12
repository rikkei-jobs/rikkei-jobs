package com.rikkei.jobs.candidate.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** HS-05 rejection payload. A reason is mandatory. */
public record RejectProfileRequest(
        @NotBlank(message = "Lý do từ chối không được để trống")
                @Size(max = 500, message = "Lý do từ chối tối đa 500 ký tự")
                String reason) {}
