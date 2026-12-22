package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Số liệu tuyển dụng tổng hợp theo từng doanh nghiệp (UT-05)")
public record RecruitmentReportCompanyRowDto(
        @Schema(description = "ID doanh nghiệp", example = "1") Long companyId,
        @Schema(description = "Tên doanh nghiệp", example = "Công ty Cổ phần Công nghệ Nam Phương")
                String companyName,
        @Schema(description = "Lượt xem JD", example = "14") long views,
        @Schema(description = "Số lượt ứng tuyển", example = "2") long applied,
        @Schema(description = "Số ứng viên vào phỏng vấn", example = "1") long interview,
        @Schema(description = "Số Offer đã gửi", example = "0") long offer,
        @Schema(description = "Số ứng viên nhận việc (HIRED)", example = "0") long hired,
        @Schema(description = "Tỷ lệ Xem -> Ứng tuyển (%)", example = "14.29")
                double viewToApplyRate,
        @Schema(description = "Tỷ lệ Nhận việc / Ứng tuyển (%)", example = "0.0")
                double conversionRate) {}
