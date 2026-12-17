package com.rikkei.jobs.internship.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

@Schema(
        description =
                "Chi tiết một đợt thực tập IOC kèm danh sách task nghiệm thu, biểu đồ tuần và nhận xét mentor")
public record InternshipDetailResponse(
        @Schema(description = "ID bản ghi thực tập", example = "1") Long id,
        @Schema(description = "ID ứng viên", example = "1") Long userId,
        @Schema(description = "Mã đợt IOC", example = "IOC-JB-2026-09") String batchId,
        @Schema(description = "Tên đợt IOC", example = "IOC Java Backend 09/2026") String batchName,
        @Schema(description = "Tên đề tài thực tập", example = "Hệ thống đặt lịch phòng họp")
                String topicName,
        @Schema(description = "Tên nhóm IOC", example = "Nhóm 2") String groupName,
        @Schema(description = "Email mentor phụ trách", example = "mentor1@rikkeijobs.test")
                String mentorEmail,
        @Schema(description = "Ngày bắt đầu đợt thực tập") LocalDate startDate,
        @Schema(description = "Ngày kết thúc đợt thực tập") LocalDate endDate,
        @Schema(description = "Điểm tổng kết cuối kỳ (null nếu đang thực tập)", example = "8.50")
                BigDecimal finalScore,
        @Schema(description = "Điểm trung bình các task đã nghiệm thu", example = "8.50")
                BigDecimal averageAcceptedScore,
        @Schema(description = "Tổng số task đã nghiệm thu", example = "3") int acceptedTaskCount,
        @Schema(description = "Trạng thái đang thực tập (finalScore == null)", example = "false")
                boolean inProgress,
        @Schema(description = "Thời điểm đồng bộ gần nhất từ PM") OffsetDateTime syncedAt,
        @Schema(description = "Thống kê số task nghiệm thu theo tuần")
                List<WeeklyAcceptedTaskResponse> weeklyAcceptedTasks,
        @Schema(description = "Danh sách task đã nghiệm thu") List<InternshipTaskResponse> tasks,
        @Schema(description = "Nhận xét của mentor từ DG-01 (chỉ gồm phiếu SUBMITTED)")
                List<InternshipMentorCommentResponse> mentorComments) {

    public InternshipDetailResponse {
        weeklyAcceptedTasks =
                weeklyAcceptedTasks == null ? List.of() : List.copyOf(weeklyAcceptedTasks);
        tasks = tasks == null ? List.of() : List.copyOf(tasks);
        mentorComments = mentorComments == null ? List.of() : List.copyOf(mentorComments);
    }
}
