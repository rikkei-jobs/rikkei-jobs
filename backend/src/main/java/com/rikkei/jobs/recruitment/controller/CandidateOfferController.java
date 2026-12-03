package com.rikkei.jobs.recruitment.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.DeclineOfferRequest;
import com.rikkei.jobs.recruitment.dto.EmploymentRecordResponse;
import com.rikkei.jobs.recruitment.dto.OfferResponse;
import com.rikkei.jobs.recruitment.dto.RecruitmentPageResponse;
import com.rikkei.jobs.recruitment.dto.StaffApplicationSummaryResponse;
import com.rikkei.jobs.recruitment.service.OfferService;
import com.rikkei.jobs.recruitment.service.RecruitmentProcessService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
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
 * Candidate-scoped endpoints for viewing/responding to own Offers and employment records (UT-07).
 */
@RestController
@Validated
@RequestMapping("/api/v1/me")
@Tag(
        name = "Recruitment - Candidate Offers & Employment",
        description = "Ứng viên xem Offer, nhận/từ chối Offer và xem lịch sử nhận việc (UT-07)")
public class CandidateOfferController {

    private final OfferService offerService;
    private final RecruitmentProcessService recruitmentProcessService;

    public CandidateOfferController(
            OfferService offerService, RecruitmentProcessService recruitmentProcessService) {
        this.offerService = offerService;
        this.recruitmentProcessService = recruitmentProcessService;
    }

    @Operation(
            summary = "Danh sách Offer của ứng viên hiện tại",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(responseCode = "200", description = "Danh sách Offer cá nhân"),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = "Không có quyền CANDIDATE: FORBIDDEN",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/offers")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<List<OfferResponse>> getMyOffers(
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(offerService.getMyOffers(principal.getId()));
    }

    @Operation(
            summary = "Xem chi tiết một Offer của ứng viên hiện tại",
            description = "Trả về 404 nếu Offer không tồn tại hoặc thuộc về ứng viên khác.",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Chi tiết Offer",
                        content = @Content(schema = @Schema(implementation = OfferResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = "Không có quyền CANDIDATE: FORBIDDEN",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description =
                                "Không tìm thấy Offer hoặc không thuộc quyền sở hữu: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/offers/{id}")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<OfferResponse> getMyOfferDetail(
            @AuthenticationPrincipal UserPrincipal principal, @PathVariable Long id) {
        return ResponseEntity.ok(offerService.getMyOfferDetail(id, principal.getId()));
    }

    @Operation(
            summary = "Ứng viên chấp nhận Offer",
            description =
                    "Cập nhật Offer thành ACCEPTED, đơn ứng tuyển thành HIRED và tạo bản ghi"
                            + " employment_records. Từ chối 409 nếu quá hạn phản hồi.",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Nhận Offer thành công",
                        content = @Content(schema = @Schema(implementation = OfferResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = "Không có quyền CANDIDATE: FORBIDDEN",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy Offer của ứng viên: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description = "Offer đã hết hạn hoặc đã phản hồi trước đó",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping("/offers/{id}/accept")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<OfferResponse> acceptMyOffer(
            @AuthenticationPrincipal UserPrincipal principal, @PathVariable Long id) {
        return ResponseEntity.ok(offerService.acceptMyOffer(id, principal.getId()));
    }

    @Operation(
            summary = "Ứng viên từ chối Offer (bắt buộc nhập lý do)",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Từ chối Offer thành công",
                        content = @Content(schema = @Schema(implementation = OfferResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Thiếu lý do từ chối: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = "Không có quyền CANDIDATE: FORBIDDEN",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy Offer của ứng viên: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description = "Offer đã hết hạn hoặc đã phản hồi trước đó",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping("/offers/{id}/decline")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<OfferResponse> declineMyOffer(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @Valid @RequestBody DeclineOfferRequest request) {
        return ResponseEntity.ok(offerService.declineMyOffer(id, principal.getId(), request));
    }

    @Operation(
            summary = "Lịch sử kinh nghiệm làm việc từ Offer đã nhận của ứng viên",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(responseCode = "200", description = "Danh sách bản ghi nhận việc"),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = "Không có quyền CANDIDATE: FORBIDDEN",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/employment-records")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<List<EmploymentRecordResponse>> getMyEmploymentRecords(
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(offerService.getMyEmploymentRecords(principal.getId()));
    }

    @Operation(
            summary = "Danh sách đơn ứng tuyển của ứng viên hiện tại",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(responseCode = "200", description = "Danh sách đơn ứng tuyển cá nhân"),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = "Không có quyền CANDIDATE: FORBIDDEN",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/applications")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<RecruitmentPageResponse<StaffApplicationSummaryResponse>>
            getMyApplications(
                    @AuthenticationPrincipal UserPrincipal principal,
                    @RequestParam(defaultValue = "0") @Min(0) int page,
                    @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return ResponseEntity.ok(
                recruitmentProcessService.getCandidateApplications(principal.getId(), page, size));
    }
}
