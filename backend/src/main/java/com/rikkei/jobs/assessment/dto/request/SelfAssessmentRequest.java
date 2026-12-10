package com.rikkei.jobs.assessment.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record SelfAssessmentRequest(
        @NotNull(message = "Mã mẫu tự đánh giá không được để trống") Long templateId,
        @NotEmpty(message = "Danh sách điểm tự đánh giá không được để trống")
                List<@NotNull @Valid ScoreRequest> scores) {

    public record ScoreRequest(
            @NotNull(message = "Mã kỹ năng không được để trống") Integer skillId,
            @NotNull(message = "Điểm tự đánh giá không được để trống")
                    @Min(value = 0, message = "Điểm tự đánh giá phải từ 0 đến 100")
                    @Max(value = 100, message = "Điểm tự đánh giá phải từ 0 đến 100")
                    Integer score,
            @Size(max = 500, message = "Ghi chú không được vượt quá 500 ký tự") String note) {}
}
