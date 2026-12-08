package com.rikkei.jobs.candidate.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public class ScoreAdjustmentRequest {

    @NotNull
    @DecimalMin("0.0")
    @DecimalMax("100.0")
    private Double score;

    @NotBlank
    private String reason;

    public ScoreAdjustmentRequest() {
    }

    public Double getScore() {
        return score;
    }

    public void setScore(Double score) {
        this.score = score;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }
}
