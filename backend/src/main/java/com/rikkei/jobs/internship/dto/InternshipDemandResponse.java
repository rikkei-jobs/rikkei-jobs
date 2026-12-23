package com.rikkei.jobs.internship.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;
import java.util.List;

@Schema(
        description =
                "Nhu cầu thực tập của doanh nghiệp và số ứng viên HIRED đang chờ ghép đợt IOC")
public record InternshipDemandResponse(
        @Schema(description = "ID JD thực tập", example = "13") Long jobId,
        @Schema(description = "Tiêu đề JD thực tập", example = "Thực tập sinh Java Backend")
                String title,
        @Schema(description = "ID doanh nghiệp", example = "1") Long companyId,
        @Schema(description = "Tên doanh nghiệp", example = "Công ty Cổ phần Công nghệ Nam Phương")
                String companyName,
        @Schema(description = "Mã đợt IOC mong muốn", example = "IOC-JB-2026-12")
                String preferredBatch,
        @Schema(description = "Thời lượng thực tập (tuần)", example = "12") Integer durationWeeks,
        @Schema(description = "Hạn ứng tuyển JD") OffsetDateTime deadline,
        @Schema(description = "Số ứng viên HIRED đang chờ ghép đợt", example = "1")
                long hiredWaitingPlacement,
        @Schema(description = "Danh sách lượt ghép đang hoạt động (PLACED) cho JD này")
                List<ActivePlacementSummaryDto> activePlacements) {

    public InternshipDemandResponse {
        activePlacements = activePlacements == null ? List.of() : List.copyOf(activePlacements);
    }
}
