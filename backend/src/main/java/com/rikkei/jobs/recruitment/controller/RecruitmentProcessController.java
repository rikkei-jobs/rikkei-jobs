package com.rikkei.jobs.recruitment.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.ApplicationProcessDetailResponse;
import com.rikkei.jobs.recruitment.dto.CreateInterviewRoundRequest;
import com.rikkei.jobs.recruitment.dto.InterviewRoundResponse;
import com.rikkei.jobs.recruitment.dto.RecruitmentPageResponse;
import com.rikkei.jobs.recruitment.dto.StaffApplicationSummaryResponse;
import com.rikkei.jobs.recruitment.dto.TransitionApplicationRequest;
import com.rikkei.jobs.recruitment.dto.UpdateInterviewRoundRequest;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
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
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** REST Controller for HR and Staff recruitment workflow management (UT-02). */
@RestController
@Validated
@RequestMapping("/api/v1")
@Tag(
        name = "Recruitment - Process",
        description =
                "Quản lý quy trình sàng lọc, phỏng vấn và chuyển trạng thái đơn ứng tuyển (UT-02)")
public class RecruitmentProcessController {

    private final RecruitmentProcessService recruitmentProcessService;

    public RecruitmentProcessController(RecruitmentProcessService recruitmentProcessService) {
        this.recruitmentProcessService = recruitmentProcessService;
    }

    @Operation(
            summary = "Danh sách đơn ứng tuyển thuộc công ty của HR",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(responseCode = "200", description = "Danh sách đơn ứng tuyển"),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = "Không có quyền HR: FORBIDDEN",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/hr/applications")
    @PreAuthorize("hasRole('HR')")
    public ResponseEntity<RecruitmentPageResponse<StaffApplicationSummaryResponse>>
            getHrCompanyApplications(
                    @AuthenticationPrincipal UserPrincipal principal,
                    @RequestParam(required = false) Long jobId,
                    @RequestParam(required = false) ApplicationStatus status,
                    @RequestParam(defaultValue = "0") @Min(0) int page,
                    @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return ResponseEntity.ok(
                recruitmentProcessService.getHrCompanyApplications(
                        principal, jobId, status, page, size));
    }

    @Operation(
            summary = "Xem chi tiết đơn ứng tuyển, CV, các vòng phỏng vấn, timeline và Offer",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Chi tiết đơn ứng tuyển",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                ApplicationProcessDetailResponse
                                                                        .class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = "Không có quyền HR/STAFF: FORBIDDEN",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy đơn hoặc không thuộc công ty: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/applications/{id}")
    @PreAuthorize("hasAnyRole('HR', 'STAFF')")
    public ResponseEntity<ApplicationProcessDetailResponse> getApplicationDetail(
            @AuthenticationPrincipal UserPrincipal principal, @PathVariable Long id) {
        return ResponseEntity.ok(recruitmentProcessService.getApplicationDetail(id, principal));
    }

    @Operation(
            summary = "Chuyển trạng thái đơn ứng tuyển theo ma trận UT-02",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Chuyển trạng thái thành công",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                ApplicationProcessDetailResponse
                                                                        .class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = "Không có quyền HR: FORBIDDEN",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description = "Chuyển trạng thái sai luật: INVALID_TRANSITION",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping("/applications/{id}/transition")
    @PreAuthorize("hasRole('HR')")
    public ResponseEntity<ApplicationProcessDetailResponse> transitionStatus(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @Valid @RequestBody TransitionApplicationRequest request) {
        return ResponseEntity.ok(
                recruitmentProcessService.transitionStatus(id, principal, request));
    }

    @Operation(
            summary = "Thêm vòng phỏng vấn mới cho đơn ứng tuyển",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Tạo vòng phỏng vấn thành công",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                InterviewRoundResponse.class))),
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
                        description = "Không có quyền HR: FORBIDDEN",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping("/applications/{id}/rounds")
    @PreAuthorize("hasRole('HR')")
    public ResponseEntity<InterviewRoundResponse> addInterviewRound(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @Valid @RequestBody CreateInterviewRoundRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(recruitmentProcessService.addInterviewRound(id, principal, request));
    }

    @Operation(
            summary = "Cập nhật kết quả, điểm số và nhận xét vòng phỏng vấn",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Cập nhật vòng phỏng vấn thành công",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                InterviewRoundResponse.class))),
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
                        description = "Không có quyền HR: FORBIDDEN",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PutMapping("/applications/{id}/rounds/{roundId}")
    @PreAuthorize("hasRole('HR')")
    public ResponseEntity<InterviewRoundResponse> updateInterviewRound(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @PathVariable Long roundId,
            @Valid @RequestBody UpdateInterviewRoundRequest request) {
        return ResponseEntity.ok(
                recruitmentProcessService.updateInterviewRound(id, roundId, principal, request));
    }
}
