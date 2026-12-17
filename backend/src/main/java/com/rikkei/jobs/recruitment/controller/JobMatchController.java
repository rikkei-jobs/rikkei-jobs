package com.rikkei.jobs.recruitment.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.JobMatchResponse;
import com.rikkei.jobs.recruitment.service.JobMatchService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST endpoints for DN-06 candidate-to-JD verified skill match scoring ({@code 70/30} formula and
 * {@code belowMinimum} flag).
 */
@RestController
@RequestMapping("/api/v1/jobs")
@SecurityRequirement(name = "bearerAuth")
@Tag(
        name = "Job Matching",
        description = "Phân tích điểm khớp kỹ năng đã xác thực giữa ứng viên và JD (DN-06)")
public class JobMatchController {

    private final JobMatchService jobMatchService;

    public JobMatchController(JobMatchService jobMatchService) {
        this.jobMatchService = jobMatchService;
    }

    @GetMapping("/{id}/match/me")
    @PreAuthorize("hasRole('CANDIDATE')")
    @Operation(
            summary = "Ứng viên xem điểm khớp kỹ năng của bản thân với một JD đang mở",
            description =
                    "Tính điểm khớp 0-100 theo công thức 70/30 từ verified_score (bỏ qua điểm tự khai)"
                            + " cho JD APPROVED còn hạn của doanh nghiệp không bị khóa.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Tính điểm khớp kỹ năng thành công",
                content = @Content(schema = @Schema(implementation = JobMatchResponse.class))),
        @ApiResponse(
                responseCode = "400",
                description = "ID tin tuyển dụng không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Chỉ dành cho vai trò CANDIDATE hoặc cần đổi mật khẩu: FORBIDDEN,"
                                + " MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description =
                        "JD không tồn tại, chưa duyệt, đã hết hạn hoặc doanh nghiệp bị khóa: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public JobMatchResponse getMyJobMatch(
            @PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        return jobMatchService.getCandidateMatch(id, principal);
    }

    @GetMapping("/{id}/match/{userId}")
    @PreAuthorize("hasAnyRole('HR', 'STAFF')")
    @Operation(
            summary = "HR (sở hữu JD) hoặc STAFF xem điểm khớp kỹ năng của một ứng viên với JD",
            description =
                    "HR chỉ xem được ứng viên đã nộp đơn vào JD hoặc có hồ sơ công khai (HS-05)"
                            + " cho JD thuộc doanh nghiệp của mình; STAFF xem được mọi JD và ứng"
                            + " viên hợp lệ.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Tính điểm khớp kỹ năng thành công",
                content = @Content(schema = @Schema(implementation = JobMatchResponse.class))),
        @ApiResponse(
                responseCode = "400",
                description = "ID tin tuyển dụng hoặc ID ứng viên không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Chỉ dành cho vai trò HR / STAFF hoặc cần đổi mật khẩu: FORBIDDEN,"
                                + " MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description =
                        "JD hoặc hồ sơ ứng viên không tồn tại, không thuộc quyền truy cập hoặc chưa"
                                + " công khai: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public JobMatchResponse getCandidateJobMatch(
            @PathVariable Long id,
            @PathVariable Long userId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return jobMatchService.getCandidateMatchForViewer(id, userId, principal);
    }
}
