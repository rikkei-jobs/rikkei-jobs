package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.List;

@Schema(description = "Dữ liệu báo cáo hiệu quả tuyển dụng đầy đủ (UT-05)")
public record RecruitmentReportResponse(
        @Schema(description = "Ngày bắt đầu kỳ báo cáo", example = "2026-11-18") LocalDate from,
        @Schema(description = "Ngày kết thúc kỳ báo cáo", example = "2026-12-17") LocalDate to,
        @Schema(description = "Số liệu tổng hợp") RecruitmentReportTotalsDto totals,
        @Schema(description = "Phễu chuyển đổi tuyển dụng 5 bước")
                List<RecruitmentFunnelStepDto> funnel,
        @Schema(description = "Bảng số liệu theo từng tin tuyển dụng")
                List<RecruitmentReportJobRowDto> byJob,
        @Schema(description = "Bảng số liệu theo từng doanh nghiệp")
                List<RecruitmentReportCompanyRowDto> byCompany,
        @Schema(description = "Chuỗi số liệu theo từng ngày trong khoảng lọc")
                List<RecruitmentReportDayRowDto> byDay,
        @Schema(description = "Danh sách tin tuyển dụng khả dụng trong bộ lọc")
                List<RecruitmentReportJobOptionDto> availableJobs,
        @Schema(description = "Danh sách doanh nghiệp khả dụng trong bộ lọc")
                List<RecruitmentReportCompanyOptionDto> availableCompanies,
        @Schema(description = "Danh sách khóa học của ứng viên (chỉ dành cho STAFF)")
                List<String> availableCourses) {}
