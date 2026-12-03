package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

/** Paginated list response for recruitment endpoints. */
@Schema(description = "Phản hồi phân trang danh sách tuyển dụng")
public record RecruitmentPageResponse<T>(
        @Schema(description = "Danh sách phần tử trang hiện tại") List<T> items,
        @Schema(description = "Số trang hiện tại (0-based)", example = "0") int page,
        @Schema(description = "Kích thước trang", example = "20") int size,
        @Schema(description = "Tổng số phần tử", example = "8") long totalElements,
        @Schema(description = "Tổng số trang", example = "1") int totalPages) {

    public RecruitmentPageResponse {
        items = items == null ? List.of() : List.copyOf(items);
    }
}
