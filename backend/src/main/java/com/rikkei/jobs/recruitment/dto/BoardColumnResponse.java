package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Một cột trạng thái trên bảng Kanban tuyển dụng (UT-04)")
public record BoardColumnResponse(
        @Schema(description = "Trạng thái cột", example = "INTERVIEW") ApplicationStatus status,
        @Schema(description = "Số lượng thẻ ứng viên trong cột", example = "2") int count,
        @Schema(description = "Danh sách thẻ ứng viên thuộc cột")
                List<BoardCardItemResponse> items) {

    public BoardColumnResponse {
        items = items == null ? List.of() : List.copyOf(items);
    }
}
