package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

/**
 * Public-profile candidate ranked by DN-06 skill match score for a JD. Deliberately omits {@code
 * email}, {@code phone}, {@code dob}, and {@code address} (zero-PII sourcing).
 */
@Schema(description = "Thông tin ứng viên công khai kèm điểm khớp kỹ năng DN-06 (không chứa PII)")
public record SourcedCandidateDto(
        @Schema(description = "ID ứng viên", example = "2") Long userId,
        @Schema(description = "Họ tên ứng viên", example = "Trần Thị B", nullable = true)
                String fullName,
        @Schema(description = "Mã lớp", example = "KS25-CNTT2", nullable = true) String classCode,
        @Schema(description = "Khóa học / chương trình", nullable = true) String courseName,
        @Schema(description = "Tiêu đề hồ sơ", nullable = true) String headline,
        @Schema(description = "URL ảnh đại diện", nullable = true) String avatarUrl,
        @Schema(description = "Điểm khớp DN-06 (0-100)", example = "58") int matchScore,
        @Schema(description = "Có kỹ năng bắt buộc dưới 50% minScore hay không", example = "true")
                boolean belowMinimum,
        @Schema(description = "Kỹ năng đạt yêu cầu") List<JobMatchSkillItemDto> met,
        @Schema(description = "Kỹ năng còn thiếu") List<JobMatchSkillItemDto> missing,
        @Schema(description = "Đã lưu vào danh sách quan tâm của JD hay chưa", example = "false")
                boolean shortlisted,
        @Schema(
                        description = "Trạng thái lời mời gần nhất (SENT|APPLIED|DECLINED)",
                        nullable = true)
                String invitationStatus) {

    public SourcedCandidateDto {
        met = met == null ? List.of() : List.copyOf(met);
        missing = missing == null ? List.of() : List.copyOf(missing);
    }
}
