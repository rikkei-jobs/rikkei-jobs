package com.rikkei.jobs.assessment.controller;

import com.rikkei.jobs.assessment.dto.AdminTemplateRequest;
import com.rikkei.jobs.assessment.dto.response.EvaluationTemplateResponse;
import com.rikkei.jobs.assessment.service.AdminTemplateService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** NT-12: ADMIN-only CRUD for evaluation templates with criteria (DG-01 tables). */
@Tag(name = "Admin Evaluation Templates", description = "ADMIN quản lý mẫu phiếu đánh giá (NT-12)")
@RestController
@RequestMapping("/api/v1/admin/evaluation-templates")
public class AdminTemplateController {

    private static final String FORBIDDEN_DOC =
            "Không có quyền ADMIN hoặc yêu cầu đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD";

    private final AdminTemplateService adminTemplateService;

    public AdminTemplateController(AdminTemplateService adminTemplateService) {
        this.adminTemplateService = adminTemplateService;
    }

    @Operation(
            summary = "Danh sách mẫu phiếu (kể cả inactive)",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách mẫu phiếu kèm tiêu chí"),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = FORBIDDEN_DOC,
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping
    public List<EvaluationTemplateResponse> listTemplates() {
        return adminTemplateService.listTemplates();
    }

    @Operation(
            summary = "Chi tiết một mẫu phiếu",
            responses = {
                @ApiResponse(responseCode = "200", description = "Mẫu phiếu kèm tiêu chí"),
                @ApiResponse(
                        responseCode = "403",
                        description = FORBIDDEN_DOC,
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy mẫu phiếu: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/{id}")
    public EvaluationTemplateResponse getTemplate(@PathVariable Long id) {
        return adminTemplateService.getTemplate(id);
    }

    @Operation(
            summary = "Tạo mẫu phiếu kèm tiêu chí",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Mẫu phiếu vừa tạo",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                EvaluationTemplateResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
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
    @PostMapping
    public ResponseEntity<EvaluationTemplateResponse> createTemplate(
            @Valid @RequestBody AdminTemplateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(adminTemplateService.createTemplate(request));
    }

    @Operation(
            summary = "Sửa mẫu phiếu (thay toàn bộ tiêu chí)",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Mẫu phiếu sau khi sửa",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                EvaluationTemplateResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = FORBIDDEN_DOC,
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy mẫu phiếu: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}")
    public EvaluationTemplateResponse updateTemplate(
            @PathVariable Long id, @Valid @RequestBody AdminTemplateRequest request) {
        return adminTemplateService.updateTemplate(id, request);
    }

    @Operation(
            summary = "Xoá mẫu phiếu (kèm tiêu chí)",
            responses = {
                @ApiResponse(responseCode = "204", description = "Đã xoá mẫu phiếu"),
                @ApiResponse(
                        responseCode = "403",
                        description = FORBIDDEN_DOC,
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy mẫu phiếu: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteTemplate(@PathVariable Long id) {
        adminTemplateService.deleteTemplate(id);
        return ResponseEntity.noContent().build();
    }
}
