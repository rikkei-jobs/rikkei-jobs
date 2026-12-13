package com.rikkei.jobs.company.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * Public-safe summary of an ACTIVE company whose profile name matches the job's {@code
 * companyName}. Sensitive internal fields (taxCode, createdBy, logoPublicId, version, status) are
 * strictly excluded.
 */
@Schema(description = "Thông tin công khai của doanh nghiệp đang hoạt động")
public record PublicCompanySummaryDto(
        @Schema(description = "ID doanh nghiệp", example = "10") Long id,
        @Schema(description = "Tên doanh nghiệp", example = "Công ty Cổ phần Công nghệ Nam Phương")
                String name,
        @Schema(description = "URL logo công khai", nullable = true) String logoUrl,
        @Schema(description = "Lĩnh vực hoạt động", example = "Công nghệ thông tin")
                String industry,
        @Schema(description = "Quy mô nhân sự", example = "51-200") String size,
        @Schema(description = "Tỉnh/Thành phố", example = "Hà Nội") String city,
        @Schema(description = "Địa chỉ trụ sở") String address,
        @Schema(description = "Địa chỉ website") String website,
        @Schema(description = "Mô tả giới thiệu doanh nghiệp") String description) {}
