package com.rikkei.jobs.candidate.dto;

import com.rikkei.jobs.candidate.model.DataReportStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** NT-12: ADMIN resolution of a data report. */
@Schema(description = "Xử lý báo dữ liệu sai (NT-12)")
public record ResolveDataReportRequest(
        @Schema(
                        description = "Trạng thái xử lý",
                        example = "RESOLVED",
                        allowableValues = {"RESOLVED", "REJECTED"})
                @NotNull
                DataReportStatus status,
        @Schema(description = "Nội dung xử lý (bắt buộc)", example = "Đã xác minh và sửa điểm")
                @Size(max = 2000)
                String resolution) {}
