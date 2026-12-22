package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Số liệu tổng hợp hiệu quả tuyển dụng (UT-05)")
public record RecruitmentReportTotalsDto(
        @Schema(description = "Tổng lượt xem tin tuyển dụng", example = "45") long views,
        @Schema(description = "Tổng số lượt ứng tuyển", example = "7") long applied,
        @Schema(description = "Tổng số ứng viên vào phỏng vấn", example = "3") long interview,
        @Schema(description = "Tổng số Offer đã gửi", example = "2") long offer,
        @Schema(description = "Tổng số ứng viên đã nhận việc (HIRED)", example = "1") long hired,
        @Schema(description = "Tỷ lệ Xem JD -> Ứng tuyển (%)", example = "15.56")
                double viewToApplyRate,
        @Schema(description = "Tỷ lệ Ứng tuyển -> Phỏng vấn (%)", example = "42.86")
                double applyToInterviewRate,
        @Schema(description = "Tỷ lệ Phỏng vấn -> Offer (%)", example = "66.67")
                double interviewToOfferRate,
        @Schema(description = "Tỷ lệ Offer -> Nhận việc (%)", example = "50.0")
                double offerToHiredRate,
        @Schema(description = "Tỷ lệ chuyển đổi tổng thể Xem -> Nhận việc (%)", example = "2.22")
                double overallConversionRate) {}
