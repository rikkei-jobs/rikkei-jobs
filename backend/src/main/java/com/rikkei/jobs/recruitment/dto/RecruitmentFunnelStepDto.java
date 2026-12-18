package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Một bước trong phễu chuyển đổi tuyển dụng (UT-05)")
public record RecruitmentFunnelStepDto(
        @Schema(
                        description = "Mã bước (VIEWS, APPLIED, INTERVIEW, OFFER, HIRED)",
                        example = "APPLIED")
                String step,
        @Schema(description = "Nhãn hiển thị tiếng Việt", example = "Ứng tuyển") String label,
        @Schema(description = "Số lượng ứng viên / lượt tương tác", example = "7") long count,
        @Schema(description = "Tỷ lệ chuyển đổi từ bước liền trước (%)", example = "15.56")
                double rate) {}
