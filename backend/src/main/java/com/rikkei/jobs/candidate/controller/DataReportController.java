package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.CreateDataReportRequest;
import com.rikkei.jobs.candidate.dto.DataReportResponse;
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
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** NT-12: candidate-owned data-wrongness reports over their own evidences. */
@Tag(
        name = "Candidate Data Reports",
        description = "Ứng viên báo bằng chứng sai và xem kết quả xử lý (NT-12)")
@RestController
@RequestMapping("/api/v1/me/data-reports")
public class DataReportController {

    private final DataReportService dataReportService;

    public DataReportController(DataReportService dataReportService) {
        this.dataReportService = dataReportService;
    }

    @Operation(
            summary = "Báo một bằng chứng sai dữ liệu",
            description =
                    "Chỉ báo được bằng chứng của chính mình; bằng chứng người khác trả 404 NOT_FOUND.",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Báo cáo vừa tạo (OPEN)",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                DataReportResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy bằng chứng của bạn: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping
    public ResponseEntity<DataReportResponse> createReport(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody CreateDataReportRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(dataReportService.createReport(user.getId(), request));
    }

    @Operation(
            summary = "Danh sách báo cáo của tôi kèm kết quả xử lý",
            description = "Ứng viên xem trạng thái và nội dung xử lý của từng báo cáo đã gửi.",
            responses = {
                @ApiResponse(responseCode = "200", description = "Danh sách báo cáo đã phân trang"),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping
    public PageResponse<DataReportResponse> listMine(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size) {
        return dataReportService.listMine(user.getId(), page, size);
    }
}
