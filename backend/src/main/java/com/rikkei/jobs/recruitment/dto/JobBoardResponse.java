package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Dữ liệu bảng Kanban 6 cột cho một tin tuyển dụng (UT-04)")
public record JobBoardResponse(
        @Schema(description = "ID tin tuyển dụng", example = "2") Long jobId,
        @Schema(description = "Tiêu đề tin tuyển dụng", example = "Fresher Java Developer")
                String jobTitle,
        @Schema(description = "ID công ty", example = "2") Long companyId,
        @Schema(description = "Tên công ty", example = "FPT Software") String companyName,
        @Schema(description = "Chế độ chỉ đọc (true với STAFF, false với HR sở hữu)")
                boolean readOnly,
        @Schema(description = "6 cột trạng thái theo thứ tự quy trình")
                List<BoardColumnResponse> columns) {

    public JobBoardResponse {
        columns = columns == null ? List.of() : List.copyOf(columns);
    }
}
