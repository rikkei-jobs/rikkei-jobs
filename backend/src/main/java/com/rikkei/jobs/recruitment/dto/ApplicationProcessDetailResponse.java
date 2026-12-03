package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;

@Schema(description = "Chi tiết tiến trình xử lý đơn ứng tuyển kèm thông tin Offer (UT-02 & UT-07)")
public record ApplicationProcessDetailResponse(
        @Schema(description = "ID đơn ứng tuyển", example = "1") Long id,
        @Schema(description = "ID tin tuyển dụng", example = "1") Long jobId,
        @Schema(description = "Tiêu đề JD", example = "Kỹ sư Lập trình Java Backend")
                String jobTitle,
        @Schema(description = "ID công ty", example = "1") Long companyId,
        @Schema(description = "Tên công ty", example = "Công ty Cổ phần Công nghệ Nam Phương")
                String companyName,
        @Schema(description = "ID ứng viên", example = "1") Long candidateUserId,
        @Schema(description = "Họ tên ứng viên", example = "Nguyễn Văn An") String candidateName,
        @Schema(description = "Email ứng viên", example = "candidate1@rikkeijobs.test")
                String candidateEmail,
        @Schema(description = "ID tệp CV") Long cvId,
        @Schema(description = "URL bản CV đã nộp") String cvSnapshotUrl,
        @Schema(description = "Thư giới thiệu") String coverLetter,
        @Schema(description = "Trạng thái hiện tại", example = "INTERVIEW")
                ApplicationStatus status,
        @Schema(description = "Điểm matching hồ sơ (%)", example = "86") Integer matchScore,
        @Schema(description = "Ứng viên có thể tự rút đơn không", example = "true")
                boolean canWithdraw,
        @Schema(
                        description =
                                "Đã đủ điều kiện gửi Offer UT-07 hay chưa (INTERVIEW và vòng cuối PASS, chưa có offer)",
                        example = "true")
                boolean canSendOffer,
        @Schema(description = "Các trạng thái hợp lệ tiếp theo qua API /transition")
                Set<ApplicationStatus> allowedTransitions,
        @Schema(description = "Danh sách các vòng phỏng vấn") List<InterviewRoundResponse> rounds,
        @Schema(description = "Lịch sử thay đổi trạng thái")
                List<ApplicationStatusHistoryResponse> histories,
        @Schema(description = "Thông tin Offer (null nếu chưa gửi Offer)") OfferResponse offer,
        @Schema(description = "Thời điểm nộp đơn") OffsetDateTime createdAt,
        @Schema(description = "Thời điểm cập nhật gần nhất") OffsetDateTime updatedAt) {

    public ApplicationProcessDetailResponse {
        allowedTransitions = allowedTransitions == null ? Set.of() : Set.copyOf(allowedTransitions);
        rounds = rounds == null ? List.of() : List.copyOf(rounds);
        histories = histories == null ? List.of() : List.copyOf(histories);
    }
}
