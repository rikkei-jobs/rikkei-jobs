package com.rikkei.jobs.company.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.company.dto.CompanyActionDto;
import com.rikkei.jobs.company.dto.JobDetailDto;
import com.rikkei.jobs.company.dto.StaffJobItemDto;
import com.rikkei.jobs.company.dto.request.ModerationReasonRequest;
import com.rikkei.jobs.company.service.JobModerationService;
import com.rikkei.jobs.identity.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/staff")
@Tag(name = "Staff JD Moderation", description = "Duyệt JD và khóa doanh nghiệp (DN-07)")
@SecurityRequirement(name = "bearerAuth")
@PreAuthorize("hasRole('STAFF')")
@ApiResponse(
        responseCode = "401",
        description = "Chưa xác thực: UNAUTHORIZED",
        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
@ApiResponse(
        responseCode = "403",
        description = "Không có quyền cán bộ (STAFF): FORBIDDEN, MUST_CHANGE_PASSWORD",
        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
public class StaffJobModerationController {

    private final JobModerationService moderationService;

    public StaffJobModerationController(JobModerationService moderationService) {
        this.moderationService = moderationService;
    }

    @Operation(summary = "Hàng chờ duyệt JD, mặc định trạng thái PENDING")
    @GetMapping("/jobs")
    public PageResponse<StaffJobItemDto> listJobs(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long companyId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size) {
        return moderationService.listJobs(status, companyId, page, size);
    }

    @Operation(summary = "Chi tiết JD ở mọi trạng thái để xét duyệt")
    @GetMapping("/jobs/{jobId}")
    public JobDetailDto getJob(@PathVariable Long jobId) {
        return moderationService.getJob(jobId);
    }

    @Operation(summary = "Duyệt JD đang chờ (409 nếu không ở trạng thái PENDING)")
    @PostMapping("/jobs/{jobId}/approve")
    public JobDetailDto approve(
            @PathVariable Long jobId, @AuthenticationPrincipal UserPrincipal staff) {
        return moderationService.approve(jobId, staff.getId());
    }

    @Operation(summary = "Trả lại JD kèm lý do bắt buộc")
    @PostMapping("/jobs/{jobId}/reject")
    public JobDetailDto reject(
            @PathVariable Long jobId,
            @Valid @RequestBody ModerationReasonRequest request,
            @AuthenticationPrincipal UserPrincipal staff) {
        return moderationService.reject(jobId, staff.getId(), request.reason());
    }

    @Operation(summary = "Đóng JD đã duyệt")
    @PostMapping("/jobs/{jobId}/close")
    public JobDetailDto close(@PathVariable Long jobId) {
        return moderationService.close(jobId);
    }

    @Operation(summary = "Khóa doanh nghiệp: HR không đăng nhập được, JD bị ẩn")
    @PostMapping("/companies/{companyId}/lock")
    public ResponseEntity<Void> lockCompany(
            @PathVariable Long companyId,
            @Valid @RequestBody ModerationReasonRequest request,
            @AuthenticationPrincipal UserPrincipal staff) {
        moderationService.lockCompany(companyId, staff.getId(), request.reason());
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Mở khóa doanh nghiệp")
    @PostMapping("/companies/{companyId}/unlock")
    public ResponseEntity<Void> unlockCompany(
            @PathVariable Long companyId, @AuthenticationPrincipal UserPrincipal staff) {
        moderationService.unlockCompany(companyId, staff.getId());
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Lịch sử thao tác của cán bộ với doanh nghiệp")
    @GetMapping("/companies/{companyId}/history")
    public PageResponse<CompanyActionDto> history(
            @PathVariable Long companyId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size) {
        return moderationService.history(companyId, page, size);
    }
}
