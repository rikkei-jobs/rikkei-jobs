package com.rikkei.jobs.recruitment.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.CandidateInvitationDto;
import com.rikkei.jobs.recruitment.service.CandidateInvitationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** REST endpoints for DN-03 candidate job invitations (listing and declining). */
@RestController
@RequestMapping("/api/v1/me/invitations")
@PreAuthorize("hasRole('CANDIDATE')")
@SecurityRequirement(name = "bearerAuth")
@Tag(
        name = "Candidate Invitations",
        description = "Ứng viên xem và từ chối lời mời ứng tuyển từ doanh nghiệp (DN-03)")
public class CandidateInvitationController {

    private final CandidateInvitationService candidateInvitationService;

    public CandidateInvitationController(CandidateInvitationService candidateInvitationService) {
        this.candidateInvitationService = candidateInvitationService;
    }

    @GetMapping
    @Operation(
            summary = "Ứng viên xem danh sách lời mời ứng tuyển",
            description =
                    "Trả về các lời mời ứng tuyển gửi tới ứng viên hiện tại kèm trạng thái và khả năng nộp hồ sơ hiện thời của JD.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Lấy danh sách lời mời thành công",
                content =
                        @Content(
                                array =
                                        @ArraySchema(
                                                schema =
                                                        @Schema(
                                                                implementation =
                                                                        CandidateInvitationDto
                                                                                .class)))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Chỉ dành cho vai trò CANDIDATE hoặc cần đổi mật khẩu: FORBIDDEN,"
                                + " MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public List<CandidateInvitationDto> listMyInvitations(
            @AuthenticationPrincipal UserPrincipal principal) {
        return candidateInvitationService.listMyInvitations(principal);
    }

    @PostMapping("/{id}/decline")
    @Operation(
            summary = "Ứng viên từ chối một lời mời ứng tuyển",
            description =
                    "Chuyển trạng thái lời mời thuộc quyền sở hữu từ SENT sang DECLINED (404 nếu không phải của ứng viên, 409 nếu đã phản hồi hoặc đã ứng tuyển).",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Từ chối lời mời thành công",
                content =
                        @Content(schema = @Schema(implementation = CandidateInvitationDto.class))),
        @ApiResponse(
                responseCode = "400",
                description = "ID lời mời không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Chỉ dành cho vai trò CANDIDATE hoặc cần đổi mật khẩu: FORBIDDEN,"
                                + " MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "Không tìm thấy lời mời ứng tuyển: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "409",
                description =
                        "Lời mời không còn ở trạng thái SENT để từ chối: INVITATION_STATE_CONFLICT",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public CandidateInvitationDto declineInvitation(
            @AuthenticationPrincipal UserPrincipal principal, @PathVariable Long id) {
        return candidateInvitationService.declineInvitation(principal, id);
    }
}
