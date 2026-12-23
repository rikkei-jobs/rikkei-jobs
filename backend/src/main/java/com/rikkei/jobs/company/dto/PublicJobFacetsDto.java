package com.rikkei.jobs.company.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

/** Aggregated open-job counts and location/skill facets for public job search. */
@Schema(description = "Thống kê tổng hợp các việc làm công khai đang tuyển dụng")
public record PublicJobFacetsDto(
        @Schema(description = "Tổng số việc làm đang tuyển dụng", example = "10")
                long totalOpenJobs,
        @Schema(description = "Số việc làm sắp hết hạn trong 7 ngày tới", example = "0")
                long closingSoonCount,
        @Schema(description = "Số lượng việc làm theo địa điểm") List<LocationFacetDto> locations,
        @Schema(description = "Số lượng việc làm theo mã kỹ năng") List<SkillFacetDto> skills,
        @Schema(description = "Số lượng việc làm theo vị trí") List<ValueFacetDto> positions,
        @Schema(description = "Số lượng việc làm theo cấp độ") List<ValueFacetDto> levels,
        @Schema(description = "Số lượng việc làm theo loại tin") List<ValueFacetDto> types) {

    public PublicJobFacetsDto {
        locations = locations == null ? List.of() : List.copyOf(locations);
        skills = skills == null ? List.of() : List.copyOf(skills);
        positions = positions == null ? List.of() : List.copyOf(positions);
        levels = levels == null ? List.of() : List.copyOf(levels);
        types = types == null ? List.of() : List.copyOf(types);
    }

    @Schema(description = "Số lượng việc làm theo một giá trị lọc")
    public record ValueFacetDto(
            @Schema(description = "Giá trị", example = "JUNIOR") String value,
            @Schema(description = "Số lượng việc làm", example = "3") long jobCount) {}

    @Schema(description = "Số lượng việc làm theo địa điểm")
    public record LocationFacetDto(
            @Schema(description = "Địa điểm", example = "Hà Nội") String location,
            @Schema(description = "Số lượng việc làm", example = "5") long jobCount) {}

    @Schema(description = "Số lượng việc làm theo kỹ năng")
    public record SkillFacetDto(
            @Schema(description = "Mã kỹ năng", example = "JAVA") String skillCode,
            @Schema(description = "Tên kỹ năng", example = "Lập trình Java") String skillName,
            @Schema(description = "Nhóm kỹ năng", example = "BACKEND") String skillGroup,
            @Schema(description = "Số lượng việc làm", example = "7") long jobCount) {}
}
