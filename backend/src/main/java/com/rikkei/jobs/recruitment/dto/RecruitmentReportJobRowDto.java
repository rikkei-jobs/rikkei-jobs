package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Số liệu tuyển dụng chi tiết theo từng tin tuyển dụng (UT-05)")
public record RecruitmentReportJobRowDto(
        @Schema(description = "ID tin tuyển dụng", example = "1") Long jobId,
        @Schema(description = "Tiêu đề tin tuyển dụng", example = "Kỹ sư Lập trình Java Backend")
                String jobTitle,
        @Schema(description = "ID doanh nghiệp", example = "1") Long companyId,
        @Schema(description = "Tên doanh nghiệp", example = "Công ty Cổ phần Công nghệ Nam Phương")
                String companyName,
        @Schema(description = "Trạng thái JD", example = "APPROVED") String status,
        @Schema(description = "Lượt xem JD", example = "10") long views,
        @Schema(description = "Số lượt ứng tuyển", example = "5") long applied,
        @Schema(description = "Số ứng viên vào phỏng vấn", example = "3") long interview,
        @Schema(description = "Số Offer đã gửi", example = "1") long offer,
        @Schema(description = "Số ứng viên nhận việc (HIRED)", example = "1") long hired,
        @Schema(description = "Tỷ lệ Xem -> Ứng tuyển (%)", example = "50.0")
                double viewToApplyRate,
        @Schema(description = "Tỷ lệ Nhận việc / Ứng tuyển (%)", example = "20.0")
                double conversionRate) {}
