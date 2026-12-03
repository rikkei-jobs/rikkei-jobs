package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.InterviewScheduleStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

@Schema(description = "Thông tin buổi phỏng vấn hiển thị trên lịch tuần của HR (UT-06)")
public record HrInterviewCalendarItemResponse(
        @Schema(description = "ID lịch phỏng vấn", example = "1") Long scheduleId,
        @Schema(description = "ID vòng phỏng vấn", example = "9") Long roundId,
        @Schema(description = "ID đơn ứng tuyển", example = "8") Long applicationId,
        @Schema(description = "Số thứ tự vòng", example = "2") int roundNo,
        @Schema(description = "Tên vòng phỏng vấn", example = "Vòng 2: Quản lý dự án")
                String roundName,
        @Schema(description = "Email người phỏng vấn") String interviewerEmail,
        @Schema(description = "ID ứng viên", example = "3") Long candidateUserId,
        @Schema(description = "Họ tên ứng viên", example = "Lê Minh Châu") String candidateName,
        @Schema(description = "Email ứng viên", example = "candidate3@rikkeijobs.test")
                String candidateEmail,
        @Schema(description = "ID tin tuyển dụng", example = "8") Long jobId,
        @Schema(description = "Vị trí tuyển dụng", example = "Software QA / QC Engineer")
                String jobTitle,
        @Schema(description = "Thời gian bắt đầu") OffsetDateTime startAt,
        @Schema(description = "Thời gian kết thúc") OffsetDateTime endAt,
        @Schema(description = "Đường dẫn phòng họp trực tuyến Rikkei Meet") String meetUrl,
        @Schema(description = "Trạng thái lịch phỏng vấn", example = "SCHEDULED")
                InterviewScheduleStatus status,
        @Schema(description = "Thời điểm gửi nhắc lịch 24h") OffsetDateTime reminded24hAt,
        @Schema(description = "Thời điểm gửi nhắc lịch 1h") OffsetDateTime reminded1hAt) {}
