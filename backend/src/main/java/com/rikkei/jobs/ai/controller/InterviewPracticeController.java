package com.rikkei.jobs.ai.controller;

import com.rikkei.jobs.ai.dto.CreateInterviewPracticeRequest;
import com.rikkei.jobs.ai.dto.InterviewPracticeQuestionResponse;
import com.rikkei.jobs.ai.dto.InterviewPracticeResponse;
import com.rikkei.jobs.ai.dto.InterviewPracticeSummaryResponse;
import com.rikkei.jobs.ai.dto.SubmitPracticeAnswerRequest;
import com.rikkei.jobs.ai.service.InterviewPracticeService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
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
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * AI-03 "Luyện phỏng vấn với AI theo JD" endpoints. Every route is owner-scoped: foreign or unknown
 * practice/question IDs return 404 NOT_FOUND.
 */
@Tag(
        name = "AI Interview Practice",
        description =
                "Luyện phỏng vấn theo JD: sinh 5 câu hỏi, AI chấm câu trả lời theo 3 tiêu chí, tổng"
                        + " kết và lịch sử")
@RestController
@RequestMapping("/api/v1/me/interview-practices")
public class InterviewPracticeController {

    private final InterviewPracticeService practiceService;

    public InterviewPracticeController(InterviewPracticeService practiceService) {
        this.practiceService = practiceService;
    }

    @Operation(
            summary = "Bắt đầu bài luyện phỏng vấn theo JD",
            description =
                    "Sinh đúng 5 câu hỏi (3 kỹ thuật theo kỹ năng của JD + 2 hành vi) dựa trên JD"
                            + " đang mở và kỹ năng đã xác thực của ứng viên. AI phải trả JSON đúng"
                            + " schema; sai thì thử lại 1 lần, vẫn sai trả 502 AI_INVALID_RESPONSE.",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Đã tạo bài luyện phỏng vấn kèm 5 câu hỏi",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                InterviewPracticeResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Thiếu jobId hoặc dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy JD đang mở: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description = "AI đang tạm tắt: AI_DISABLED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "429",
                        description = "Đã đạt hạn mức AI trong ngày: RATE_LIMITED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "502",
                        description =
                                "AI trả dữ liệu sai định dạng sau khi thử lại: AI_INVALID_RESPONSE",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping
    public ResponseEntity<InterviewPracticeResponse> create(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody CreateInterviewPracticeRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(practiceService.create(user.getId(), request));
    }

    @Operation(
            summary = "Gửi câu trả lời cho một câu hỏi phỏng vấn",
            description =
                    "Câu trả lời trống trả 400 và không gọi AI. AI chấm 0-10 theo 3 tiêu chí"
                            + " (đúng, đủ, rõ ràng), kèm nhận xét và gợi ý câu trả lời tốt hơn; sai"
                            + " định dạng thì thử lại 1 lần.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Đã chấm câu trả lời",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                InterviewPracticeQuestionResponse
                                                                        .class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Câu trả lời trống hoặc quá dài: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy bài luyện hoặc câu hỏi: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description =
                                "Bài luyện đã hoàn thành hoặc AI đang tạm tắt: PRACTICE_ALREADY_DONE, AI_DISABLED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "429",
                        description = "Đã đạt hạn mức AI trong ngày: RATE_LIMITED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "502",
                        description =
                                "AI trả dữ liệu sai định dạng sau khi thử lại: AI_INVALID_RESPONSE",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping("/{id}/questions/{qid}/answer")
    public InterviewPracticeQuestionResponse answer(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @PathVariable Long qid,
            @Valid @RequestBody SubmitPracticeAnswerRequest request) {
        return practiceService.submitAnswer(user.getId(), id, qid, request);
    }

    @Operation(
            summary = "Kết thúc bài luyện phỏng vấn",
            description =
                    "Tính điểm trung bình các câu đã trả lời và tạo tóm tắt điểm mạnh/yếu. Gọi lại"
                            + " khi bài đã DONE là idempotent.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Bài luyện đã hoàn thành",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                InterviewPracticeResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description =
                                "Chưa trả lời câu nào hoặc dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy bài luyện phỏng vấn: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping("/{id}/finish")
    public InterviewPracticeResponse finish(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        return practiceService.finish(user.getId(), id);
    }

    @Operation(
            summary = "Lịch sử luyện phỏng vấn của tôi",
            description =
                    "Danh sách bài luyện phỏng vấn của ứng viên đang đăng nhập, mới nhất trước, phân"
                            + " trang 1-based (tối đa 100 mục mỗi trang).",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách lịch sử luyện phỏng vấn"),
                @ApiResponse(
                        responseCode = "400",
                        description = "Tham số phân trang không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping
    public PageResponse<InterviewPracticeSummaryResponse> list(
            @AuthenticationPrincipal UserPrincipal user,
            @Parameter(description = "Trang, bắt đầu từ 1") @RequestParam(defaultValue = "1")
                    int page,
            @Parameter(description = "Số mục mỗi trang (1-100)") @RequestParam(defaultValue = "20")
                    int size) {
        return practiceService.list(user.getId(), page, size);
    }

    @Operation(
            summary = "Chi tiết một bài luyện phỏng vấn",
            description =
                    "Trả về đầy đủ 5 câu hỏi, câu trả lời, điểm, nhận xét và gợi ý để mở lại lịch"
                            + " sử. Chỉ chủ sở hữu xem được; ID của người khác trả 404.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Chi tiết bài luyện phỏng vấn",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                InterviewPracticeResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy bài luyện phỏng vấn: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping("/{id}")
    public InterviewPracticeResponse detail(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        return practiceService.getDetail(user.getId(), id);
    }
}
