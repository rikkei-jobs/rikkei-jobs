package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.common.validation.NoControlCharacters;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Request payload for STAFF to reject a contact unlock request with mandatory reason (UT-03). */
@Schema(description = "Lý do từ chối yêu cầu mở liên hệ từ cán bộ (UT-03)")
public record RejectContactRequestPayload(
        @Schema(
                        description = "Lý do từ chối yêu cầu",
                        example = "Lý do xin mở liên hệ chưa rõ nhu cầu tuyển dụng cụ thể.")
                @NotBlank(message = "Vui lòng nhập lý do từ chối yêu cầu")
                @NoControlCharacters(
                        allowNewlines = true,
                        message = "Lý do từ chối không được chứa ký tự điều khiển không hợp lệ")
                @Size(max = 500, message = "Lý do từ chối tối đa 500 ký tự")
                String reason) {}
