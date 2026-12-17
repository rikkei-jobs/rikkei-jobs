package com.rikkei.jobs.company.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

@JsonIgnoreProperties(ignoreUnknown = true)
@Schema(description = "Một kỹ năng yêu cầu khi cấu hình ma trận kỹ năng của JD")
public record JobSkillRequest(
        @NotNull(message = "Mã ID kỹ năng không được để trống")
                @Min(value = 1, message = "ID kỹ năng phải lớn hơn 0")
                @Schema(description = "ID kỹ năng chuẩn", example = "1")
                Integer skillId,
        @NotNull(message = "Trường required không được để trống")
                @Schema(description = "Kỹ năng bắt buộc hay ưu tiên", example = "true")
                Boolean required,
        @NotNull(message = "Điểm tối thiểu không được để trống")
                @Min(value = 0, message = "Điểm tối thiểu phải từ 0 đến 100")
                @Max(value = 100, message = "Điểm tối thiểu phải từ 0 đến 100")
                @Schema(description = "Điểm tối thiểu (0-100)", example = "70")
                Integer minScore) {}
