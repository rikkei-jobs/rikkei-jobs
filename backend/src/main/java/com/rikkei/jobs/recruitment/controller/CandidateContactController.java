package com.rikkei.jobs.recruitment.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.CandidateContactAccessLogResponse;
import com.rikkei.jobs.recruitment.dto.CandidateContactResponse;
import com.rikkei.jobs.recruitment.dto.ContactRequestResponse;
import com.rikkei.jobs.recruitment.dto.CreateContactRequestPayload;
import com.rikkei.jobs.recruitment.dto.HrCandidateSummaryResponse;
import com.rikkei.jobs.recruitment.service.ContactAccessService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Controller for UT-03 candidate contact protection, HR unlock requests, and candidate contact
 * access transparency logs.
 */
@RestController
@Validated
@RequestMapping("/api/v1")
@SecurityRequirement(name = "bearerAuth")
@Tag(
        name = "Recruitment - Contact Protection",
        description =
                "Bảo vệ thông tin liên hệ ứng viên, xin mở liên hệ từ HR và nhật ký công ty đã xem"
                        + " (UT-03)")
public class CandidateContactController {

    private final ContactAccessService contactAccessService;

    public CandidateContactController(ContactAccessService contactAccessService) {
        this.contactAccessService = contactAccessService;
    }

    @Operation(
            summary = "HR tìm kiếm danh sách ứng viên công khai (che email/phone theo UT-03)",
            description =
                    "Trả về hồ sơ ứng viên đã được duyệt công khai. Luôn trả email=null và"
                            + " phone=null theo UT-03; trạng thái canSeeContact cho biết HR có thể"
                            + " bấm Xem liên hệ hay phải Xin mở liên hệ.",
            responses = {
                @ApiResponse(responseCode = "200", description = "Danh sách ứng viên"),
                @ApiResponse(
                        responseCode = "400",
                        description = "Tham số tìm kiếm/phân trang không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/candidates")
    @PreAuthorize("hasRole('HR')")
    public PageResponse<HrCandidateSummaryResponse> searchCandidates(
            @AuthenticationPrincipal UserPrincipal principal,
            @Parameter(
                            description =
                                    "Tìm kiếm theo tên, tiêu đề hoặc chương trình (không tìm email/SĐT)")
                    @RequestParam(required = false)
                    String q,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return contactAccessService.searchCandidatesForHr(principal, q, page, size);
    }

    @Operation(
            summary = "HR xem chi tiết ứng viên (che email/phone theo UT-03)",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Chi tiết ứng viên",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                HrCandidateSummaryResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "ID ứng viên không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy hồ sơ ứng viên công khai: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/candidates/{userId}")
    @PreAuthorize("hasRole('HR')")
    public HrCandidateSummaryResponse getCandidateDetail(
            @AuthenticationPrincipal UserPrincipal principal, @PathVariable Long userId) {
        return contactAccessService.getCandidateDetailForHr(userId, principal);
    }

    @Operation(
            summary = "HR gửi yêu cầu xin mở thông tin liên hệ ứng viên",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Tạo yêu cầu mở liên hệ thành công",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                ContactRequestResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy ứng viên hoặc JD thuộc công ty HR: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description =
                                "Đã có quyền xem liên hệ hoặc đã gửi yêu cầu PENDING: CONFLICT",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping("/candidates/{userId}/contact-requests")
    @PreAuthorize("hasRole('HR')")
    public ResponseEntity<ContactRequestResponse> requestContactUnlock(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long userId,
            @Valid @RequestBody CreateContactRequestPayload payload) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(contactAccessService.createContactRequest(userId, principal, payload));
    }

    @Operation(
            summary = "HR xem thông tin liên hệ ứng viên và ghi nhật ký truy cập",
            description =
                    "Chỉ trả về {email, phone} khi ứng viên đã ứng tuyển JD của doanh nghiệp hoặc"
                            + " được STAFF duyệt mở liên hệ; đồng thời ghi 1 dòng"
                            + " contact_access_logs. Nếu chưa đủ điều kiện trả về 403"
                            + " CONTACT_LOCKED.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Thông tin liên hệ ứng viên",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                CandidateContactResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "ID ứng viên không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền HR, liên hệ đang bị khóa hoặc cần đổi mật khẩu:"
                                        + " CONTACT_LOCKED, FORBIDDEN, MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy ứng viên: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/candidates/{userId}/contact")
    @PreAuthorize("hasRole('HR')")
    public CandidateContactResponse revealContact(
            @AuthenticationPrincipal UserPrincipal principal, @PathVariable Long userId) {
        return contactAccessService.revealCandidateContact(userId, principal);
    }

    @Operation(
            summary = "Ứng viên xem danh sách công ty đã xem thông tin liên hệ của mình",
            responses = {
                @ApiResponse(responseCode = "200", description = "Danh sách lịch sử xem liên hệ"),
                @ApiResponse(
                        responseCode = "400",
                        description = "Tham số phân trang không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/me/contact-access-logs")
    @PreAuthorize("hasRole('CANDIDATE')")
    public PageResponse<CandidateContactAccessLogResponse> getMyContactAccessLogs(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return contactAccessService.listMyContactAccessLogs(principal, page, size);
    }
}
