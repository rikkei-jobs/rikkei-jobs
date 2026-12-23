package com.rikkei.jobs.assessment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

/** NT-12: activate/deactivate payload for a catalogue skill. */
@Schema(description = "Bật/tắt kỹ năng (NT-12)")
public record AdminSkillActiveRequest(
        @Schema(description = "Đang hoạt động", example = "false") @NotNull Boolean active) {}
