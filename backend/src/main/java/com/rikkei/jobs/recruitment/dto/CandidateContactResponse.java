package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.ContactAccessVia;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

/**
 * Contact reveal payload returned by {@code GET /api/v1/candidates/{userId}/contact} after
 * verifying {@code canSeeContact} and recording an access log entry (UT-03).
 */
@Schema(description = "Thông tin liên hệ ứng viên sau khi kiểm tra quyền truy cập (UT-03)")
public record CandidateContactResponse(
        @Schema(description = "ID ứng viên", example = "2") Long userId,
        @Schema(description = "Họ tên ứng viên", example = "Trần Thị Bình") String fullName,
        @Schema(description = "Email liên hệ", example = "candidate2@rikkeijobs.test") String email,
        @Schema(description = "Số điện thoại liên hệ", example = "0912345678") String phone,
        @Schema(description = "Căn cứ cấp quyền xem liên hệ", example = "APPROVED_REQUEST")
                ContactAccessVia via,
        @Schema(description = "Thời điểm ghi nhận lượt xem liên hệ") OffsetDateTime accessedAt) {}
