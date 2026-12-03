package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;

@Schema(description = "Yêu cầu thêm vòng phỏng vấn mới (UT-02)")
public record CreateInterviewRoundRequest(
        @Schema(description = "Tên vòng phỏng vấn", example = "Vòng 2: System Design")
                @NotBlank(message = "Tên vòng phỏng vấn không được để trống")
                @Size(max = 100, message = "Tên vòng phỏng vấn tối đa 100 ký tự")
                String name,
        @Schema(description = "Email người phỏng vấn", example = "lead@company.test")
                @NotBlank(message = "Email người phỏng vấn không được để trống")
                @Email(message = "Email người phỏng vấn không đúng định dạng")
                @Size(max = 150, message = "Email tối đa 150 ký tự")
                String interviewerEmail,
        @Schema(description = "Thời gian phỏng vấn dự kiến (ISO-8601)")
                OffsetDateTime scheduledAt) {}
