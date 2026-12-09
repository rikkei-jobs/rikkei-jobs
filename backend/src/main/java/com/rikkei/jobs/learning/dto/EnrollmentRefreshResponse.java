package com.rikkei.jobs.learning.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.util.List;

/** Result of one progress refresh run over the candidate enrollments. */
@Schema(description = "Kết quả cập nhật tiến độ các khoá học đã ghi danh")
public record EnrollmentRefreshResponse(
        @Schema(description = "Số khoá học được LMS báo cáo", example = "2") Integer checked,
        @Schema(description = "Số khoá học được cập nhật tiến độ", example = "1") Integer updated,
        @Schema(description = "Số khoá học đã hoàn thành trong lần cập nhật này", example = "1")
                Integer completed,
        @Schema(description = "Trạng thái mới nhất của các khoá học sau khi cập nhật")
                List<EnrollmentDto> enrollments,
        @Schema(description = "Điểm đã xác thực mới của các kỹ năng được cộng dồn (0-100)")
                List<SkillScoreDeltaDto> skillDeltas) {

    /** Before/after verified score of one skill affected by a completed course. */
    @Schema(description = "Thay đổi điểm kỹ năng sau khi hoàn thành khoá học")
    public record SkillScoreDeltaDto(
            @Schema(description = "ID kỹ năng", example = "9") Integer skillId,
            @Schema(description = "Mã kỹ năng", example = "DOCKER") String skillCode,
            @Schema(description = "Điểm đã xác thực trước đó", example = "0") BigDecimal before,
            @Schema(description = "Điểm đã xác thực sau đó", example = "92") BigDecimal after) {}
}
