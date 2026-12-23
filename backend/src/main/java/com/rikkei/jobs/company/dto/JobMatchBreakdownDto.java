package com.rikkei.jobs.company.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

/** The signed-in candidate's match against one job (DN-06), as shown on the job detail. */
@Schema(description = "Điểm khớp chi tiết của ứng viên đang đăng nhập (DN-06)")
public record JobMatchBreakdownDto(
        @Schema(description = "Điểm khớp (0-100)", example = "85") int score,
        @Schema(description = "Có kỹ năng bắt buộc dưới 50% điểm tối thiểu") boolean belowMinimum,
        @Schema(description = "Kỹ năng đạt") List<Item> met,
        @Schema(description = "Kỹ năng còn thiếu") List<Item> missing) {

    public JobMatchBreakdownDto {
        met = met == null ? List.of() : List.copyOf(met);
        missing = missing == null ? List.of() : List.copyOf(missing);
    }

    @Schema(description = "Một kỹ năng yêu cầu so với điểm đã xác thực")
    public record Item(
            String skill,
            String skillCode,
            boolean required,
            int minScore,
            int candidateScore,
            int gap) {}
}
