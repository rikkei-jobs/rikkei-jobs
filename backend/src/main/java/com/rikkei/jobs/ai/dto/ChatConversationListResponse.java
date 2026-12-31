package com.rikkei.jobs.ai.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Danh sách cuộc hội thoại của ứng viên kèm hạn mức AI trong ngày (AI-04)")
public record ChatConversationListResponse(
        @Schema(description = "Danh sách cuộc hội thoại, mới nhất lên đầu")
                List<ChatConversationResponse> items,
        @Schema(description = "Trạng thái hạn mức sử dụng AI trong ngày") AiQuotaStatusDto quota) {}
