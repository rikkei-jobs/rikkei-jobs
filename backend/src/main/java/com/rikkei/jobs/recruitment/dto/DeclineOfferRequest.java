package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Schema(description = "Yêu cầu từ chối Offer (bắt buộc nhập lý do) (UT-07)")
public record DeclineOfferRequest(
        @Schema(
                        description = "Lý do từ chối Offer",
                        example = "Tôi đã nhận cơ hội phù hợp hơn về định hướng chuyên môn.")
                @NotBlank(message = "Lý do từ chối Offer không được để trống")
                @Size(max = 1000, message = "Lý do từ chối tối đa 1000 ký tự")
                String reason) {}
