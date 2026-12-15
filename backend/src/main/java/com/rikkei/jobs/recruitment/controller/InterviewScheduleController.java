package com.rikkei.jobs.recruitment.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.CandidateInterviewInvitationResponse;
import com.rikkei.jobs.recruitment.dto.HrInterviewCalendarItemResponse;
import com.rikkei.jobs.recruitment.dto.InterviewScheduleResponse;
import com.rikkei.jobs.recruitment.dto.InterviewSlotResponse;
import com.rikkei.jobs.recruitment.dto.PickInterviewSlotRequest;
import com.rikkei.jobs.recruitment.dto.ProposeInterviewSlotsRequest;
import com.rikkei.jobs.recruitment.service.InterviewScheduleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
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
 * Controller for UT-06 interview slot proposal, candidate slot picking, rescheduling, and calendar.
 */
@RestController
@Validated
@RequestMapping("/api/v1")
@SecurityRequirement(name = "bearerAuth")
@Tag(
        name = "Recruitment - Interview Scheduling",
        description =
                "Đề xuất khung giờ phỏng vấn, ứng viên chọn lịch, Rikkei Meet và lịch tuần HR (UT-06)")
public class InterviewScheduleController {

    private final InterviewScheduleService interviewScheduleService;

    public InterviewScheduleController(InterviewScheduleService interviewScheduleService) {
        this.interviewScheduleService = interviewScheduleService;
    }

    @Operation(
            summary = "HR đề xuất 1-5 khung giờ phỏng vấn cho vòng phỏng vấn",
            description =
                    "Mỗi khung giờ phải nằm trong tương lai, không chồng chéo và kéo dài tối thiểu 30 phút (vi phạm trả về 400).",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(responseCode = "201", description = "Đề xuất khung giờ thành công"),
                @ApiResponse(
                        responseCode = "400",
                        description =
                                "Khung giờ không hợp lệ (< 30 phút, chồng chéo hoặc quá khứ): VALIDATION_ERROR",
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
                        description = "Không tìm thấy vòng phỏng vấn thuộc công ty: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description =
                                "Vòng phỏng vấn đã có lịch, đã đánh giá hoặc đơn không hợp lệ: SCHEDULE_ALREADY_EXISTS, ROUND_ALREADY_EVALUATED, APPLICATION_TERMINAL",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping("/rounds/{roundId}/slots")
    @PreAuthorize("hasRole('HR')")
    public ResponseEntity<List<InterviewSlotResponse>> proposeSlots(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long roundId,
            @Valid @RequestBody ProposeInterviewSlotsRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(interviewScheduleService.proposeSlots(roundId, principal, request));
    }

    @Operation(
            summary = "HR hủy lịch cũ và đề xuất khung giờ phỏng vấn mới (Reschedule)",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Đổi lịch và đề xuất khung giờ mới thành công"),
                @ApiResponse(
                        responseCode = "400",
                        description = "Khung giờ không hợp lệ: VALIDATION_ERROR",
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
                        description = "Không tìm thấy vòng phỏng vấn thuộc công ty: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description =
                                "Vòng phỏng vấn đã có kết quả đánh giá hoặc đơn không hợp lệ: ROUND_ALREADY_EVALUATED, APPLICATION_TERMINAL",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping("/rounds/{roundId}/reschedule")
    @PreAuthorize("hasRole('HR')")
    public ResponseEntity<List<InterviewSlotResponse>> rescheduleRound(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long roundId,
            @Valid @RequestBody ProposeInterviewSlotsRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(interviewScheduleService.rescheduleRound(roundId, principal, request));
    }

    @Operation(
            summary = "Danh sách lịch phỏng vấn theo tuần của công ty (HR)",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách buổi phỏng vấn của công ty"),
                @ApiResponse(
                        responseCode = "400",
                        description =
                                "Tham số thời gian from/to không hợp lệ hoặc sai định dạng ISO: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/companies/me/interviews")
    @PreAuthorize("hasRole('HR')")
    public ResponseEntity<List<HrInterviewCalendarItemResponse>> getHrCompanyInterviews(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
                    OffsetDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
                    OffsetDateTime to) {
        return ResponseEntity.ok(
                interviewScheduleService.getHrCompanyInterviews(principal, from, to));
    }

    @Operation(
            summary = "Danh sách lời mời phỏng vấn và các khung giờ của ứng viên",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(responseCode = "200", description = "Danh sách lời mời phỏng vấn"),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/me/interviews")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<List<CandidateInterviewInvitationResponse>> getMyInterviews(
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(
                interviewScheduleService.getCandidateInvitations(principal.getId()));
    }

    @Operation(
            summary =
                    "Ứng viên chọn khung giờ phỏng vấn, tạo phòng Rikkei Meet và gửi email kèm .ics",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Xác nhận lịch phỏng vấn thành công",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                InterviewScheduleResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "ID khung giờ không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy vòng hoặc khung giờ của ứng viên: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description =
                                "Khung giờ đã bị hủy hoặc đã có người chọn: SLOT_NOT_AVAILABLE",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "503",
                        description =
                                "Hệ thống Rikkei Meet tạm thời không khả dụng: EXTERNAL_UNAVAILABLE",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping("/me/interviews/{roundId}/pick")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<InterviewScheduleResponse> pickSlot(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long roundId,
            @Valid @RequestBody PickInterviewSlotRequest request) {
        return ResponseEntity.ok(
                interviewScheduleService.pickSlot(roundId, principal.getId(), request));
    }
}
