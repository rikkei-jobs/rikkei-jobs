package com.rikkei.jobs.candidate.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/** Create/update payload for a portfolio project. URLs must be http(s). */
public record PortfolioProjectRequest(
        @NotBlank(message = "Tên dự án không được để trống")
                @Size(max = 200, message = "Tên dự án tối đa 200 ký tự")
                String name,
        @Size(max = 150, message = "Vai trò tối đa 150 ký tự") String role,
        @Size(max = 5000, message = "Mô tả tối đa 5000 ký tự") String description,
        @Size(max = 500, message = "Công nghệ tối đa 500 ký tự") String techStack,
        @Pattern(
                        regexp = "^https?://\\S+$",
                        message = "Đường dẫn repository phải bắt đầu bằng http:// hoặc https://")
                @Size(max = 500, message = "Đường dẫn repository tối đa 500 ký tự")
                String repoUrl,
        @Pattern(
                        regexp = "^https?://\\S+$",
                        message = "Đường dẫn demo phải bắt đầu bằng http:// hoặc https://")
                @Size(max = 500, message = "Đường dẫn demo tối đa 500 ký tự")
                String demoUrl,
        LocalDate startDate,
        LocalDate endDate,
        boolean visible) {}
