package com.rikkei.jobs.ai.controller;

import com.rikkei.jobs.ai.dto.ChatConversationListResponse;
import com.rikkei.jobs.ai.dto.ChatConversationMessagesResponse;
import com.rikkei.jobs.ai.dto.ChatConversationResponse;
import com.rikkei.jobs.ai.dto.CreateConversationRequest;
import com.rikkei.jobs.ai.dto.SendChatMessageRequest;
import com.rikkei.jobs.ai.dto.SendChatMessageResponse;
import com.rikkei.jobs.ai.service.AiChatService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * AI-04 AI Career Assistant endpoints for candidates (CAREER chat & INTERVIEW mode delegated to
 * AI-03, plus SSE streaming and shared AI-05 daily quota enforcement).
 */
@Tag(
        name = "AI Career Assistant",
        description =
                "Trợ lý AI nghề nghiệp cho ứng viên: hội thoại hỏi đáp CAREER, luyện phỏng vấn"
                        + " INTERVIEW (AI-03), luồng SSE và giới hạn lượt theo ngày (AI-05)")
@RestController
@RequestMapping("/api/v1/me/conversations")
@PreAuthorize("hasRole('CANDIDATE')")
@SecurityRequirement(name = "bearerAuth")
public class AiChatController {

    private final AiChatService chatService;

    public AiChatController(AiChatService chatService) {
        this.chatService = chatService;
    }

    @Operation(
            summary = "Danh sách cuộc hội thoại và hạn mức sử dụng AI trong ngày (AI-04)",
            description =
                    "Trả về các cuộc hội thoại của ứng viên (mới nhất lên đầu) cùng thông tin lượt"
                            + " sử dụng còn lại từ cấu hình AI-05.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách cuộc hội thoại và hạn mức AI",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                ChatConversationListResponse
                                                                        .class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping
    public ResponseEntity<ChatConversationListResponse> listConversations(
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(chatService.listConversations(principal.getId()));
    }

    @Operation(
            summary = "Tạo cuộc hội thoại AI Career Assistant mới (AI-04)",
            description =
                    "Hỗ trợ chế độ CAREER (hỏi đáp nghề nghiệp) hoặc INTERVIEW (chọn JD, tạo bài"
                            + " luyện phỏng vấn AI-03 và gửi câu hỏi đầu tiên).",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Đã tạo cuộc hội thoại mới",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                ChatConversationResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Thiếu chế độ hoặc jobId không hợp lệ: VALIDATION_ERROR",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy JD đang mở cho chế độ INTERVIEW: NOT_FOUND",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description = "AI đang tạm tắt: AI_DISABLED",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "429",
                        description = "Đã đạt hạn mức AI trong ngày kèm giờ reset: RATE_LIMITED",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping
    public ResponseEntity<ChatConversationResponse> createConversation(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CreateConversationRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(chatService.createConversation(principal.getId(), request));
    }

    @Operation(
            summary = "Lấy lịch sử tin nhắn của một cuộc hội thoại (AI-04)",
            description =
                    "Chỉ chủ sở hữu xem được lịch sử hội thoại của mình; truy cập hội thoại của"
                            + " người dùng khác trả 404 NOT_FOUND.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Chi tiết hội thoại và tin nhắn theo thứ tự thời gian",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                ChatConversationMessagesResponse
                                                                        .class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy cuộc hội thoại: NOT_FOUND",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/{id}/messages")
    public ResponseEntity<ChatConversationMessagesResponse> getMessages(
            @AuthenticationPrincipal UserPrincipal principal, @PathVariable Long id) {
        return ResponseEntity.ok(chatService.getMessages(principal.getId(), id));
    }

    @Operation(
            summary = "Gửi tin nhắn và nhận phản hồi JSON từ trợ lý AI (AI-04)",
            description =
                    "Ngữ cảnh CAREER gửi AI gồm tối đa 10 tin nhắn gần nhất và tóm tắt hồ sơ năng"
                            + " lực (không chứa liên hệ). Chế độ INTERVIEW chấm câu trả lời theo"
                            + " AI-03. Vượt hạn mức ngày trả 429 kèm giờ reset.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Phản hồi của trợ lý AI đã được lưu",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                SendChatMessageResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Tin nhắn rỗng hoặc quá dài: VALIDATION_ERROR",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy cuộc hội thoại: NOT_FOUND",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description =
                                "AI đang tạm tắt hoặc buổi phỏng vấn đã kết thúc: AI_DISABLED,"
                                        + " PRACTICE_ALREADY_DONE",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "429",
                        description = "Đã đạt hạn mức AI trong ngày kèm giờ reset: RATE_LIMITED",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping("/{id}/messages")
    public ResponseEntity<SendChatMessageResponse> sendMessage(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @Valid @RequestBody SendChatMessageRequest request) {
        return ResponseEntity.ok(chatService.sendMessage(principal.getId(), id, request));
    }

    @Operation(
            summary = "Gửi tin nhắn và stream câu trả lời theo thời gian thực qua SSE (AI-04)",
            description =
                    "Trả về luồng Server-Sent Events (user_message, delta, done) cho phép hiển thị"
                            + " dần câu trả lời Markdown và hủy kết nối khi ứng viên bấm Dừng.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Luồng sự kiện SSE chứa câu trả lời AI",
                        content =
                                @Content(
                                        mediaType = MediaType.TEXT_EVENT_STREAM_VALUE,
                                        schema = @Schema(type = "string"))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Tin nhắn rỗng hoặc quá dài: VALIDATION_ERROR",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy cuộc hội thoại: NOT_FOUND",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description =
                                "AI đang tạm tắt hoặc buổi phỏng vấn đã kết thúc: AI_DISABLED,"
                                        + " PRACTICE_ALREADY_DONE",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "429",
                        description = "Đã đạt hạn mức AI trong ngày kèm giờ reset: RATE_LIMITED",
                        content =
                                @Content(
                                        mediaType = "application/json",
                                        schema = @Schema(implementation = ErrorResponse.class)))
            })
    @PostMapping(value = "/{id}/messages/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public ResponseEntity<SseEmitter> streamMessage(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @Valid @RequestBody SendChatMessageRequest request) {
        SseEmitter emitter = chatService.streamMessage(principal.getId(), id, request);
        // Without this, nginx buffers the events and the answer only appears once complete.
        return ResponseEntity.ok().header("X-Accel-Buffering", "no").body(emitter);
    }
}
