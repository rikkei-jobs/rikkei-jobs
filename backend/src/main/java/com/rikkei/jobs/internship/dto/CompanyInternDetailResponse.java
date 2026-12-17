package com.rikkei.jobs.internship.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(
        description =
                "Chi tiết thực tập sinh và các đợt IOC đang hoạt động thuộc doanh nghiệp của HR")
public record CompanyInternDetailResponse(
        @Schema(description = "ID ứng viên", example = "3") Long userId,
        @Schema(description = "Họ và tên thực tập sinh", example = "Lê Minh Châu") String fullName,
        @Schema(description = "Email thực tập sinh", example = "candidate3@rikkeijobs.test")
                String email,
        @Schema(description = "Mã học viên LMS", example = "lms-sv-003") String lmsUserId,
        @Schema(description = "ID doanh nghiệp sở hữu", example = "1") Long companyId,
        @Schema(description = "Danh sách các đợt IOC đang ghép (PLACED) tại doanh nghiệp")
                List<CompanyInternBatchDetailResponse> batches) {

    public CompanyInternDetailResponse {
        batches = batches == null ? List.of() : List.copyOf(batches);
    }
}
