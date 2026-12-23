package com.rikkei.jobs.assessment.dto;

import com.rikkei.jobs.assessment.model.Skill;
import io.swagger.v3.oas.annotations.media.Schema;

/** NT-12: full admin view of a catalogue skill, including inactive ones. */
@Schema(description = "Kỹ năng trong trang quản trị (NT-12)")
public record AdminSkillResponse(
        @Schema(description = "ID kỹ năng", example = "21") Integer id,
        @Schema(description = "Mã kỹ năng", example = "JAVA") String code,
        @Schema(description = "Tên tiếng Việt", example = "Lập trình Java") String nameVi,
        @Schema(description = "Tên tiếng Anh", example = "Java Programming") String nameEn,
        @Schema(description = "Nhóm kỹ năng", example = "PROGRAMMING") String skillGroup,
        @Schema(description = "Thang điểm", example = "0-100") String scale,
        @Schema(description = "Mô tả") String description,
        @Schema(description = "Đang hoạt động", example = "true") boolean active) {

    public static AdminSkillResponse from(Skill skill) {
        return new AdminSkillResponse(
                skill.getId(),
                skill.getCode(),
                skill.getNameVi(),
                skill.getNameEn(),
                skill.getSkillGroup(),
                skill.getScale(),
                skill.getDescription(),
                skill.isActive());
    }
}
