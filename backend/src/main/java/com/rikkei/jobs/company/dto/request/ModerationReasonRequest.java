package com.rikkei.jobs.company.dto.request;

import com.rikkei.jobs.common.validation.NoControlCharacters;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Mandatory reason for returning a JD or locking a company (DN-07). */
public record ModerationReasonRequest(
        @NotBlank(message = "Lý do không được để trống")
                @Size(max = 500, message = "Lý do không được vượt quá 500 ký tự")
                @NoControlCharacters(
                        allowNewlines = true,
                        message = "Lý do chứa ký tự điều khiển không hợp lệ")
                @Schema(example = "Mô tả công việc chưa nêu rõ yêu cầu")
                String reason) {}
