package com.rikkei.jobs.recruitment.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportResponse;
import com.rikkei.jobs.recruitment.service.RecruitmentReportService;
import com.rikkei.jobs.recruitment.service.RecruitmentReportService.ExcelExportPayload;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST Controller exposing recruitment effectiveness analytics and Excel workbook export (UT-05).
 */
@RestController
@RequestMapping("/api/v1/reports/recruitment")
@Tag(
        name = "Recruitment - Reports",
        description =
                "Báo cáo hiệu quả tuyển dụng (lượt xem, ứng tuyển, phỏng vấn, offer, nhận việc)"
                        + " và xuất Excel (.xlsx) cho HR/Cán bộ (UT-05)")
public class RecruitmentReportController {

    private static final MediaType XLSX_MEDIA_TYPE =
            MediaType.parseMediaType(
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

    private final RecruitmentReportService recruitmentReportService;

    public RecruitmentReportController(RecruitmentReportService recruitmentReportService) {
        this.recruitmentReportService = recruitmentReportService;
    }

    @Operation(
            summary = "Lấy báo cáo hiệu quả tuyển dụng theo kỳ (UT-05)",
            description =
                    "Tổng hợp lượt xem JD, lượt ứng tuyển, số vào phỏng vấn, offer, nhận việc và"
                            + " tỷ lệ chuyển đổi theo tổng, phễu, theo ngày, theo JD và theo doanh"
                            + " nghiệp. HR luôn chỉ xem công ty mình (bỏ qua companyId); STAFF xem"
                            + " toàn bộ và lọc được theo khóa học.",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Dữ liệu báo cáo hiệu quả tuyển dụng",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                RecruitmentReportResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Khoảng ngày hoặc tham số lọc không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền HR/STAFF hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping
    @PreAuthorize("hasAnyRole('HR', 'STAFF')")
    public ResponseEntity<RecruitmentReportResponse> getRecruitmentReport(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
                    LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
                    LocalDate to,
            @RequestParam(required = false) Long companyId,
            @RequestParam(required = false) Long jobId,
            @RequestParam(required = false) String courseName,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(
                recruitmentReportService.getRecruitmentReport(
                        from, to, companyId, jobId, courseName, principal));
    }

    @Operation(
            summary = "Xuất báo cáo tuyển dụng ra file Excel .xlsx (UT-05)",
            description =
                    "Xuất tệp .xlsx gồm 3 sheet: Tổng quan, Theo JD, Theo doanh nghiệp với số"
                            + " liệu khớp bộ lọc hiện tại.",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Tệp Excel .xlsx báo cáo tuyển dụng",
                        content =
                                @Content(
                                        mediaType =
                                                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                                        schema = @Schema(type = "string", format = "binary"))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Khoảng ngày hoặc tham số lọc không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền HR/STAFF hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/export")
    @PreAuthorize("hasAnyRole('HR', 'STAFF')")
    public ResponseEntity<byte[]> exportRecruitmentReport(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
                    LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
                    LocalDate to,
            @RequestParam(required = false) Long companyId,
            @RequestParam(required = false) Long jobId,
            @RequestParam(required = false) String courseName,
            @AuthenticationPrincipal UserPrincipal principal) {
        ExcelExportPayload payload =
                recruitmentReportService.exportRecruitmentReport(
                        from, to, companyId, jobId, courseName, principal);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(XLSX_MEDIA_TYPE);
        headers.setContentDisposition(
                ContentDisposition.attachment()
                        .filename(payload.filename(), StandardCharsets.UTF_8)
                        .build());
        return ResponseEntity.ok().headers(headers).body(payload.bytes());
    }
}
