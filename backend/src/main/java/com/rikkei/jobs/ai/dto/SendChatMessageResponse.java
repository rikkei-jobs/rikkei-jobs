package com.rikkei.jobs.ai.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Kết quả gửi tin nhắn và nhận phản hồi từ trợ lý AI (AI-04)")
public record SendChatMessageResponse(
        @Schema(description = "Tin nhắn của ứng viên đã được lưu") ChatMessageResponse userMessage,
        @Schema(description = "Phản hồi Markdown của trợ lý AI đã được lưu")
                ChatMessageResponse assistantMessage,
        @Schema(description = "Thông tin cập nhật của cuộc hội thoại")
                ChatConversationResponse conversation,
        @Schema(description = "Chi tiết bài luyện phỏng vấn AI-03 nếu mode = INTERVIEW")
                InterviewPracticeResponse practice,
        @Schema(description = "Trạng thái hạn mức sử dụng AI còn lại trong ngày")
                AiQuotaStatusDto quota) {}
