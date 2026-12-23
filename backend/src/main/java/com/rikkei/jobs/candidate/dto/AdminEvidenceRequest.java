package com.rikkei.jobs.candidate.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/**
 * NT-12: ADMIN correction of one evidence. Every field is optional except {@code reason} (mandatory
 * audit reason, recorded per changed field in change_logs).
 */
@Schema(description = "Sửa bằng chứng kèm lý do bắt buộc (NT-12)")
public record AdminEvidenceRequest(
        @Schema(description = "Tiêu đề mới (null = giữ nguyên)") @Size(max = 255) String title,
        @Schema(description = "Điểm mới 0-100 (null = giữ nguyên)", example = "85.00")
                @DecimalMin("0.00")
                @DecimalMax("100.00")
                BigDecimal score,
        @Schema(description = "Trọng số mới 0-1 (null = giữ nguyên)", example = "0.70")
                @DecimalMin("0.000")
                @DecimalMax("1.000")
                BigDecimal weight,
        @Schema(description = "Đã xác thực (null = giữ nguyên)") Boolean verified,
        @Schema(
                        description = "Lý do sửa (bắt buộc, ghi vào change_logs)",
                        example = "Nhập sai điểm từ LMS")
                @Size(max = 500)
                String reason) {}
