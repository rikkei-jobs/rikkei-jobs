package com.rikkei.jobs.company.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;
import java.util.List;

/** Public-safe summary of an open, approved job description. */
@Schema(description = "Tóm tắt một việc làm công khai đang tuyển dụng")
public record PublicJobSummaryDto(
        @Schema(description = "ID JD", example = "1") Long id,
        @Schema(description = "Tiêu đề", example = "Kỹ sư Lập trình Java Backend (Junior/Middle)")
                String title,
        @Schema(description = "ID doanh nghiệp", example = "1", nullable = true) Long companyId,
        @Schema(description = "Tên doanh nghiệp hiển thị trên JD", example = "Rikkeisoft")
                String companyName,
        @Schema(description = "URL logo công khai của doanh nghiệp", nullable = true)
                String companyLogoUrl,
        @Schema(description = "Địa điểm", example = "Hà Nội") String location,
        @Schema(description = "Khoảng lương", example = "15 - 25 triệu") String salaryRange,
        @Schema(description = "Hạn ứng tuyển") OffsetDateTime deadline,
        @Schema(description = "Thời điểm tạo JD") OffsetDateTime createdAt,
        @Schema(description = "Danh sách kỹ năng yêu cầu")
                List<JobSkillRequirementDto> requiredSkills,
        @Schema(description = "Vị trí", nullable = true) String position,
        @Schema(description = "Cấp độ", nullable = true) String level,
        @Schema(description = "Loại tin", nullable = true) String type,
        @Schema(description = "Thành phố", nullable = true) String city,
        @Schema(description = "% khớp, chỉ có khi ứng viên đã đăng nhập", nullable = true)
                Integer matchScore) {

    public PublicJobSummaryDto {
        requiredSkills = requiredSkills == null ? List.of() : List.copyOf(requiredSkills);
    }

    public PublicJobSummaryDto withMatchScore(Integer score) {
        return new PublicJobSummaryDto(
                id,
                title,
                companyId,
                companyName,
                companyLogoUrl,
                location,
                salaryRange,
                deadline,
                createdAt,
                requiredSkills,
                position,
                level,
                type,
                city,
                score);
    }
}
