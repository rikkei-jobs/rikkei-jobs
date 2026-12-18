package com.rikkei.jobs.internship.dto;

import com.rikkei.jobs.internship.model.InternshipPlacementStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

@Schema(description = "Chi tiết một đợt thực tập IOC của thực tập sinh tại doanh nghiệp")
public record CompanyInternBatchDetailResponse(
        @Schema(description = "ID lượt ghép thực tập", example = "1") Long placementId,
        @Schema(description = "ID JD thực tập", example = "14") Long jobId,
        @Schema(
                        description = "Tên vị trí thực tập",
                        example = "Thực tập sinh Backend IOC (Đợt 09/2026)")
                String jobTitle,
        @Schema(description = "ID đơn ứng tuyển HIRED", example = "9") Long applicationId,
        @Schema(description = "Mã đợt IOC", example = "IOC-JB-2026-09") String batchId,
        @Schema(description = "Tên đợt IOC", example = "IOC Java Backend 09/2026") String batchName,
        @Schema(description = "Trạng thái lượt ghép", example = "PLACED")
                InternshipPlacementStatus placementStatus,
        @Schema(description = "Thời điểm ghép vào đợt") OffsetDateTime placedAt,
        @Schema(description = "ID bản ghi thực tập (null nếu chưa đồng bộ PM)", example = "2")
                Long internshipId,
        @Schema(description = "Tên đề tài thực tập") String topicName,
        @Schema(description = "Tên nhóm IOC") String groupName,
        @Schema(description = "Email mentor phụ trách") String mentorEmail,
        @Schema(description = "Ngày bắt đầu đợt thực tập") LocalDate startDate,
        @Schema(description = "Ngày kết thúc đợt thực tập") LocalDate endDate,
        @Schema(description = "Điểm tổng kết cuối kỳ (null nếu đang thực tập)")
                BigDecimal finalScore,
        @Schema(description = "Điểm trung bình các task đã nghiệm thu")
                BigDecimal averageAcceptedScore,
        @Schema(description = "Tổng số task đã nghiệm thu", example = "3") int acceptedTaskCount,
        @Schema(description = "Trạng thái đang thực tập (finalScore == null)", example = "true")
                boolean inProgress,
        @Schema(description = "Thống kê số task nghiệm thu theo tuần")
                List<WeeklyAcceptedTaskResponse> weeklyAcceptedTasks,
        @Schema(description = "Danh sách task đã nghiệm thu") List<InternshipTaskResponse> tasks,
        @Schema(description = "Nhận xét của mentor từ DG-01 (chỉ gồm phiếu SUBMITTED)")
                List<InternshipMentorCommentResponse> mentorComments) {

    public CompanyInternBatchDetailResponse {
        weeklyAcceptedTasks =
                weeklyAcceptedTasks == null ? List.of() : List.copyOf(weeklyAcceptedTasks);
        tasks = tasks == null ? List.of() : List.copyOf(tasks);
        mentorComments = mentorComments == null ? List.of() : List.copyOf(mentorComments);
    }
}
