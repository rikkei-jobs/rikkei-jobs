package com.rikkei.jobs.candidate.dto;

import com.rikkei.jobs.candidate.model.DataReport;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

/** NT-12: one candidate data-wrongness report with its resolution outcome. */
@Schema(description = "Báo dữ liệu sai kèm kết quả xử lý (NT-12)")
public record DataReportResponse(
        @Schema(description = "ID báo cáo", example = "1") Long id,
        @Schema(description = "User ID ứng viên báo", example = "1") Long userId,
        @Schema(description = "ID bằng chứng bị báo", example = "42") Long evidenceId,
        @Schema(description = "Nội dung báo sai") String content,
        @Schema(
                        description = "Trạng thái xử lý",
                        example = "OPEN",
                        allowableValues = {"OPEN", "RESOLVED", "REJECTED"})
                String status,
        @Schema(description = "Nội dung xử lý của ADMIN (null khi OPEN)") String resolution,
        @Schema(description = "User ID ADMIN đã xử lý (null khi OPEN)", example = "8")
                Long resolvedBy,
        @Schema(description = "Thời điểm xử lý") OffsetDateTime resolvedAt,
        @Schema(description = "Thời điểm báo") OffsetDateTime createdAt) {

    public static DataReportResponse from(DataReport report) {
        return new DataReportResponse(
                report.getId(),
                report.getUserId(),
                report.getEvidenceId(),
                report.getContent(),
                report.getStatus().name(),
                report.getResolution(),
                report.getResolvedBy(),
                report.getResolvedAt(),
                report.getCreatedAt());
    }
}
