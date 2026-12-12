package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.PendingProfileReviewResponse;
import com.rikkei.jobs.candidate.dto.ProfileVisibilityResponse;
import com.rikkei.jobs.candidate.dto.RejectProfileRequest;
import com.rikkei.jobs.candidate.service.ProfileReviewQueueService;
import com.rikkei.jobs.candidate.service.ProfileVisibilityService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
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
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * HS-05 staff review endpoints. The staff screen itself ships with HS-06; these endpoints exist so
 * the workflow can be exercised and tested end to end.
 */
@Tag(name = "Staff Profile Reviews", description = "Cán bộ duyệt công khai hồ sơ ứng viên")
@RestController
@RequestMapping("/api/v1/staff")
public class ProfileReviewController {

    private final ProfileReviewQueueService queueService;
    private final ProfileVisibilityService visibilityService;

    public ProfileReviewController(
            ProfileReviewQueueService queueService, ProfileVisibilityService visibilityService) {
        this.queueService = queueService;
        this.visibilityService = visibilityService;
    }

    @Operation(
            summary = "Danh sách hồ sơ chờ duyệt",
            description =
                    "Chỉ hỗ trợ status=PENDING; cũ nhất trước. Phân trang từ 1, mặc định 20, tối đa 100.",
            responses = {
                @ApiResponse(responseCode = "200", description = "Hồ sơ đang chờ duyệt"),
                @ApiResponse(
                        responseCode = "400",
                        description = "Trạng thái không hỗ trợ: VALIDATION_ERROR",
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
    @GetMapping("/profile-reviews")
    public PageResponse<PendingProfileReviewResponse> pending(
            @Parameter(description = "Chỉ hỗ trợ PENDING") @RequestParam(defaultValue = "PENDING")
                    String status,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            @Parameter(description = "submittedAt,asc hoặc submittedAt,desc")
                    @RequestParam(defaultValue = "submittedAt,asc")
                    String sort) {
        if (!"PENDING".equalsIgnoreCase(status)) {
            throw new ValidationException("Chỉ hỗ trợ trạng thái PENDING");
        }
        return queueService.pending(page, size, sort);
    }

    @Operation(
            summary = "Duyệt công khai hồ sơ",
            description = "Chỉ hồ sơ PENDING được duyệt; trạng thái khác trả 409.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Hồ sơ đã công khai",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                ProfileVisibilityResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Mã người dùng không hợp lệ: VALIDATION_ERROR",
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
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy hồ sơ: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description =
                                "Hồ sơ không ở trạng thái chờ duyệt:"
                                        + " INVALID_VISIBILITY_TRANSITION",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('STAFF')")
    @PostMapping("/profiles/{userId}/approve")
    public ProfileVisibilityResponse approve(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long userId) {
        return visibilityService.approve(user.getId(), userId);
    }

    @Operation(
            summary = "Từ chối công khai hồ sơ",
            description =
                    "Bắt buộc có lý do; chỉ hồ sơ PENDING được từ chối, trạng thái khác trả 409.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Hồ sơ bị trả lại kèm lý do",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                ProfileVisibilityResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Thiếu lý do từ chối: VALIDATION_ERROR",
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
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy hồ sơ: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description =
                                "Hồ sơ không ở trạng thái chờ duyệt:"
                                        + " INVALID_VISIBILITY_TRANSITION",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('STAFF')")
    @PostMapping("/profiles/{userId}/reject")
    public ProfileVisibilityResponse reject(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long userId,
            @Valid @RequestBody RejectProfileRequest request) {
        return visibilityService.reject(user.getId(), userId, request.reason());
    }
}
