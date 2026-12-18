package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.ContactAccessVia;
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
                String invitationStatus,
        @Schema(
                        description = "HR có quyền xem thông tin liên hệ ứng viên (UT-03)",
                        example = "false")
                boolean canSeeContact,
        @Schema(description = "Căn cứ mở liên hệ nếu đủ điều kiện (UT-03)", nullable = true)
                ContactAccessVia accessVia,
        @Schema(
                        description = "Yêu cầu mở liên hệ gần nhất của doanh nghiệp HR (UT-03)",
                        nullable = true)
                ContactRequestResponse latestContactRequest) {

    public ShortlistCandidateDto {
        met = met == null ? List.of() : List.copyOf(met);
        missing = missing == null ? List.of() : List.copyOf(missing);
    }

    public ShortlistCandidateDto(
            Long userId,
            String fullName,
            String classCode,
            String courseName,
            String headline,
            String avatarUrl,
            int matchScore,
            boolean belowMinimum,
            List<JobMatchSkillItemDto> met,
            List<JobMatchSkillItemDto> missing,
            String note,
            OffsetDateTime shortlistedAt,
            String invitationStatus) {
        this(
                userId,
                fullName,
                classCode,
                courseName,
                headline,
                avatarUrl,
                matchScore,
                belowMinimum,
                met,
                missing,
                note,
                shortlistedAt,
                invitationStatus,
                false,
                null,
                null);
    }
}
