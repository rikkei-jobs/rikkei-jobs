package com.rikkei.jobs.ai.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Chi tiết cuộc hội thoại và toàn bộ lịch sử tin nhắn (AI-04)")
public record ChatConversationMessagesResponse(
        @Schema(description = "Thông tin cuộc hội thoại") ChatConversationResponse conversation,
        @Schema(description = "Danh sách tin nhắn theo thứ tự thời gian")
                List<ChatMessageResponse> messages,
        @Schema(description = "Chi tiết bài luyện phỏng vấn AI-03 nếu mode = INTERVIEW")
                InterviewPracticeResponse practice,
        @Schema(description = "Trạng thái hạn mức sử dụng AI trong ngày") AiQuotaStatusDto quota) {}
