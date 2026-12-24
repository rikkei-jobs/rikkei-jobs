package com.rikkei.jobs.ai.dto;

import com.rikkei.jobs.ai.model.ChatConversationMode;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

@Schema(description = "Yêu cầu tạo cuộc hội thoại trợ lý AI mới (AI-04)")
public record CreateConversationRequest(
        @NotNull(message = "Cần chọn chế độ trò chuyện (CAREER hoặc INTERVIEW)")
                @Schema(
                        description =
                                "Chế độ hội thoại: CAREER (Hỏi đáp) hoặc INTERVIEW (Luyện phỏng vấn)",
                        example = "CAREER")
                ChatConversationMode mode,
        @Positive(message = "Mã tin tuyển dụng không hợp lệ")
                @Schema(
                        description = "ID tin tuyển dụng (bắt buộc khi mode = INTERVIEW)",
                        example = "1")
                Long jobId,
        @Size(max = 200, message = "Tiêu đề cuộc hội thoại tối đa 200 ký tự")
                @Schema(
                        description = "Tiêu đề tùy chọn cho cuộc hội thoại",
                        example = "Tư vấn Backend Java")
                String title) {}
