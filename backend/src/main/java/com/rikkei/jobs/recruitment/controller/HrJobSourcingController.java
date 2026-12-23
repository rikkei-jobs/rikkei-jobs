package com.rikkei.jobs.recruitment.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.HrJobApplicationSummaryDto;
import com.rikkei.jobs.recruitment.dto.JobInvitationDto;
import com.rikkei.jobs.recruitment.dto.SendJobInvitationRequest;
import com.rikkei.jobs.recruitment.dto.ShortlistCandidateDto;
import com.rikkei.jobs.recruitment.dto.ShortlistEntryDto;
import com.rikkei.jobs.recruitment.dto.ShortlistNoteRequest;
import com.rikkei.jobs.recruitment.dto.SourcedCandidateDto;
import com.rikkei.jobs.recruitment.service.HrSourcingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST endpoints for DN-03 HR JD summary, HS-05 public-only candidate sourcing, shortlists, and job
 * invitations.
 */
@RestController
@RequestMapping("/api/v1")
@PreAuthorize("hasRole('HR')")
@SecurityRequirement(name = "bearerAuth")
@Tag(
        name = "HR Job Sourcing",
        description =
                "Thống kê JD theo trạng thái ứng tuyển, tìm ứng viên công khai theo điểm khớp, danh sách quan tâm và mời ứng tuyển (DN-03)")
public class HrJobSourcingController {

    private final HrSourcingService hrSourcingService;

    public HrJobSourcingController(HrSourcingService hrSourcingService) {
        this.hrSourcingService = hrSourcingService;
    }

    @GetMapping("/companies/me/jobs/summary")
    @Operation(
            summary = "HR xem danh sách JD của doanh nghiệp kèm số lượng ứng tuyển theo trạng thái",
            description =
                    "Trả về trang JD của doanh nghiệp HR sở hữu kèm số đơn ở từng trạng thái pipeline (SUBMITTED, SCREENING, INTERVIEW, OFFER, HIRED, REJECTED) và số lượng quan tâm.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Lấy tổng hợp JD thành công",
                content =
                        @Content(
                                schema =
                                        @Schema(
                                                implementation =
                                                        HrJobApplicationSummaryPageDoc.class))),
        @ApiResponse(
                responseCode = "400",
                description = "Tham số lọc hoặc phân trang không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Chỉ dành cho vai trò HR hoặc cần đổi mật khẩu: FORBIDDEN,"
                                + " MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "Tài khoản HR chưa gắn doanh nghiệp: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public PageResponse<HrJobApplicationSummaryDto> listCompanyJobsSummary(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size) {
        return hrSourcingService.listCompanyJobsSummary(principal, status, page, size);
    }

    @GetMapping("/jobs/{id}/candidates")
    @Operation(
            summary = "HR tìm kiếm ứng viên công khai phù hợp cho một JD (không chứa email/phone)",
            description =
                    "Chỉ trả về ứng viên ACTIVE có hồ sơ PUBLIC theo quy tắc 2 khóa HS-05, sắp xếp giảm dần theo điểm khớp DN-06 và lọc theo minScore / skillIds; phân trang tối đa 50 (NT-16).",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Tìm kiếm ứng viên phù hợp thành công",
                content =
                        @Content(schema = @Schema(implementation = SourcedCandidatePageDoc.class))),
        @ApiResponse(
                responseCode = "400",
                description =
                        "ID JD, minScore, skillIds hoặc phân trang không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Chỉ dành cho vai trò HR hoặc cần đổi mật khẩu: FORBIDDEN,"
                                + " MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "Không tìm thấy JD thuộc doanh nghiệp của HR: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public PageResponse<SourcedCandidateDto> searchCandidatesForJob(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestParam(required = false) Integer minScore,
            @RequestParam(required = false) List<Integer> skillIds,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size) {
        return hrSourcingService.searchCandidatesForJob(
                principal, id, minScore, skillIds, page, size);
    }

    @GetMapping("/jobs/{id}/shortlist")
    @Operation(
            summary = "HR xem danh sách ứng viên quan tâm của một JD",
            description =
                    "Trả về các ứng viên còn đang ACTIVE và công khai hồ sơ (HS-05) trong shortlist của JD, kèm điểm khớp DN-06 (không chứa email/phone).",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Lấy danh sách quan tâm thành công",
                content =
                        @Content(
                                array =
                                        @ArraySchema(
                                                schema =
                                                        @Schema(
                                                                implementation =
                                                                        ShortlistCandidateDto
                                                                                .class)))),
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
                        "Chỉ dành cho vai trò HR hoặc cần đổi mật khẩu: FORBIDDEN,"
                                + " MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "Không tìm thấy JD thuộc doanh nghiệp của HR: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public List<ShortlistCandidateDto> getShortlist(
            @AuthenticationPrincipal UserPrincipal principal, @PathVariable Long id) {
        return hrSourcingService.getShortlist(principal, id);
    }

    @PostMapping("/jobs/{id}/shortlist/{userId}")
    @Operation(
            summary = "HR thêm hoặc cập nhật ghi chú ứng viên quan tâm cho JD",
            description =
                    "Lưu ứng viên công khai vào danh sách quan tâm của JD (201 khi thêm mới, 200 khi cập nhật ghi chú).",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Cập nhật ghi chú quan tâm thành công",
                content = @Content(schema = @Schema(implementation = ShortlistEntryDto.class))),
        @ApiResponse(
                responseCode = "201",
                description = "Thêm ứng viên vào danh sách quan tâm thành công",
                content = @Content(schema = @Schema(implementation = ShortlistEntryDto.class))),
        @ApiResponse(
                responseCode = "400",
                description = "ID hoặc ghi chú không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Chỉ dành cho vai trò HR hoặc cần đổi mật khẩu: FORBIDDEN,"
                                + " MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description =
                        "JD không thuộc doanh nghiệp hoặc hồ sơ ứng viên không công khai: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public ResponseEntity<ShortlistEntryDto> upsertShortlist(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @PathVariable Long userId,
            @Valid @RequestBody(required = false) ShortlistNoteRequest request) {
        HrSourcingService.UpsertShortlistResult result =
                hrSourcingService.upsertShortlist(principal, id, userId, request);
        HttpStatus status = result.created() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(result.entry());
    }

    @DeleteMapping("/jobs/{id}/shortlist/{userId}")
    @Operation(
            summary = "HR xóa ứng viên khỏi danh sách quan tâm của JD",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(responseCode = "204", description = "Xóa khỏi danh sách quan tâm thành công"),
        @ApiResponse(
                responseCode = "400",
                description = "ID không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Chỉ dành cho vai trò HR hoặc cần đổi mật khẩu: FORBIDDEN,"
                                + " MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description =
                        "Không tìm thấy JD thuộc doanh nghiệp hoặc ứng viên trong shortlist: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public ResponseEntity<Void> removeShortlist(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @PathVariable Long userId) {
        hrSourcingService.removeShortlist(principal, id, userId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/jobs/{id}/invite/{userId}")
    @Operation(
            summary = "HR gửi lời mời ứng tuyển tới một ứng viên công khai",
            description =
                    "Yêu cầu JD đang APPROVED, còn hạn, công ty không bị khóa và ứng viên ACTIVE công khai (HS-05). Mời trùng cùng ứng viên vào cùng JD trả về 409 CONFLICT. Gửi email bất đồng bộ sau commit.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "201",
                description = "Gửi lời mời ứng tuyển thành công",
                content = @Content(schema = @Schema(implementation = JobInvitationDto.class))),
        @ApiResponse(
                responseCode = "400",
                description = "ID hoặc lời nhắn mời ứng tuyển không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Chỉ dành cho vai trò HR hoặc cần đổi mật khẩu: FORBIDDEN,"
                                + " MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description =
                        "JD không thuộc doanh nghiệp hoặc ứng viên không công khai: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "409",
                description = "Đã mời ứng viên này vào JD trước đó hoặc JD chưa mở tuyển: CONFLICT",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public ResponseEntity<JobInvitationDto> inviteCandidate(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @PathVariable Long userId,
            @Valid @RequestBody SendJobInvitationRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(hrSourcingService.inviteCandidate(principal, id, userId, request));
    }

    @Schema(name = "PageResponseHrJobApplicationSummaryDto")
    private record HrJobApplicationSummaryPageDoc(
            List<HrJobApplicationSummaryDto> items,
            int page,
            int size,
            long totalItems,
            int totalPages) {}

    @Schema(name = "PageResponseSourcedCandidateDto")
    private record SourcedCandidatePageDoc(
            List<SourcedCandidateDto> items, int page, int size, long totalItems, int totalPages) {}
}
