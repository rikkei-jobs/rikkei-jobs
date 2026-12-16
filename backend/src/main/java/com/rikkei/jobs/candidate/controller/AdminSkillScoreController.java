package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.request.ScoreAdjustmentRequest;
import com.rikkei.jobs.candidate.service.ScoreAdjustmentService;
import com.rikkei.jobs.common.dto.ErrorResponse;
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
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** REST Controller for Admin Skill Score Adjustment. */
@RestController
@RequestMapping("/api/v1/admin/users/{id}/skills/{skillId}/score")
@Tag(
        name = "Admin Skill Score",
        description = "API quản lý điểm kỹ năng của ứng viên dành cho Admin")
public class AdminSkillScoreController {

    private final ScoreAdjustmentService scoreAdjustmentService;

    public AdminSkillScoreController(ScoreAdjustmentService scoreAdjustmentService) {
        this.scoreAdjustmentService = scoreAdjustmentService;
    }

    @Operation(
            summary = "Điều chỉnh điểm kỹ năng của ứng viên",
            description =
                    "Admin điều chỉnh điểm verified của một kỹ năng. Điểm chỉnh tay được giữ nguyên"
                            + " cho đến khi Admin gỡ điều chỉnh.",
            responses = {
                @ApiResponse(responseCode = "204", description = "Điều chỉnh điểm thành công"),
                @ApiResponse(
                        responseCode = "400",
                        description = "Dữ liệu điểm hoặc tham số không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền ADMIN hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy ứng viên hoặc kỹ năng: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PutMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> adjustScore(
            @PathVariable Long id,
            @PathVariable Long skillId,
            @Valid @RequestBody ScoreAdjustmentRequest request,
            @AuthenticationPrincipal UserPrincipal user) {
        scoreAdjustmentService.adjustScore(
                id, skillId, request.score(), request.reason(), user.getId());
        return ResponseEntity.noContent().build();
    }

    @Operation(
            summary = "Gỡ điều chỉnh điểm kỹ năng của ứng viên",
            description =
                    "Admin gỡ bỏ điểm chỉnh tay đang hoạt động để tính lại điểm tổng hợp từ bằng"
                            + " chứng và cập nhật lại huy hiệu.",
            responses = {
                @ApiResponse(responseCode = "204", description = "Gỡ điều chỉnh điểm thành công"),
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
                                "Không có quyền ADMIN hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description =
                                "Không tìm thấy ứng viên, kỹ năng hoặc điểm chỉnh tay đang hoạt"
                                        + " động: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @DeleteMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> removeAdjustment(
            @PathVariable Long id, @PathVariable Long skillId) {
        scoreAdjustmentService.removeAdjustment(id, skillId);
        return ResponseEntity.noContent().build();
    }
}
