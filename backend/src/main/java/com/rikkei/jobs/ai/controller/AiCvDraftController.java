package com.rikkei.jobs.ai.controller;

import com.rikkei.jobs.ai.dto.AiDraftResponse;
import com.rikkei.jobs.ai.dto.CreateAiDraftRequest;
import com.rikkei.jobs.ai.service.AiCvDraftService;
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
 * AI-02 "AI viết CV từ dữ liệu đã xác thực" endpoints. Drafts never touch the CV until the
 * candidate accepts them; every route is owner-scoped (foreign IDs return 404).
 */
@Tag(
        name = "AI CV Drafts",
        description =
                "AI viết Giới thiệu hoặc mô tả dự án cho CV từ dữ liệu hồ sơ đã xác thực, kèm cảnh"
                        + " báo nội dung không có trong hồ sơ")
@RestController
@RequestMapping("/api/v1")
public class AiCvDraftController {

    private final AiCvDraftService draftService;

    public AiCvDraftController(AiCvDraftService draftService) {
        this.draftService = draftService;
    }

    @Operation(
            summary = "AI viết một mục CV từ dữ liệu hồ sơ",
            description =
                    "Sinh bản nháp mới cho mục Giới thiệu (SUMMARY) hoặc mô tả dự án (PROJECT)."
                            + " Chỉ dùng dữ liệu hồ sơ đã xác thực; nếu truyền jobId, prompt nhấn"
                            + " mạnh kỹ năng JD yêu cầu. Kỹ năng, công nghệ hoặc con số không có"
                            + " trong hồ sơ được trả về trong warnings để giao diện tô vàng. Bản"
                            + " nháp không làm thay đổi CV.",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Đã tạo bản nháp AI",
                        content =
                                @Content(schema = @Schema(implementation = AiDraftResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Mục CV hoặc dự án không hợp lệ: VALIDATION_ERROR",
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
                        description = "Không tìm thấy CV, dự án hoặc JD: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description = "AI đang tạm tắt hoặc không trả về nội dung: AI_DISABLED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "429",
                        description = "Đã đạt hạn mức AI trong ngày: RATE_LIMITED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping("/cvs/{id}/ai-write")
    public ResponseEntity<AiDraftResponse> write(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @Valid @RequestBody CreateAiDraftRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(draftService.write(user.getId(), id, request));
    }

    @Operation(
            summary = "Lịch sử bản nháp AI của một CV",
            description =
                    "Toàn bộ bản nháp AI đã tạo cho CV (mọi trạng thái DRAFT, ACCEPTED,"
                            + " DISCARDED), mới nhất trước. Phân trang 1-based, tối đa 100 mục"
                            + " mỗi trang.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách bản nháp AI",
                        content =
                                @Content(schema = @Schema(implementation = AiDraftResponse.class))),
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
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy CV: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping("/cvs/{id}/ai-drafts")
    public PageResponse<AiDraftResponse> history(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @Parameter(description = "Trang, bắt đầu từ 1") @RequestParam(defaultValue = "1")
                    int page,
            @Parameter(description = "Số mục mỗi trang (1-100)") @RequestParam(defaultValue = "20")
                    int size) {
        return draftService.history(user.getId(), id, page, size);
    }

    @Operation(
            summary = "Dùng bản nháp AI này",
            description =
                    "Ghi nội dung bản nháp vào CV: mục Giới thiệu cập nhật phần tóm tắt hồ sơ,"
                            + " mục dự án cập nhật mô tả của dự án. Chỉ áp dụng được một lần; bản"
                            + " nháp đã dùng hoặc đã bỏ trả 409.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Bản nháp đã áp dụng",
                        content =
                                @Content(schema = @Schema(implementation = AiDraftResponse.class))),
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
                        description = "Không tìm thấy bản nháp hoặc CV: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description = "Bản nháp đã được xử lý: AI_DRAFT_ALREADY_RESOLVED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping("/ai-drafts/{id}/accept")
    public AiDraftResponse accept(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        return draftService.accept(user.getId(), id);
    }

    @Operation(
            summary = "Bỏ bản nháp AI này",
            description = "Đánh dấu bản nháp là DISCARDED. CV và hồ sơ không thay đổi.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Bản nháp đã bỏ",
                        content =
                                @Content(schema = @Schema(implementation = AiDraftResponse.class))),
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
                        description = "Không tìm thấy bản nháp: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description = "Bản nháp đã được xử lý: AI_DRAFT_ALREADY_RESOLVED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping("/ai-drafts/{id}/discard")
    public AiDraftResponse discard(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        return draftService.discard(user.getId(), id);
    }
}
