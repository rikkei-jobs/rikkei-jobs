package com.rikkei.jobs.candidate.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

/** One self-declared skill score submitted by the candidate (0-100 scale). */
public record SelfSkillRequest(
        @NotNull(message = "Mã kỹ năng không được để trống") Integer skillId,
        @NotNull(message = "Điểm tự đánh giá không được để trống")
                @DecimalMin(value = "0.0", message = "Điểm tự đánh giá không được nhỏ hơn 0")
                @DecimalMax(value = "100.0", message = "Điểm tự đánh giá không được lớn hơn 100")
                java.math.BigDecimal selfScore) {}
