package com.rikkei.jobs.assessment.controller;

import com.rikkei.jobs.assessment.dto.response.MentorCandidateSummaryResponse;
import com.rikkei.jobs.assessment.dto.response.MentorEvaluationTasksResponse;
import com.rikkei.jobs.assessment.model.EvaluationContext;
import com.rikkei.jobs.assessment.service.MentorEvaluationService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/mentor")
@Tag(name = "Assessment", description = "Các API quản lý và đánh giá năng lực ứng viên từ Mentor")
public class MentorEvaluationController {
    private final MentorEvaluationService mentorEvaluationService;

    public MentorEvaluationController(MentorEvaluationService mentorEvaluationService) {
        this.mentorEvaluationService = mentorEvaluationService;
    }

    @Operation(
            summary = "Lấy danh sách đối tượng cần đánh giá",
            description =
                    "Lấy danh sách thực tập sinh thuộc các đợt Mentor phụ trách khi context là INTERNSHIP, hoặc các vòng phỏng vấn Mentor được phân công khi context là INTERVIEW. Đối chiếu với evaluations để xác định trạng thái NOT_STARTED, DRAFT hoặc SUBMITTED. Hỗ trợ lọc theo batchId đối với INTERNSHIP.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponse(
            responseCode = "200",
            description = "Lấy danh sách đối tượng cần đánh giá thành công",
            content =
                    @Content(
                            schema = @Schema(implementation = MentorEvaluationTasksResponse.class)))
    @ApiResponse(
            responseCode = "400",
            description = "Tham số không hợp lệ: VALIDATION_ERROR",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(
            responseCode = "401",
            description = "Chưa xác thực: UNAUTHORIZED",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(
            responseCode = "403",
            description =
                    "Không có quyền MENTOR hoặc chưa đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @PreAuthorize("hasRole('MENTOR')")
    @GetMapping("/evaluation-tasks")
    public ResponseEntity<MentorEvaluationTasksResponse> getEvaluationTasks(
            @AuthenticationPrincipal UserPrincipal user,
            @Parameter(description = "Context đánh giá") @RequestParam EvaluationContext context,
            @Parameter(description = "ID đợt thực tập, chỉ áp dụng cho INTERNSHIP")
                    @RequestParam(required = false)
                    @Size(max = 255, message = "Mã đợt thực tập không được vượt quá 255 ký tự")
                    String batchId) {
        return ResponseEntity.ok(
                mentorEvaluationService.getEvaluationTasks(
                        user.getId(), user.getEmail(), context, batchId));
    }

    @Operation(
            summary = "Lấy tóm tắt năng lực và nhiệm vụ thực tập của ứng viên cho Mentor",
            description =
                    "Mentor xem kỹ năng (điểm xác thực, điểm tự đánh giá, xếp hạng) và danh sách nhiệm vụ thực tập (khi context là INTERNSHIP) của ứng viên thuộc nhiệm vụ đánh giá được phân công. Không trả về dữ liệu liên hệ cá nhân (PII).",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponse(
            responseCode = "200",
            description = "Lấy tóm tắt ứng viên thành công",
            content =
                    @Content(
                            schema =
                                    @Schema(implementation = MentorCandidateSummaryResponse.class)))
    @ApiResponse(
            responseCode = "400",
            description = "Tham số không hợp lệ: VALIDATION_ERROR",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(
            responseCode = "401",
            description = "Chưa xác thực: UNAUTHORIZED",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(
            responseCode = "403",
            description =
                    "Không có quyền MENTOR hoặc chưa đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(
            responseCode = "404",
            description =
                    "Nhiệm vụ đánh giá không tồn tại hoặc không thuộc quyền quản lý: NOT_FOUND",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @PreAuthorize("hasRole('MENTOR')")
    @GetMapping("/evaluation-tasks/candidate-summary")
    public ResponseEntity<MentorCandidateSummaryResponse> getCandidateSummary(
            @AuthenticationPrincipal UserPrincipal user,
            @Parameter(description = "Context đánh giá") @RequestParam EvaluationContext context,
            @Parameter(description = "ID ứng viên")
                    @RequestParam
                    @Positive(message = "User ID không hợp lệ")
                    Long userId,
            @Parameter(description = "ID đợt thực tập, chỉ áp dụng cho INTERNSHIP")
                    @RequestParam(required = false)
                    @Size(max = 255, message = "Mã đợt thực tập không được vượt quá 255 ký tự")
                    String batchId,
            @Parameter(description = "ID vòng phỏng vấn, chỉ áp dụng cho INTERVIEW")
                    @RequestParam(required = false)
                    @Positive(message = "Interview round ID không hợp lệ")
                    Long interviewRoundId) {
        return ResponseEntity.ok(
                mentorEvaluationService.getCandidateSummary(
                        user.getId(), user.getEmail(), context, userId, batchId, interviewRoundId));
    }
}
