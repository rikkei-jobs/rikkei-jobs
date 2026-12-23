package com.rikkei.jobs.assessment.dto;

import com.rikkei.jobs.assessment.model.EvaluationContext;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;

/** NT-12: create/replace payload for an evaluation template with its criteria (ADMIN). */
@Schema(description = "Dữ liệu mẫu phiếu kèm tiêu chí do ADMIN tạo/sửa (NT-12)")
public record AdminTemplateRequest(
        @Schema(description = "Tên mẫu phiếu", example = "Mẫu đánh giá fresher")
                @NotBlank
                @Size(max = 150)
                String name,
        @Schema(description = "Vị trí áp dụng", example = "JAVA_BACKEND_FRESHER")
                @NotBlank
                @Size(max = 100)
                String position,
        @Schema(
                        description = "Bối cảnh đánh giá",
                        example = "INTERNSHIP",
                        allowableValues = {"INTERNSHIP", "INTERVIEW", "SELF_ASSESSMENT"})
                @NotNull
                EvaluationContext context,
        @Schema(description = "Đang hoạt động (null = mặc định true khi tạo, giữ nguyên khi sửa)")
                Boolean active,
        @Schema(description = "Danh sách tiêu chí") @NotEmpty @Valid
                List<CriterionRequest> criteria) {

    /** One template criterion bound to a catalogue skill. */
    @Schema(description = "Một tiêu chí của mẫu phiếu")
    public record CriterionRequest(
            @Schema(description = "ID kỹ năng", example = "1") @NotNull Integer skillId,
            @Schema(description = "Mô tả tiêu chí", example = "Đánh giá Java")
                    @NotBlank
                    @Size(max = 500)
                    String description,
            @Schema(description = "Trọng số tiêu chí (0.01-100)", example = "40")
                    @NotNull
                    @DecimalMin("0.01")
                    @DecimalMax("100.00")
                    BigDecimal weight) {}
}
