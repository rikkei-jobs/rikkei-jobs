package com.rikkei.jobs.ai.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Schema(description = "Nội dung tin nhắn gửi tới trợ lý AI (AI-04)")
public record SendChatMessageRequest(
        @NotBlank(message = "Nội dung tin nhắn không được để trống")
                @Size(max = 4000, message = "Nội dung tin nhắn tối đa 4000 ký tự")
                @Schema(
                        description = "Nội dung câu hỏi hoặc câu trả lời phỏng vấn của ứng viên",
                        example = "Mình nên học gì để làm Java Backend Developer?")
                String content) {}
