package com.rikkei.jobs.candidate.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** NT-12: candidate report that one of their evidences holds wrong data. */
@Schema(description = "Báo dữ liệu sai của ứng viên (NT-12)")
public record CreateDataReportRequest(
        @Schema(description = "ID bằng chứng bị sai", example = "42") @NotNull Long evidenceId,
        @Schema(description = "Nội dung báo sai", example = "Điểm nhập sai, đúng là 85")
                @Size(max = 2000)
                String content) {}
