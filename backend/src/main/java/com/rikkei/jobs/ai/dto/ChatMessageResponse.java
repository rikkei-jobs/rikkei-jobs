package com.rikkei.jobs.ai.dto;

import com.rikkei.jobs.ai.model.ChatMessageRole;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;

@Schema(description = "Tin nhắn trong cuộc hội thoại trợ lý AI (AI-04)")
public record ChatMessageResponse(
        @Schema(description = "ID tin nhắn", example = "2") Long id,
        @Schema(description = "ID cuộc hội thoại", example = "1") Long conversationId,
        @Schema(description = "Vai trò gửi tin: USER hoặc ASSISTANT", example = "ASSISTANT")
                ChatMessageRole role,
        @Schema(description = "Nội dung Markdown của tin nhắn") String content,
        @Schema(description = "Số tokens phản hồi (nếu nhà cung cấp trả về)") Integer tokens,
        @Schema(description = "Thời điểm tạo tin nhắn") OffsetDateTime createdAt) {}
