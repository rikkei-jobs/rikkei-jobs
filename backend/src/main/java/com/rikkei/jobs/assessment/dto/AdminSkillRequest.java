package com.rikkei.jobs.assessment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** NT-12: create/update payload for a catalogue skill (ADMIN). */
@Schema(description = "Dữ liệu kỹ năng do ADMIN tạo/sửa (NT-12)")
public record AdminSkillRequest(
        @Schema(description = "Mã kỹ năng (chuẩn hoá hoa)", example = "NT12_NEW")
                @NotBlank
                @Size(max = 50)
                String code,
        @Schema(description = "Tên tiếng Việt", example = "Kỹ năng mới") @NotBlank @Size(max = 100)
                String nameVi,
        @Schema(description = "Tên tiếng Anh", example = "New Skill") @NotBlank @Size(max = 100)
                String nameEn,
        @Schema(description = "Nhóm kỹ năng", example = "GENERAL") @Size(max = 50)
                String skillGroup,
        @Schema(description = "Thang điểm", example = "0-100") @Size(max = 50) String scale,
        @Schema(description = "Mô tả") String description,
        @Schema(description = "Đang hoạt động (null = giữ nguyên khi sửa, mặc định true khi tạo)")
                Boolean active) {}
