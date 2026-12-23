package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.AdminProfileRequest;
import com.rikkei.jobs.candidate.dto.CandidateProfileResponse;
import com.rikkei.jobs.candidate.service.AdminGovernanceService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** NT-12: ADMIN-only reason-bearing correction of a candidate profile. */
@Tag(name = "Admin Profiles", description = "ADMIN sửa hồ sơ ứng viên kèm lý do (NT-12)")
@RestController
@RequestMapping("/api/v1/admin/profiles")
public class AdminProfileController {

    private final AdminGovernanceService adminGovernanceService;

    public AdminProfileController(AdminGovernanceService adminGovernanceService) {
        this.adminGovernanceService = adminGovernanceService;
    }

    @Operation(
            summary = "Sửa hồ sơ ứng viên (bắt buộc lý do)",
            description =
                    "Thiếu reason trả 400 VALIDATION_ERROR; mỗi trường thay đổi ghi một dòng"
                            + " change_logs với giá trị cũ/mới và lý do.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Hồ sơ sau khi sửa",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                CandidateProfileResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Thiếu lý do hoặc dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền ADMIN hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy hồ sơ ứng viên: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{userId}")
    public CandidateProfileResponse updateProfile(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long userId,
            @Valid @RequestBody AdminProfileRequest request) {
        return adminGovernanceService.updateProfile(userId, request, user.getId());
    }
}
