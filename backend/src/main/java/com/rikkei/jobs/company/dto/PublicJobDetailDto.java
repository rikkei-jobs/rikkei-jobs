package com.rikkei.jobs.company.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;
import java.util.List;

/** Public-safe detail view of an open, approved job description. */
@Schema(description = "Chi tiết việc làm công khai, thông tin công ty và việc làm liên quan")
public record PublicJobDetailDto(
        @Schema(description = "ID JD", example = "1") Long id,
        @Schema(description = "Tiêu đề") String title,
        @Schema(description = "ID doanh nghiệp", nullable = true) Long companyId,
        @Schema(description = "Tên doanh nghiệp hiển thị trên JD") String companyName,
        @Schema(description = "URL logo công khai của doanh nghiệp", nullable = true)
                String companyLogoUrl,
        @Schema(description = "Địa điểm") String location,
        @Schema(description = "Khoảng lương") String salaryRange,
        @Schema(description = "Hạn ứng tuyển") OffsetDateTime deadline,
        @Schema(description = "Thời điểm tạo JD") OffsetDateTime createdAt,
        @Schema(description = "Mô tả chi tiết công việc") String description,
        @Schema(description = "Danh sách kỹ năng yêu cầu")
                List<JobSkillRequirementDto> requiredSkills,
        @Schema(
                        description =
                                "Thông tin công khai của doanh nghiệp nếu khớp tên và đang ACTIVE",
                        nullable = true)
                PublicCompanySummaryDto company,
        @Schema(description = "Danh sách tối đa 4 việc làm liên quan đang tuyển dụng")
                List<PublicJobSummaryDto> relatedJobs,
        @Schema(
                        description = "Điểm khớp chi tiết, chỉ có khi ứng viên đã đăng nhập",
                        nullable = true)
                JobMatchBreakdownDto match) {

    public PublicJobDetailDto {
        requiredSkills = requiredSkills == null ? List.of() : List.copyOf(requiredSkills);
        relatedJobs = relatedJobs == null ? List.of() : List.copyOf(relatedJobs);
    }

    public PublicJobDetailDto withMatch(JobMatchBreakdownDto candidateMatch) {
        return new PublicJobDetailDto(
                id,
                title,
                companyId,
                companyName,
                companyLogoUrl,
                location,
                salaryRange,
                deadline,
                createdAt,
                description,
                requiredSkills,
                company,
                relatedJobs,
                candidateMatch);
    }
}
