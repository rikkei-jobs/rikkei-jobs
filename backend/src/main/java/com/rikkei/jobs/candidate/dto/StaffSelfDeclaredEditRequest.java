package com.rikkei.jobs.candidate.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * HS-06 staff correction payload. {@code field} accepts only HEADLINE, SUMMARY or SELF_SKILL
 * (unknown values fail with 400); verified-score fields never reach this DTO.
 */
public record StaffSelfDeclaredEditRequest(
        @NotBlank(message = "Trường cần sửa không được để trống") String field,
        @Size(max = 2000, message = "Nội dung mới tối đa 2000 ký tự") String value,
        @NotBlank(message = "Lý do sửa hồ sơ không được để trống")
                @Size(max = 500, message = "Lý do sửa hồ sơ tối đa 500 ký tự")
                String reason,
        Integer skillId) {}
