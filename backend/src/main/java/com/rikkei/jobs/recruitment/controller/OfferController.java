package com.rikkei.jobs.recruitment.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.CreateOfferRequest;
import com.rikkei.jobs.recruitment.dto.OfferResponse;
import com.rikkei.jobs.recruitment.service.OfferService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** HR controller for sending job offers and confirming candidate onboarding (UT-07). */
@RestController
@Validated
@RequestMapping("/api/v1/applications")
@SecurityRequirement(name = "bearerAuth")
@Tag(
        name = "Recruitment - Offers (HR)",
        description = "HR gửi Offer và xác nhận ứng viên đã đi làm (UT-07)")
public class OfferController {

    private final OfferService offerService;

    public OfferController(OfferService offerService) {
        this.offerService = offerService;
    }

    @Operation(
            summary = "HR gửi Offer cho ứng viên",
            description =
                    "Chỉ cho phép khi đơn đang ở trạng thái INTERVIEW và vòng phỏng vấn cuối đạt PASS"
                            + " (nếu không trả về 409). Chuyển đơn sang OFFER và gửi email thông báo.",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Gửi Offer thành công",
                        content = @Content(schema = @Schema(implementation = OfferResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Dữ liệu Offer không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy đơn ứng tuyển: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description =
                                "Đơn chưa đủ điều kiện gửi Offer hoặc đã có Offer: OFFER_NOT_ELIGIBLE, OFFER_ALREADY_EXISTS",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping("/{id}/offer")
    @PreAuthorize("hasRole('HR')")
    public ResponseEntity<OfferResponse> sendOffer(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @Valid @RequestBody CreateOfferRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(offerService.sendOffer(id, principal, request));
    }

    @Operation(
            summary = "HR xác nhận ứng viên đã đi làm (Onboard)",
            description =
                    "Chỉ thực hiện khi Offer đã ACCEPTED và đơn ở trạng thái HIRED. Ghi nhận"
                            + " confirmed_at vào employment_records (idempotent).",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Xác nhận đi làm thành công",
                        content = @Content(schema = @Schema(implementation = OfferResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "ID đơn ứng tuyển không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy đơn ứng tuyển: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description =
                                "Offer chưa được chấp nhận hoặc chưa ở trạng thái HIRED: OFFER_NOT_FOUND, ONBOARD_NOT_ELIGIBLE",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping("/{id}/offer/confirm-onboard")
    @PreAuthorize("hasRole('HR')")
    public ResponseEntity<OfferResponse> confirmOnboard(
            @AuthenticationPrincipal UserPrincipal principal, @PathVariable Long id) {
        return ResponseEntity.ok(offerService.confirmOnboard(id, principal));
    }
}
