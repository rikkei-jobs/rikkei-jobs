package com.rikkei.jobs.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Request to generate one AI draft. {@code section} is {@code SUMMARY} or {@code PROJECT}; {@code
 * projectId} is required for PROJECT; {@code jobId} optionally targets a published JD so the prompt
 * emphasizes the skills that JD requires.
 */
public record CreateAiDraftRequest(
        @NotBlank(message = "Mục CV không được để trống")
                @Size(max = 16, message = "Mục CV không hợp lệ")
                String section,
        Long projectId,
        Long jobId) {}
