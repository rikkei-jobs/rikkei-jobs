package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.ChangeLogResponse;
import com.rikkei.jobs.candidate.service.AdminGovernanceService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.dto.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.OffsetDateTime;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** NT-12: ADMIN-only audit trail query over reason-bearing edits. */
@Tag(name = "Admin Change Logs", description = "Nhật ký thay đổi của ADMIN (NT-12)")
@RestController
@RequestMapping("/api/v1/admin/change-logs")
public class AdminChangeLogController {

    private final AdminGovernanceService adminGovernanceService;

    public AdminChangeLogController(AdminGovernanceService adminGovernanceService) {
        this.adminGovernanceService = adminGovernanceService;
    }

    @Operation(
            summary = "Nhật ký thay đổi (lọc theo entity và khoảng thời gian)",
            description =
                    "entity: PROFILE|EVIDENCE|DATA_REPORT; from/to là ISO-8601. Mới nhất trước,"
                            + " phân trang 1-based.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách dòng nhật ký đã phân trang"),
                @ApiResponse(
                        responseCode = "400",
                        description = "Khoảng thời gian không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền ADMIN hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping
    public PageResponse<ChangeLogResponse> listChangeLogs(
            @RequestParam(required = false) String entity,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
                    OffsetDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
                    OffsetDateTime to,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size) {
        return adminGovernanceService.listChangeLogs(entity, from, to, page, size);
    }
}
