package com.rikkei.jobs.candidate.dto.request;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** Request payload for Admin manual verified-score adjustment (DG-03). */
public record ScoreAdjustmentRequest(
        @NotNull(message = "Điểm không được để trống")
                @DecimalMin(value = "0.00", message = "Điểm phải từ 0 đến 100")
                @DecimalMax(value = "100.00", message = "Điểm phải từ 0 đến 100")
                BigDecimal score,
        @NotBlank(message = "Lý do điều chỉnh không được để trống")
                @Size(max = 500, message = "Lý do điều chỉnh tối đa 500 ký tự")
                String reason) {}
