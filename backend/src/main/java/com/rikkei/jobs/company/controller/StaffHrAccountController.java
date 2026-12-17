package com.rikkei.jobs.company.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.company.dto.request.LockHrAccountRequest;
import com.rikkei.jobs.company.dto.response.HrAccountDetailResponse;
import com.rikkei.jobs.company.service.CompanyService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST Controller allowing STAFF to lock (with mandatory reason) and unlock HR accounts (DN-05).
 */
@RestController
@RequestMapping("/api/v1/staff/hr-accounts")
@PreAuthorize("hasRole('STAFF')")
@SecurityRequirement(name = "bearerAuth")
@Tag(
        name = "Staff Company Management",
        description = "Các API dành cho cán bộ tạo doanh nghiệp, cấp và quản lý tài khoản HR")
public class StaffHrAccountController {

    private final CompanyService companyService;

    public StaffHrAccountController(CompanyService companyService) {
        this.companyService = companyService;
    }

    @PostMapping("/{id}/lock")
    @Operation(
            summary = "Khóa tài khoản HR kèm lý do (DN-05)",
            description =
                    "Cán bộ (STAFF) khóa tài khoản HR với lý do bắt buộc (<= 500 ký tự). Chỉ áp"
                            + " dụng cho tài khoản có vai trò HR; từ chối request JWT kế tiếp ngay"
                            + " lập tức.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Khóa tài khoản HR thành công",
                content =
                        @Content(schema = @Schema(implementation = HrAccountDetailResponse.class))),
        @ApiResponse(
                responseCode = "400",
                description = "ID hoặc lý do khóa tài khoản không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Không có quyền cán bộ (STAFF) hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "Không tìm thấy tài khoản HR: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "409",
                description = "Tài khoản HR đã bị khóa trước đó: HR_ACCOUNT_ALREADY_LOCKED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public ResponseEntity<HrAccountDetailResponse> lockHrAccount(
            @PathVariable Long id, @Valid @RequestBody LockHrAccountRequest request) {
        return ResponseEntity.ok(companyService.lockHrAccount(id, request.reason()));
    }

    @PostMapping("/{id}/unlock")
    @Operation(
            summary = "Mở khóa tài khoản HR (DN-05)",
            description =
                    "Cán bộ (STAFF) mở khóa tài khoản HR đang bị khóa, xóa lý do khóa và cho phép"
                            + " đăng nhập lại.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Mở khóa tài khoản HR thành công",
                content =
                        @Content(schema = @Schema(implementation = HrAccountDetailResponse.class))),
        @ApiResponse(
                responseCode = "400",
                description = "ID tài khoản HR không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Không có quyền cán bộ (STAFF) hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "Không tìm thấy tài khoản HR: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "409",
                description = "Tài khoản HR đang ở trạng thái hoạt động: HR_ACCOUNT_ALREADY_ACTIVE",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public ResponseEntity<HrAccountDetailResponse> unlockHrAccount(@PathVariable Long id) {
        return ResponseEntity.ok(companyService.unlockHrAccount(id));
    }
}
