package com.rikkei.jobs.recruitment.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.rikkei.jobs.common.validation.NoControlCharacters;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = true)
@Schema(description = "Nội dung lời mời ứng tuyển từ HR gửi ứng viên")
public record SendJobInvitationRequest(
        @NotBlank(message = "Lời nhắn mời ứng tuyển không được để trống")
                @Size(max = 1000, message = "Lời nhắn mời ứng tuyển không được vượt quá 1000 ký tự")
                @NoControlCharacters(
                        allowNewlines = true,
                        message = "Lời nhắn mời ứng tuyển không được chứa ký tự điều khiển")
                @Schema(
                        description = "Lời nhắn mời ứng tuyển (bắt buộc, tối đa 1000 ký tự)",
                        example =
                                "Hồ sơ kỹ năng Java của bạn rất phù hợp với đội ngũ chúng tôi. Mời bạn ứng tuyển!")
                String message) {}
