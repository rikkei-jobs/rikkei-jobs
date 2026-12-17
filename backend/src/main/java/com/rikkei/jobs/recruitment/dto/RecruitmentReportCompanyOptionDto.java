package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Tùy chọn doanh nghiệp cho bộ lọc báo cáo (UT-05)")
public record RecruitmentReportCompanyOptionDto(
        @Schema(description = "ID doanh nghiệp", example = "1") Long id,
        @Schema(description = "Tên doanh nghiệp", example = "Công ty Cổ phần Công nghệ Nam Phương")
                String name) {}
