package com.rikkei.jobs.recruitment.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.recruitment.dto.RecruitmentPageResponse;
import com.rikkei.jobs.recruitment.dto.StaffApplicationSummaryResponse;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.service.RecruitmentProcessService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Staff-scoped read-only monitoring controller for all recruitment applications (UT-02). */
@RestController
@Validated
@RequestMapping("/api/v1/staff/applications")
@Tag(
        name = "Recruitment - Staff Monitoring",
        description = "Cán bộ theo dõi toàn bộ đơn ứng tuyển trên hệ thống (chỉ xem)")
public class StaffApplicationController {

    private final RecruitmentProcessService recruitmentProcessService;

    public StaffApplicationController(RecruitmentProcessService recruitmentProcessService) {
        this.recruitmentProcessService = recruitmentProcessService;
    }

    @Operation(
            summary = "Danh sách toàn bộ đơn ứng tuyển có bộ lọc (STAFF)",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(responseCode = "200", description = "Danh sách đơn ứng tuyển"),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = "Không có quyền STAFF: FORBIDDEN",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping
    @PreAuthorize("hasRole('STAFF')")
    public ResponseEntity<RecruitmentPageResponse<StaffApplicationSummaryResponse>>
            getStaffApplications(
                    @RequestParam(required = false) Long companyId,
                    @RequestParam(required = false) Long jobId,
                    @RequestParam(required = false) ApplicationStatus status,
                    @RequestParam(defaultValue = "0") @Min(0) int page,
                    @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return ResponseEntity.ok(
                recruitmentProcessService.getStaffApplications(
                        companyId, jobId, status, page, size));
    }
}
