package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * Shortlisted public candidate item returned by {@code GET /api/v1/jobs/{id}/shortlist}.
 * Deliberately omits {@code email} and {@code phone}.
 */
@Schema(description = "Ứng viên trong danh sách quan tâm của JD (không chứa email/phone)")
public record ShortlistCandidateDto(
        @Schema(description = "ID ứng viên", example = "2") Long userId,
        @Schema(description = "Họ tên ứng viên", nullable = true) String fullName,
        @Schema(description = "Mã lớp", nullable = true) String classCode,
        @Schema(description = "Khóa học", nullable = true) String courseName,
        @Schema(description = "Tiêu đề hồ sơ", nullable = true) String headline,
        @Schema(description = "URL ảnh đại diện", nullable = true) String avatarUrl,
        @Schema(description = "Điểm khớp DN-06 (0-100)", example = "58") int matchScore,
        @Schema(description = "Có kỹ năng bắt buộc dưới 50% minScore hay không")
                boolean belowMinimum,
        @Schema(description = "Kỹ năng đạt yêu cầu") List<JobMatchSkillItemDto> met,
        @Schema(description = "Kỹ năng còn thiếu") List<JobMatchSkillItemDto> missing,
        @Schema(description = "Ghi chú của HR", nullable = true) String note,
        @Schema(description = "Thời điểm thêm vào danh sách quan tâm") OffsetDateTime shortlistedAt,
        @Schema(
                        description = "Trạng thái lời mời gần nhất (SENT|APPLIED|DECLINED)",
                        nullable = true)
                String invitationStatus) {

    public ShortlistCandidateDto {
        met = met == null ? List.of() : List.copyOf(met);
        missing = missing == null ? List.of() : List.copyOf(missing);
    }
}
