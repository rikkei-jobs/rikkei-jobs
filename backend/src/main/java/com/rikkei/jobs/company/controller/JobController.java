package com.rikkei.jobs.company.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.company.dto.JobDetailDto;
import com.rikkei.jobs.company.service.JobQueryService;
import com.rikkei.jobs.company.service.JobViewRecorder;
import com.rikkei.jobs.identity.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Authenticated-any read endpoint for published (APPROVED and non-expired) job descriptions. Any
 * future endpoint exposing draft or company-specific JDs MUST enforce {@code OwnershipGuard}.
 */
@Tag(name = "Job Description", description = "Chi tiết JD đang tuyển dụng và kỹ năng yêu cầu")
@RestController
@RequestMapping("/api/v1/jobs")
public class JobController {

    private final JobQueryService jobQueryService;

    private final JobViewRecorder jobViewRecorder;

    public JobController(JobQueryService jobQueryService, JobViewRecorder jobViewRecorder) {
        this.jobViewRecorder = jobViewRecorder;
        this.jobQueryService = jobQueryService;
    }

    @Operation(
            summary = "Chi tiết một JD",
            description =
                    "Trả về JD có trạng thái APPROVED và còn hạn cho mọi vai trò đã đăng nhập;"
                            + " riêng HR thuộc đúng doanh nghiệp sở hữu JD có thể xem tất cả trạng"
                            + " thái (DRAFT, PENDING, APPROVED, REJECTED, CLOSED, EXPIRED) kèm"
                            + " rejectionReason và createdBy.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Chi tiết JD và kỹ năng yêu cầu",
                        content = @Content(schema = @Schema(implementation = JobDetailDto.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Yêu cầu đổi mật khẩu trước khi tiếp tục: MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description =
                                "JD không tồn tại, chưa duyệt, đã hết hạn hoặc không thuộc doanh nghiệp của HR: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/{jobId}")
    public JobDetailDto jobDetail(
            @PathVariable Long jobId, @AuthenticationPrincipal UserPrincipal principal) {
        JobDetailDto detail = jobQueryService.getJobDetail(jobId, principal);
        // A candidate opening the in-app JD counts as a view (DN-04, read by UT-05).
        if (OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_CANDIDATE)) {
            jobViewRecorder.record(jobId, principal.getId());
        }
        return detail;
    }
}
