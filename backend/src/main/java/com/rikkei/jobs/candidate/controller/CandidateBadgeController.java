package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.response.BadgeResponse;
import com.rikkei.jobs.candidate.service.CandidateBadgeService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** REST Controller for Candidate Profile Badges. */
@RestController
@RequestMapping("/api/v1/profiles")
@Tag(
        name = "Candidate Profile",
        description = "Các API xem thông tin hồ sơ và năng lực của ứng viên")
public class CandidateBadgeController {

    private final CandidateBadgeService candidateBadgeService;

    public CandidateBadgeController(CandidateBadgeService candidateBadgeService) {
        this.candidateBadgeService = candidateBadgeService;
    }

    @Operation(
            summary = "Lấy danh sách huy hiệu của ứng viên",
            description =
                    "Ứng viên (CANDIDATE) xem huy hiệu của chính mình hoặc nhà tuyển dụng (HR)"
                            + " xem huy hiệu của ứng viên khi hồ sơ công khai (is_public = true"
                            + " và visibility = PUBLIC). Trường hợp khác trả về 404 NOT_FOUND.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Lấy danh sách huy hiệu thành công",
                        content =
                                @Content(
                                        array =
                                                @ArraySchema(
                                                        schema =
                                                                @Schema(
                                                                        implementation =
                                                                                BadgeResponse
                                                                                        .class)))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Tham số userId không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE/HR hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Hồ sơ ứng viên không tồn tại hoặc chưa công khai: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @GetMapping("/{userId}/badges")
    @PreAuthorize("hasAnyRole('HR', 'CANDIDATE')")
    public ResponseEntity<List<BadgeResponse>> getProfileBadges(
            @PathVariable Long userId, @AuthenticationPrincipal UserPrincipal user) {
        return ResponseEntity.ok(
                candidateBadgeService.getBadges(user.getId(), user.getRoleName(), userId));
    }
}
