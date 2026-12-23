package com.rikkei.jobs.candidate.dto;

import com.rikkei.jobs.candidate.model.SkillEvidence;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

/** NT-12: evidence view returned after an ADMIN correction. */
@Schema(description = "Bằng chứng sau khi ADMIN sửa (NT-12)")
public record AdminEvidenceResponse(
        @Schema(description = "ID bằng chứng", example = "42") Long id,
        @Schema(description = "User ID ứng viên", example = "1") Long userId,
        @Schema(description = "ID kỹ năng", example = "9") Integer skillId,
        @Schema(description = "Nguồn bằng chứng", example = "LMS") String source,
        @Schema(description = "Tiêu đề") String title,
        @Schema(description = "Điểm (0-100)", example = "85.00") BigDecimal score,
        @Schema(description = "Trọng số") BigDecimal weight,
        @Schema(description = "Đã xác thực") boolean verified,
        @Schema(description = "Thời điểm ghi nhận") OffsetDateTime recordedAt) {

    public static AdminEvidenceResponse from(SkillEvidence evidence) {
        return new AdminEvidenceResponse(
                evidence.getId(),
                evidence.getUserId(),
                evidence.getSkillId(),
                evidence.getSource().name(),
                evidence.getTitle(),
                evidence.getScore(),
                evidence.getWeight(),
                evidence.isVerified(),
                evidence.getRecordedAt());
    }
}
