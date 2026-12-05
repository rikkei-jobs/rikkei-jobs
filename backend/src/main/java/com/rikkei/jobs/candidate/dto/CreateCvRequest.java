package com.rikkei.jobs.candidate.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Creates a CV for the authenticated candidate on a target position. */
public record CreateCvRequest(
        @NotBlank(message = "Tên CV không được để trống")
                @Size(max = 120, message = "Tên CV tối đa 120 ký tự")
                String name,
        @Size(max = 200, message = "Vị trí ứng tuyển tối đa 200 ký tự") String targetPosition) {}
