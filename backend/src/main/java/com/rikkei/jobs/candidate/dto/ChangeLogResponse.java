package com.rikkei.jobs.candidate.dto;

import com.rikkei.jobs.candidate.model.ChangeLog;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

/** NT-12: one audited field change with its mandatory reason. */
@Schema(description = "Một dòng nhật ký thay đổi (NT-12)")
public record ChangeLogResponse(
        @Schema(description = "ID dòng nhật ký", example = "1") Long id,
        @Schema(description = "Đối tượng thay đổi", example = "EVIDENCE") String entity,
        @Schema(description = "ID đối tượng", example = "42") Long entityId,
        @Schema(description = "Tên trường", example = "score") String field,
        @Schema(description = "Giá trị trước khi sửa") String oldValue,
        @Schema(description = "Giá trị sau khi sửa") String newValue,
        @Schema(description = "Lý do sửa") String reason,
        @Schema(description = "User ID ADMIN thực hiện", example = "8") Long adminId,
        @Schema(description = "Thời điểm sửa") OffsetDateTime createdAt) {

    public static ChangeLogResponse from(ChangeLog log) {
        return new ChangeLogResponse(
                log.getId(),
                log.getEntity(),
                log.getEntityId(),
                log.getField(),
                log.getOldValue(),
                log.getNewValue(),
                log.getReason(),
                log.getAdminId(),
                log.getCreatedAt());
    }
}
