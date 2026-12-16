package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.ContactAccessVia;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

/**
 * Privacy transparency item returned to candidate for {@code GET /api/v1/me/contact-access-logs}.
 */
@Schema(description = "Lịch sử doanh nghiệp đã xem liên hệ của ứng viên (UT-03)")
public record CandidateContactAccessLogResponse(
        @Schema(description = "ID dòng nhật ký", example = "1") Long id,
        @Schema(description = "ID doanh nghiệp đã xem", example = "1") Long companyId,
        @Schema(
                        description = "Tên doanh nghiệp đã xem",
                        example = "Công ty Cổ phần Công nghệ Nam Phương")
                String companyName,
        @Schema(description = "Thành phố của doanh nghiệp", example = "Hà Nội") String companyCity,
        @Schema(description = "Hình thức tiếp cận", example = "APPLICATION") ContactAccessVia via,
        @Schema(description = "Thời điểm doanh nghiệp xem liên hệ") OffsetDateTime createdAt) {}
