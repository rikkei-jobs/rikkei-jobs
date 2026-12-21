package com.rikkei.jobs.learning.dto;

import com.rikkei.jobs.candidate.dto.CandidateMissingSkillDto;
import com.rikkei.jobs.candidate.dto.GapTargetDto;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

/**
 * One candidate row of the STAFF upskilling cohort screen (DT-04): class/course grouping, the DT-01
 * target and missing skills, readiness, and DT-02 enrollments. {@code target} and {@code readiness}
 * are {@code null} when the candidate has not chosen a target yet.
 */
@Schema(description = "Một ứng viên trong danh sách theo dõi đào tạo bổ sung (DT-04)")
public record StaffUpskillingCandidateDto(
        @Schema(description = "User ID của ứng viên", example = "1") Long candidateId,
        @Schema(description = "Họ tên ứng viên", example = "Nguyễn Văn An") String candidateName,
        @Schema(description = "Lớp học", example = "KS25-CNTT1") String classCode,
        @Schema(description = "Khoá học", example = "K25") String courseName,
        @Schema(description = "Mục tiêu DT-01 đã chọn (null nếu chưa chọn)") GapTargetDto target,
        @Schema(description = "Kỹ năng còn thiếu so với mục tiêu")
                List<CandidateMissingSkillDto> missingSkills,
        @Schema(description = "Các khoá học bổ sung đã ghi danh")
                List<StaffUpskillingEnrollmentDto> enrollments,
        @Schema(
                        description =
                                "Mức sẵn sàng hiện tại so với mục tiêu (0-100, null nếu chưa có mục tiêu)",
                        example = "71")
                Integer readiness) {}
