package com.rikkei.jobs.candidate.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

/**
 * DT-03 seam: everything the learning module needs to generate a supplementary roadmap from the
 * saved DT-01 target in one boundary call — the effective target, the readiness at generation time,
 * every missing skill (mandatory ones first), and the full set of required skill ids.
 */
@Schema(description = "Ảnh chụp phân tích khoảng thiếu hụt của mục tiêu đã lưu (DT-01)")
public record CandidateGapSnapshotDto(
        @Schema(description = "Mục tiêu hiệu lực (loại, mã/tên)") GapTargetDto target,
        @Schema(description = "Tỷ lệ sẵn sàng hiện tại (0-100)", example = "71") int readiness,
        @Schema(description = "Kỹ năng còn thiếu, bắt buộc trước rồi gap giảm dần")
                List<CandidateMissingSkillDto> missingSkills,
        @Schema(description = "Mọi kỹ năng yêu cầu của mục tiêu (kể cả kỹ năng đã đạt)")
                List<Integer> requiredSkillIds) {}
