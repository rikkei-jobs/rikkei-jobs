package com.rikkei.jobs.company.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * Job description detail DTO shared across {@code GET /api/v1/jobs/{jobId}} and HR JD management
 * mutations. Preserves all legacy fields while adding DN-02 structured JD fields.
 */
@Schema(description = "Chi tiết một JD (công khai hoặc thuộc quyền quản lý của HR sở hữu)")
public record JobDetailDto(
        @Schema(description = "ID JD", example = "1") Long id,
        @Schema(description = "Tiêu đề", example = "Kỹ sư Lập trình Java Backend") String title,
        @Schema(description = "Doanh nghiệp", example = "Rikkeisoft") String companyName,
        @Schema(description = "Địa điểm", example = "Hà Nội") String location,
        @Schema(description = "Khoảng lương", example = "15 - 25 triệu") String salaryRange,
        @Schema(description = "Hạn ứng tuyển") OffsetDateTime deadline,
        @Schema(description = "Mô tả JD") String description,
        @Schema(description = "Danh sách kỹ năng yêu cầu (tương thích ngược)")
                List<JobSkillRequirementDto> requiredSkills,
        @Schema(description = "ID doanh nghiệp", example = "1", nullable = true) Long companyId,
        @Schema(
                        description = "Vị trí tuyển dụng",
                        example = "Java Backend Developer",
                        nullable = true)
                String position,
        @Schema(description = "Cấp bậc", example = "JUNIOR", nullable = true) String level,
        @Schema(description = "Loại hình công việc", example = "FULLTIME") String type,
        @Schema(description = "Đợt thực tập ưu tiên", example = "IOC-JB-2026-09", nullable = true)
                String preferredBatch,
        @Schema(description = "Thời lượng thực tập (tuần)", example = "12", nullable = true)
                Integer durationWeeks,
        @Schema(description = "Số lượng tuyển", example = "3") Integer quantity,
        @Schema(description = "Tỉnh/Thành phố", example = "Hà Nội", nullable = true) String city,
        @Schema(description = "Địa chỉ làm việc", nullable = true) String address,
        @Schema(description = "Hình thức làm việc", example = "HYBRID", nullable = true)
                String workMode,
        @Schema(description = "Mức lương tối thiểu (VNĐ)", nullable = true) BigDecimal salaryMin,
        @Schema(description = "Mức lương tối đa (VNĐ)", nullable = true) BigDecimal salaryMax,
        @Schema(description = "Yêu cầu ứng viên", nullable = true) String requirements,
        @Schema(description = "Quyền lợi / phúc lợi", nullable = true) String benefits,
        @Schema(description = "Trạng thái lưu trữ", example = "APPROVED") String status,
        @Schema(description = "Trạng thái hiệu lực", example = "APPROVED") String effectiveStatus,
        @Schema(description = "Đã hết hạn hay chưa", example = "false") boolean expired,
        @Schema(description = "ID người tạo JD (chỉ trả cho HR sở hữu)", nullable = true)
                Long createdBy,
        @Schema(description = "Lý do từ chối (chỉ trả cho HR sở hữu)", nullable = true)
                String rejectionReason,
        @Schema(description = "Thời điểm tạo", nullable = true) OffsetDateTime createdAt,
        @Schema(description = "Thời điểm cập nhật", nullable = true) OffsetDateTime updatedAt,
        @Schema(description = "Danh sách kỹ năng yêu cầu chi tiết")
                List<JobSkillDetailDto> skills) {

    public JobDetailDto {
        requiredSkills = requiredSkills == null ? List.of() : List.copyOf(requiredSkills);
        skills = skills == null ? List.of() : List.copyOf(skills);
    }
}
