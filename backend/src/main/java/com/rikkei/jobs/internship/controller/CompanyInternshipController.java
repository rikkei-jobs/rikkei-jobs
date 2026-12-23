package com.rikkei.jobs.internship.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.internship.dto.CompanyInternDetailResponse;
import com.rikkei.jobs.internship.dto.CompanyInternResponse;
import com.rikkei.jobs.internship.service.InternshipPlacementService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** REST Controller allowing HR to view interns placed in their own company's IOC programs. */
@RestController
@RequestMapping("/api/v1/companies/me")
@PreAuthorize("hasRole('HR')")
@SecurityRequirement(name = "bearerAuth")
@Tag(
        name = "Company Internships",
        description = "Theo dõi danh sách thực tập sinh và tiến độ IOC thuộc doanh nghiệp của HR")
public class CompanyInternshipController {

    private final InternshipPlacementService service;

    public CompanyInternshipController(InternshipPlacementService service) {
        this.service = service;
    }

    @GetMapping("/interns")
    @Operation(
            summary = "Lấy danh sách thực tập sinh thuộc doanh nghiệp của HR",
            description =
                    "Trả về danh sách thực tập sinh đã được STAFF ghép đợt IOC cho các JD thực tập"
                            + " thuộc companyId của tài khoản HR đang đăng nhập kèm tiến độ nghiệm"
                            + " thu từ hệ thống PM.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Lấy danh sách thực tập sinh thành công"),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực danh tính: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "Tài khoản HR chưa được gán doanh nghiệp: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public List<CompanyInternResponse> getCompanyInterns(
            @AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null
                || !OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_HR)
                || principal.getCompanyId() == null) {
            throw new ResourceNotFoundException("Tài khoản chưa được gán doanh nghiệp");
        }
        return service.getCompanyInterns(principal.getCompanyId());
    }

    @GetMapping("/interns/{userId}")
    @Operation(
            summary = "Lấy chi tiết tiến độ thực tập sinh thuộc doanh nghiệp của HR",
            description =
                    "Trả về chi tiết các đợt thực tập IOC đang hoạt động (PLACED) của thực tập"
                            + " sinh tại doanh nghiệp của tài khoản HR đang đăng nhập, gồm thống kê"
                            + " task theo tuần, danh sách task nghiệm thu và nhận xét mentor DG-01"
                            + " đã nộp.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Lấy chi tiết thực tập sinh thành công",
                content =
                        @Content(
                                schema =
                                        @Schema(
                                                implementation =
                                                        CompanyInternDetailResponse.class))),
        @ApiResponse(
                responseCode = "400",
                description = "User ID không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực danh tính: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description =
                        "Tài khoản HR chưa được gán doanh nghiệp hoặc thực tập sinh không thuộc"
                                + " doanh nghiệp: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public CompanyInternDetailResponse getCompanyInternDetail(
            @PathVariable Long userId, @AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null
                || !OwnershipGuard.hasRole(principal, OwnershipGuard.ROLE_HR)
                || principal.getCompanyId() == null) {
            throw new ResourceNotFoundException("Tài khoản chưa được gán doanh nghiệp");
        }
        if (userId == null || userId <= 0) {
            throw new ValidationException("User ID không hợp lệ");
        }
        return service.getCompanyInternDetail(principal.getCompanyId(), userId);
    }
}
