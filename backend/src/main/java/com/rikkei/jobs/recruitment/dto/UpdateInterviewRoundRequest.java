package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.InterviewResult;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

@Schema(description = "Yêu cầu cập nhật kết quả vòng phỏng vấn (UT-02)")
public record UpdateInterviewRoundRequest(
        @Schema(description = "Kết quả vòng phỏng vấn", example = "PASS")
                @NotNull(message = "Kết quả phỏng vấn không được để trống")
                InterviewResult result,
        @Schema(description = "Điểm đánh giá (0 - 100)", example = "87.5")
                @DecimalMin(value = "0.0", message = "Điểm đánh giá tối thiểu là 0")
                @DecimalMax(value = "100.0", message = "Điểm đánh giá tối đa là 100")
                BigDecimal score,
        @Schema(description = "Nhận xét chi tiết")
                @Size(max = 2000, message = "Nhận xét tối đa 2000 ký tự")
                String note) {}
