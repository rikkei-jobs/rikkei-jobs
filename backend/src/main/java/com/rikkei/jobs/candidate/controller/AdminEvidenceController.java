package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.AdminEvidenceRequest;
import com.rikkei.jobs.candidate.dto.AdminEvidenceResponse;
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

/** NT-12: ADMIN-only reason-bearing correction of one evidence. */
@Tag(name = "Admin Evidences", description = "ADMIN sửa bằng chứng kèm lý do (NT-12)")
@RestController
@RequestMapping("/api/v1/admin/evidences")
public class AdminEvidenceController {

    private final AdminGovernanceService adminGovernanceService;

    public AdminEvidenceController(AdminGovernanceService adminGovernanceService) {
        this.adminGovernanceService = adminGovernanceService;
    }

    @Operation(
            summary = "Sửa bằng chứng (bắt buộc lý do)",
            description =
                    "Thiếu reason trả 400 VALIDATION_ERROR; mỗi trường thay đổi ghi một dòng"
                            + " change_logs với giá trị cũ/mới và lý do, đồng thời tính lại điểm kỹ năng.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Bằng chứng sau khi sửa",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                AdminEvidenceResponse.class))),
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
                        description = "Không tìm thấy bằng chứng: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}")
    public AdminEvidenceResponse updateEvidence(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @Valid @RequestBody AdminEvidenceRequest request) {
        return adminGovernanceService.updateEvidence(id, request, user.getId());
    }
}
