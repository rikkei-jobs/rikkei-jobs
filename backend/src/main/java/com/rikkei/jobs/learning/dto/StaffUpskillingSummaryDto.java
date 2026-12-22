package com.rikkei.jobs.learning.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

/**
 * Cohort totals for the STAFF upskilling screen (DT-04): how many candidates are currently
 * studying, how many completed at least one supplementary course, and the five skills most often
 * still missing.
 */
@Schema(description = "Số liệu tổng hợp đào tạo bổ sung theo lớp/khoá (DT-04)")
public record StaffUpskillingSummaryDto(
        @Schema(
                        description =
                                "Tổng số ứng viên trong tệp theo dõi (sau lọc lớp/khoá nếu có)",
                        example = "3")
                long totalCandidates,
        @Schema(
                        description =
                                "Số ứng viên đang học (có enrollment ENROLLED hoặc IN_PROGRESS)",
                        example = "2")
                long inProgressCandidates,
        @Schema(description = "Số ứng viên đã hoàn thành ít nhất một khoá bổ sung", example = "1")
                long completedCandidates,
        @Schema(description = "Tổng số enrollment bổ sung trong tệp theo dõi", example = "4")
                long totalEnrollments,
        @Schema(
                        description =
                                "Top 5 kỹ năng còn thiếu nhiều nhất (hoà nhau sắp xếp theo mã kỹ năng)")
                List<TopMissingSkillDto> topMissingSkills) {

    /** One missing skill ranked by how many cohort candidates still lack it. */
    @Schema(description = "Một kỹ năng còn thiếu trong bảng xếp hạng DT-04")
    public record TopMissingSkillDto(
            @Schema(description = "ID kỹ năng", example = "9") Integer skillId,
            @Schema(description = "Mã kỹ năng", example = "DOCKER") String skillCode,
            @Schema(description = "Tên kỹ năng", example = "Đóng gói ứng dụng Docker")
                    String skillName,
            @Schema(description = "Số ứng viên còn thiếu kỹ năng này", example = "2")
                    long candidateCount) {}
}
