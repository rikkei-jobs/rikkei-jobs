package com.rikkei.jobs.ai.dto;

import com.rikkei.jobs.common.validation.NoControlCharacters;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Request body containing one candidate answer for AI scoring. */
public record SubmitPracticeAnswerRequest(
        @Schema(
                        description = "Câu trả lời của ứng viên (không được để trống)",
                        example = "Tôi xử lý N+1 bằng truy vấn batch và join fetch khi cần.")
                @NotBlank(message = "Câu trả lời không được để trống")
                @Size(max = 5000, message = "Câu trả lời tối đa 5000 ký tự")
                @NoControlCharacters(
                        allowNewlines = true,
                        message = "Câu trả lời chứa ký tự điều khiển không hợp lệ")
                String answer) {}
