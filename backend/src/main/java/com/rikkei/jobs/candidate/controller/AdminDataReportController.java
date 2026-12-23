package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.DataReportResponse;
import com.rikkei.jobs.candidate.dto.ResolveDataReportRequest;
import com.rikkei.jobs.candidate.model.DataReportStatus;
import com.rikkei.jobs.candidate.service.DataReportService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.dto.PageResponse;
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
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** NT-12: ADMIN queue for candidate data-wrongness reports. */
@Tag(name = "Admin Data Reports", description = "ADMIN xử lý báo dữ liệu sai (NT-12)")
@RestController
@RequestMapping("/api/v1/admin/data-reports")
public class AdminDataReportController {

    private static final String FORBIDDEN_DOC =
            "Không có quyền ADMIN hoặc yêu cầu đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD";

    private final DataReportService dataReportService;

    public AdminDataReportController(DataReportService dataReportService) {
        this.dataReportService = dataReportService;
    }

    @Operation(
            summary = "Danh sách báo cáo dữ liệu sai",
            description =
                    "Lọc theo status OPEN|RESOLVED|REJECTED (bỏ trống = tất cả), mới nhất trước.",
            responses = {
                @ApiResponse(responseCode = "200", description = "Danh sách báo cáo đã phân trang"),
                @ApiResponse(
                        responseCode = "403",
                        description = FORBIDDEN_DOC,
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping
    public PageResponse<DataReportResponse> listReports(
            @RequestParam(required = false) DataReportStatus status,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size) {
        return dataReportService.listForAdmin(status, page, size);
    }

    @Operation(
            summary = "Xử lý một báo cáo",
            description =
                    "Chỉ xử lý được báo cáo OPEN; đã xử lý trả 409 DATA_REPORT_ALREADY_RESOLVED."
                            + " Nội dung xử lý được ghi vào change_logs.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Báo cáo sau xử lý",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                DataReportResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description =
                                "Thiếu nội dung xử lý hoặc trạng thái không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = FORBIDDEN_DOC,
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy báo cáo: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description = "Báo cáo đã được xử lý: DATA_REPORT_ALREADY_RESOLVED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}")
    public DataReportResponse resolveReport(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @Valid @RequestBody ResolveDataReportRequest request) {
        return dataReportService.resolveReport(id, request, user.getId());
    }
}
