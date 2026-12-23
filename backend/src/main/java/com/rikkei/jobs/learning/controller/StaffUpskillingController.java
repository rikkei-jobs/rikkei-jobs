package com.rikkei.jobs.learning.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.learning.dto.LearningPathResponse;
import com.rikkei.jobs.learning.dto.StaffUpskillingCandidateDto;
import com.rikkei.jobs.learning.dto.StaffUpskillingSummaryDto;
import com.rikkei.jobs.learning.model.EnrollmentStatus;
import com.rikkei.jobs.learning.service.StaffUpskillingExcelExporter;
import com.rikkei.jobs.learning.service.StaffUpskillingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * DT-04 endpoints: STAFF-only monitoring of supplementary training by class/course, cohort summary,
 * Excel export of the filtered rows, and one candidate's DT-03 learning path.
 */
@Tag(
        name = "Staff Upskilling",
        description = "Cán bộ theo dõi đào tạo bổ sung theo lớp, khoá (DT-04)")
@RestController
@RequestMapping("/api/v1/staff/upskilling")
public class StaffUpskillingController {

    private static final MediaType XLSX_MEDIA_TYPE =
            MediaType.parseMediaType(
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    private static final String EXPORT_FILENAME = "dao-tao-bo-sung.xlsx";

    private final StaffUpskillingService upskillingService;
    private final StaffUpskillingExcelExporter excelExporter;

    public StaffUpskillingController(
            StaffUpskillingService upskillingService, StaffUpskillingExcelExporter excelExporter) {
        this.upskillingService = upskillingService;
        this.excelExporter = excelExporter;
    }

    @Operation(
            summary = "Danh sách theo dõi đào tạo bổ sung theo lớp, khoá",
            description =
                    "Mỗi dòng là một ứng viên kèm mục tiêu DT-01, kỹ năng còn thiếu, mức sẵn sàng và"
                            + " các khoá bổ sung DT-02 đã ghi danh. Lọc theo lớp (classCode), khoá"
                            + " (courseName), trạng thái enrollment (status) và kỹ năng còn thiếu"
                            + " (skillId). Phân trang 1-based, size tối đa 100.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách ứng viên đã lọc và phân trang"),
                @ApiResponse(
                        responseCode = "400",
                        description = "Tham số không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền STAFF hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('STAFF')")
    @GetMapping
    public PageResponse<StaffUpskillingCandidateDto> list(
            @RequestParam(required = false) String courseName,
            @RequestParam(required = false) String classCode,
            @RequestParam(required = false) EnrollmentStatus status,
            @RequestParam(required = false) Integer skillId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size) {
        return upskillingService.listUpskilling(courseName, classCode, status, skillId, page, size);
    }

    @Operation(
            summary = "Số liệu tổng hợp đào tạo bổ sung",
            description =
                    "Tổng số ứng viên trong tệp theo dõi, số đang học, số đã hoàn thành ít nhất một"
                            + " khoá bổ sung và top 5 kỹ năng còn thiếu nhiều nhất. Tuỳ chọn lọc theo"
                            + " lớp/khoá để khớp với bảng đang xem.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Số liệu tổng hợp của tệp theo dõi"),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền STAFF hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('STAFF')")
    @GetMapping("/summary")
    public StaffUpskillingSummaryDto summary(
            @RequestParam(required = false) String courseName,
            @RequestParam(required = false) String classCode) {
        return upskillingService.summarize(courseName, classCode);
    }

    @Operation(
            summary = "Xuất Excel danh sách đào tạo bổ sung",
            description =
                    "File .xlsx gồm đúng các ứng viên khớp bộ lọc lớp/khoá/trạng thái/kỹ năng đang"
                            + " áp dụng trên màn hình (không phân trang).",
            responses = {
                @ApiResponse(responseCode = "200", description = "File dao-tao-bo-sung.xlsx"),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền STAFF hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('STAFF')")
    @GetMapping("/export")
    public ResponseEntity<byte[]> export(
            @RequestParam(required = false) String courseName,
            @RequestParam(required = false) String classCode,
            @RequestParam(required = false) EnrollmentStatus status,
            @RequestParam(required = false) Integer skillId) {
        List<StaffUpskillingCandidateDto> rows =
                upskillingService.listAllForExport(courseName, classCode, status, skillId);
        byte[] content = excelExporter.export(rows);
        return ResponseEntity.status(HttpStatus.OK)
                .contentType(XLSX_MEDIA_TYPE)
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + EXPORT_FILENAME + "\"")
                .contentLength(content.length)
                .body(content);
    }

    @Operation(
            summary = "Lộ trình học bổ sung của một ứng viên (DT-03)",
            description =
                    "Xem chi tiết dòng đã chọn: lộ trình ACTIVE kèm các bước theo thứ tự, trạng thái"
                            + " từng bước và mức sẵn sàng hiện tại. Ứng viên chưa có lộ trình trả về"
                            + " 404 NOT_FOUND.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Lộ trình đang hoạt động của ứng viên",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                LearningPathResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền STAFF hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Ứng viên chưa có lộ trình học bổ sung: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('STAFF')")
    @GetMapping("/{candidateId}/learning-path")
    public LearningPathResponse learningPath(@PathVariable long candidateId) {
        return upskillingService.getCandidateLearningPath(candidateId);
    }
}
