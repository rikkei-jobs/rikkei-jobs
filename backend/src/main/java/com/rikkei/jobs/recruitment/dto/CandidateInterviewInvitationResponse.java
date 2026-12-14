package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Lời mời phỏng vấn và khung giờ dành cho ứng viên (UT-06)")
public record CandidateInterviewInvitationResponse(
        @Schema(description = "ID vòng phỏng vấn", example = "8") Long roundId,
        @Schema(description = "ID đơn ứng tuyển", example = "9") Long applicationId,
        @Schema(description = "Số thứ tự vòng", example = "1") int roundNo,
        @Schema(description = "Tên vòng phỏng vấn", example = "Vòng 1: Phỏng vấn Kỹ thuật")
                String roundName,
        @Schema(description = "Mô tả / ghi chú vòng phỏng vấn") String roundNote,
        @Schema(description = "Email người phỏng vấn") String interviewerEmail,
        @Schema(description = "ID tin tuyển dụng", example = "2") Long jobId,
        @Schema(description = "Tên vị trí tuyển dụng", example = "Fresher Java Developer")
                String jobTitle,
        @Schema(description = "ID công ty", example = "2") Long companyId,
        @Schema(
                        description = "Tên công ty tuyển dụng",
                        example = "Công ty Cổ phần Giải pháp Số Đông Dương")
                String companyName,
        @Schema(description = "Trạng thái đơn ứng tuyển", example = "INTERVIEW")
                ApplicationStatus applicationStatus,
        @Schema(description = "Danh sách các khung giờ được đề xuất")
                List<InterviewSlotResponse> slots,
        @Schema(description = "Lịch phỏng vấn đang có hiệu lực (null nếu chưa chốt hoặc đã hủy)")
                InterviewScheduleResponse activeSchedule,
        @Schema(description = "Lịch sử các buổi hẹn (bao gồm các buổi đã CANCELLED khi đổi lịch)")
                List<InterviewScheduleResponse> scheduleHistory) {

    public CandidateInterviewInvitationResponse {
        slots = slots == null ? List.of() : List.copyOf(slots);
        scheduleHistory = scheduleHistory == null ? List.of() : List.copyOf(scheduleHistory);
    }
}
