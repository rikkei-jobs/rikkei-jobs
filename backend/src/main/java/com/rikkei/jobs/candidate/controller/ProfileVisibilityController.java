package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.ProfileReviewResponse;
import com.rikkei.jobs.candidate.dto.ProfileVisibilityResponse;
import com.rikkei.jobs.candidate.dto.PublishProfileRequest;
import com.rikkei.jobs.candidate.service.ProfileVisibilityService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.dto.PageResponse;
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
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** HS-05 candidate-side publication controls. */
@Tag(name = "Candidate Profile Visibility", description = "Công khai hồ sơ và lịch sử duyệt")
@RestController
@RequestMapping("/api/v1/profiles/me")
public class ProfileVisibilityController {

    private final ProfileVisibilityService visibilityService;

    public ProfileVisibilityController(ProfileVisibilityService visibilityService) {
        this.visibilityService = visibilityService;
    }

    @Operation(
            summary = "Trạng thái công khai hồ sơ",
            description =
                    "Hồ sơ chỉ hiển thị với nhà tuyển dụng khi ứng viên đồng ý công khai và cán bộ"
                            + " đã duyệt.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Trạng thái hiện tại",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                ProfileVisibilityResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping("/visibility")
    public ProfileVisibilityResponse state(@AuthenticationPrincipal UserPrincipal user) {
        return visibilityService.currentState(user.getId());
    }

    @Operation(
            summary = "Gửi duyệt công khai hồ sơ",
            description =
                    "Chuyển PRIVATE hoặc REJECTED sang PENDING. Thiếu đồng ý trả 400; hồ sơ đang"
                            + " PENDING hoặc PUBLIC trả 409.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Đã gửi duyệt",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                ProfileVisibilityResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Chưa đồng ý điều khoản: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description =
                                "Trạng thái hiện tại không cho phép gửi duyệt:"
                                        + " INVALID_VISIBILITY_TRANSITION",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping("/publish")
    public ProfileVisibilityResponse publish(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody PublishProfileRequest request) {
        return visibilityService.submit(user.getId(), request.consent());
    }

    @Operation(
            summary = "Rút công khai hồ sơ",
            description =
                    "Chuyển PENDING hoặc PUBLIC về PRIVATE, có hiệu lực ngay. Trạng thái khác trả"
                            + " 409.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Đã rút công khai",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                ProfileVisibilityResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description =
                                "Trạng thái hiện tại không cho phép rút:"
                                        + " INVALID_VISIBILITY_TRANSITION",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping("/withdraw")
    public ProfileVisibilityResponse withdraw(@AuthenticationPrincipal UserPrincipal user) {
        return visibilityService.withdraw(user.getId());
    }

    @Operation(
            summary = "Lịch sử duyệt hồ sơ",
            description =
                    "Mỗi lần chuyển trạng thái kèm người thực hiện và thời điểm. Phân trang từ 1, mặc định 20, tối đa 100.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Lịch sử duyệt",
                        content = @Content(schema = @Schema(implementation = PageResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Phân trang hoặc sắp xếp không hợp lệ",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping("/review-history")
    public PageResponse<ProfileReviewResponse> history(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            @Parameter(description = "createdAt,asc hoặc createdAt,desc")
                    @RequestParam(defaultValue = "createdAt,desc")
                    String sort) {
        return visibilityService.history(user.getId(), page, size, sort);
    }
}
