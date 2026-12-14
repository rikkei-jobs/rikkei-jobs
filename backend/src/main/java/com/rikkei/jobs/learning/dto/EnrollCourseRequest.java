package com.rikkei.jobs.learning.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/** Request to enroll the authenticated candidate in one suggested LMS course. */
@Schema(description = "Yêu cầu ghi danh một khoá học LMS bổ sung")
public record EnrollCourseRequest(
        @Schema(description = "Mã khoá học trên LMS", example = "LMS-C-DOCKER-01")
                @NotBlank(message = "Mã khoá học không được để trống")
                @Size(max = 100, message = "Mã khoá học tối đa 100 ký tự")
                String lmsCourseId,
        @Schema(description = "ID kỹ năng còn thiếu mà khoá học bổ sung", example = "9")
                @NotNull(message = "ID kỹ năng không được để trống")
                @Positive(message = "ID kỹ năng phải là số dương")
                Integer skillId) {}
