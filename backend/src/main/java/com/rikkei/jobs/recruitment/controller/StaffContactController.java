package com.rikkei.jobs.recruitment.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.ContactRequestResponse;
import com.rikkei.jobs.recruitment.dto.RejectContactRequestPayload;
import com.rikkei.jobs.recruitment.dto.StaffContactAccessLogResponse;
import com.rikkei.jobs.recruitment.model.ContactRequestStatus;
import com.rikkei.jobs.recruitment.service.ContactAccessService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.OffsetDateTime;
import org.springframework.format.annotation.DateTimeFormat;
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
 * STAFF controller for reviewing HR candidate contact unlock requests and inspecting contact access
 * audit logs (UT-03).
 */
@RestController
@Validated
@RequestMapping("/api/v1/staff")
@PreAuthorize("hasRole('STAFF')")
@SecurityRequirement(name = "bearerAuth")
@Tag(
        name = "Recruitment - Staff Contact Oversight",
        description = "Cán bộ duyệt yêu cầu mở liên hệ và tra cứu nhật ký xem liên hệ (UT-03)")
public class StaffContactController {

    private final ContactAccessService contactAccessService;

    public StaffContactController(ContactAccessService contactAccessService) {
        this.contactAccessService = contactAccessService;
    }

    @Operation(
            summary = "STAFF xem danh sách yêu cầu mở liên hệ từ doanh nghiệp",
            responses = {
                @ApiResponse(responseCode = "200", description = "Danh sách yêu cầu mở liên hệ"),
                @ApiResponse(
                        responseCode = "400",
                        description = "Tham số lọc/phân trang không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền STAFF hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/contact-requests")
    public PageResponse<ContactRequestResponse> listContactRequests(
            @RequestParam(required = false) ContactRequestStatus status,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return contactAccessService.listContactRequestsForStaff(status, page, size);
    }

    @Operation(
            summary = "STAFF duyệt yêu cầu mở liên hệ",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Duyệt yêu cầu thành công",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                ContactRequestResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "ID yêu cầu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền STAFF hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy yêu cầu mở liên hệ: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description = "Yêu cầu đã được xử lý trước đó: CONFLICT",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping("/contact-requests/{id}/approve")
    public ContactRequestResponse approveContactRequest(
            @AuthenticationPrincipal UserPrincipal principal, @PathVariable Long id) {
        return contactAccessService.approveContactRequest(id, principal);
    }

    @Operation(
            summary = "STAFF từ chối yêu cầu mở liên hệ (bắt buộc nhập lý do)",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Từ chối yêu cầu thành công",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                ContactRequestResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Thiếu lý do hoặc dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền STAFF hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy yêu cầu mở liên hệ: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description = "Yêu cầu đã được xử lý trước đó: CONFLICT",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping("/contact-requests/{id}/reject")
    public ContactRequestResponse rejectContactRequest(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @Valid @RequestBody RejectContactRequestPayload payload) {
        return contactAccessService.rejectContactRequest(id, principal, payload);
    }

    @Operation(
            summary = "STAFF tra cứu nhật ký các lần doanh nghiệp xem liên hệ ứng viên",
            responses = {
                @ApiResponse(responseCode = "200", description = "Danh sách nhật ký xem liên hệ"),
                @ApiResponse(
                        responseCode = "400",
                        description =
                                "Bộ lọc thời gian hoặc phân trang không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền STAFF hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/contact-access-logs")
    public PageResponse<StaffContactAccessLogResponse> listContactAccessLogs(
            @RequestParam(required = false) Long companyId,
            @RequestParam(required = false) Long userId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
                    OffsetDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
                    OffsetDateTime to,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return contactAccessService.listContactAccessLogsForStaff(
                companyId, userId, from, to, page, size);
    }
}
