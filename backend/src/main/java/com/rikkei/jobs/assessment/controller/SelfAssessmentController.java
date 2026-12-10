package com.rikkei.jobs.assessment.controller;

import com.rikkei.jobs.assessment.dto.request.SelfAssessmentRequest;
import com.rikkei.jobs.assessment.dto.response.SelfAssessmentSubmissionResponse;
import com.rikkei.jobs.assessment.dto.response.SelfAssessmentTemplateResponse;
import com.rikkei.jobs.assessment.dto.response.SkillComparisonResponse;
import com.rikkei.jobs.assessment.service.SelfAssessmentService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/me")
@Tag(name = "Self Assessment", description = "Các API tự đánh giá năng lực của ứng viên")
public class SelfAssessmentController {

    private final SelfAssessmentService selfAssessmentService;

    public SelfAssessmentController(SelfAssessmentService selfAssessmentService) {
        this.selfAssessmentService = selfAssessmentService;
    }

    @Operation(
            summary = "Lấy mẫu phiếu tự đánh giá",
            description =
                    "Lấy danh sách tiêu chí và kỹ năng dùng cho phiếu tự đánh giá của ứng viên"
                            + " cùng trạng thái chu kỳ 7 ngày.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponse(
            responseCode = "200",
            description = "Lấy mẫu phiếu tự đánh giá thành công",
            content =
                    @Content(
                            schema =
                                    @Schema(implementation = SelfAssessmentTemplateResponse.class)))
    @ApiResponse(
            responseCode = "401",
            description = "Chưa xác thực: UNAUTHORIZED",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(
            responseCode = "403",
            description =
                    "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                            + " MUST_CHANGE_PASSWORD",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(
            responseCode = "409",
            description =
                    "Chưa cấu hình mẫu tự đánh giá phù hợp: SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @GetMapping("/self-assessment/template")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<SelfAssessmentTemplateResponse> getTemplate(
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(selfAssessmentService.getTemplate(principal.getId()));
    }

    @Operation(
            summary = "Gửi phiếu tự đánh giá",
            description =
                    "Ứng viên gửi điểm tự đánh giá cho các kỹ năng trong mẫu. Mỗi ứng viên chỉ"
                            + " được gửi một lần trong mỗi 7 ngày.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponse(
            responseCode = "201",
            description = "Gửi phiếu tự đánh giá thành công",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    SelfAssessmentSubmissionResponse.class)))
    @ApiResponse(
            responseCode = "400",
            description = "Dữ liệu không hợp lệ hoặc mẫu không còn hiệu lực: VALIDATION_ERROR",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(
            responseCode = "401",
            description = "Chưa xác thực: UNAUTHORIZED",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(
            responseCode = "403",
            description =
                    "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                            + " MUST_CHANGE_PASSWORD",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(
            responseCode = "409",
            description =
                    "Chưa đủ 7 ngày từ lần đánh giá trước (SELF_ASSESSMENT_TOO_SOON) hoặc chưa cấu"
                            + " hình mẫu (SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED)",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @PostMapping("/self-assessments")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<SelfAssessmentSubmissionResponse> submitAssessment(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody SelfAssessmentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(selfAssessmentService.submitAssessment(principal.getId(), request));
    }

    @Operation(
            summary = "So sánh điểm tự đánh giá và điểm xác minh",
            description =
                    "So sánh điểm tự đánh giá với điểm đã được xác minh của từng kỹ năng theo thứ"
                            + " tự bảng chữ cái tiếng Việt",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponse(
            responseCode = "200",
            description = "Lấy kết quả so sánh thành công",
            content =
                    @Content(
                            array =
                                    @ArraySchema(
                                            schema =
                                                    @Schema(
                                                            implementation =
                                                                    SkillComparisonResponse
                                                                            .class))))
    @ApiResponse(
            responseCode = "401",
            description = "Chưa xác thực: UNAUTHORIZED",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(
            responseCode = "403",
            description =
                    "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                            + " MUST_CHANGE_PASSWORD",
            content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @GetMapping("/skill-comparison")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<List<SkillComparisonResponse>> getSkillComparison(
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(selfAssessmentService.getSkillComparison(principal.getId()));
    }
}
