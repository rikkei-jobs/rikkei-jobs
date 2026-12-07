package com.rikkei.jobs.company.dto.response;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

@Schema(description = "Thông tin tóm tắt tin tuyển dụng (JD) thuộc doanh nghiệp (UT-04)")
public record CompanyJobSummaryResponse(
        @Schema(description = "ID tin tuyển dụng", example = "2") Long id,
        @Schema(description = "ID doanh nghiệp", example = "2") Long companyId,
        @Schema(description = "Tên doanh nghiệp", example = "FPT Software") String companyName,
        @Schema(description = "Tiêu đề công việc", example = "Fresher Java Developer") String title,
        @Schema(description = "Địa điểm làm việc", example = "Đà Nẵng") String location,
        @Schema(description = "Mức lương", example = "8 - 14 triệu") String salaryRange,
        @Schema(description = "Trạng thái JD", example = "APPROVED") String status,
        @Schema(description = "Hạn nộp hồ sơ") OffsetDateTime deadline) {}
