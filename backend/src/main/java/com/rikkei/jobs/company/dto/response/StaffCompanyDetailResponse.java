package com.rikkei.jobs.company.dto.response;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Chi tiết doanh nghiệp kèm danh sách tài khoản HR cho cán bộ")
public record StaffCompanyDetailResponse(
        @Schema(description = "Thông tin doanh nghiệp kèm số lượng HR và JD")
                CompanyResponse company,
        @Schema(description = "Danh sách tài khoản HR thuộc doanh nghiệp")
                List<HrAccountDetailResponse> hrAccounts) {

    public StaffCompanyDetailResponse {
        hrAccounts = hrAccounts == null ? List.of() : List.copyOf(hrAccounts);
    }
}
