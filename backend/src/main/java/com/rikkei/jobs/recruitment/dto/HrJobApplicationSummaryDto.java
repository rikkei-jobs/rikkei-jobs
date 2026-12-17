package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.company.dto.JobSkillDetailDto;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * HR JD summary item combining all flat JD metadata from {@code CompanyJobItemDto} with O(1)
 * pipeline applicant counts and shortlist count (DN-03).
 */
@Schema(description = "Thông tin JD của doanh nghiệp kèm thống kê ứng tuyển theo trạng thái")
public record HrJobApplicationSummaryDto(
        @Schema(description = "ID JD", example = "1") Long id,
        @Schema(description = "Tiêu đề JD", example = "Kỹ sư Lập trình Java Backend") String title,
        @Schema(description = "ID doanh nghiệp", example = "1") Long companyId,
        @Schema(description = "Tên doanh nghiệp", example = "Rikkeisoft") String companyName,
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
        @Schema(description = "Địa điểm hiển thị", example = "Hà Nội", nullable = true)
                String location,
        @Schema(description = "Hình thức làm việc", example = "HYBRID", nullable = true)
                String workMode,
        @Schema(description = "Mức lương tối thiểu (VNĐ)", example = "15000000", nullable = true)
                BigDecimal salaryMin,
        @Schema(description = "Mức lương tối đa (VNĐ)", example = "25000000", nullable = true)
                BigDecimal salaryMax,
        @Schema(description = "Khoảng lương hiển thị", example = "15 - 25 triệu", nullable = true)
                String salaryRange,
        @Schema(description = "Hạn nộp hồ sơ") OffsetDateTime deadline,
        @Schema(description = "Trạng thái lưu trữ (DRAFT|PENDING|APPROVED|REJECTED|CLOSED)")
                String status,
        @Schema(description = "Trạng thái hiệu lực (thêm EXPIRED khi APPROVED quá hạn)")
                String effectiveStatus,
        @Schema(description = "JD đã hết hạn hay chưa", example = "false") boolean expired,
        @Schema(description = "Lý do từ chối nếu bị từ chối", nullable = true)
                String rejectionReason,
        @Schema(description = "Thời điểm tạo") OffsetDateTime createdAt,
        @Schema(description = "Thời điểm cập nhật") OffsetDateTime updatedAt,
        @Schema(description = "Danh sách kỹ năng yêu cầu") List<JobSkillDetailDto> skills,
        @Schema(description = "Số lượng đơn theo 6 trạng thái pipeline")
                JobApplicationStatusCountsDto statusCounts,
        @Schema(description = "Tổng số đơn trong pipeline (SUBMITTED..REJECTED)", example = "5")
                long totalApplications,
        @Schema(description = "Số ứng viên trong danh sách quan tâm của JD", example = "1")
                long shortlistCount) {

    public HrJobApplicationSummaryDto {
        skills = skills == null ? List.of() : List.copyOf(skills);
    }
}
