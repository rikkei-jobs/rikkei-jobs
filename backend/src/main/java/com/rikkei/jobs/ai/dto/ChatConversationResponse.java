package com.rikkei.jobs.ai.dto;

import com.rikkei.jobs.ai.model.ChatConversationMode;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Schema(description = "Thông tin tóm tắt cuộc hội thoại AI Career Assistant (AI-04)")
public record ChatConversationResponse(
        @Schema(description = "ID cuộc hội thoại", example = "1") Long id,
        @Schema(description = "Tiêu đề cuộc hội thoại", example = "Tư vấn nghề nghiệp Java")
                String title,
        @Schema(description = "Chế độ: CAREER hoặc INTERVIEW", example = "CAREER")
                ChatConversationMode mode,
        @Schema(description = "ID tin tuyển dụng (khi mode = INTERVIEW)") Long jobId,
        @Schema(description = "Tiêu đề tin tuyển dụng (khi mode = INTERVIEW)") String jobTitle,
        @Schema(description = "Tên doanh nghiệp của JD (khi mode = INTERVIEW)") String companyName,
        @Schema(description = "ID bài luyện phỏng vấn AI-03 liên kết") Long practiceId,
        @Schema(description = "Trạng thái bài luyện AI-03 (IN_PROGRESS | DONE)")
                String practiceStatus,
        @Schema(description = "Điểm tổng kết bài luyện AI-03 (khi DONE)") BigDecimal overallScore,
        @Schema(description = "Số câu hỏi đã trả lời (0-5)") Integer answeredCount,
        @Schema(description = "Tổng số câu hỏi phỏng vấn AI-03") Integer totalQuestions,
        @Schema(description = "Thời điểm tạo cuộc hội thoại") OffsetDateTime createdAt,
        @Schema(description = "Thời điểm cập nhật gần nhất") OffsetDateTime updatedAt,
        @Schema(description = "Trạng thái hạn mức sử dụng AI trong ngày") AiQuotaStatusDto quota) {}
