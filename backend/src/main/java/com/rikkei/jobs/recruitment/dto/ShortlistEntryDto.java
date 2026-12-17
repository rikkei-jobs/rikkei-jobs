package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

/** Persisted shortlist bookmark returned by {@code POST /api/v1/jobs/{id}/shortlist/{userId}}. */
@Schema(description = "Bản ghi quan tâm ứng viên cho một JD")
public record ShortlistEntryDto(
        @Schema(description = "ID bản ghi shortlist", example = "1") Long id,
        @Schema(description = "ID tin tuyển dụng", example = "1") Long jobId,
        @Schema(description = "ID ứng viên", example = "2") Long userId,
        @Schema(description = "Ghi chú của HR", nullable = true) String note,
        @Schema(description = "ID tài khoản HR thao tác", example = "4") Long createdBy,
        @Schema(description = "Thời điểm lưu") OffsetDateTime createdAt) {}
