package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Tùy chọn tin tuyển dụng cho bộ lọc báo cáo (UT-05)")
public record RecruitmentReportJobOptionDto(
        @Schema(description = "ID tin tuyển dụng", example = "1") Long id,
        @Schema(description = "Tiêu đề tin tuyển dụng", example = "Kỹ sư Lập trình Java Backend")
                String title,
        @Schema(description = "ID doanh nghiệp", example = "1") Long companyId,
        @Schema(description = "Tên doanh nghiệp", example = "Công ty Cổ phần Công nghệ Nam Phương")
                String companyName) {}
