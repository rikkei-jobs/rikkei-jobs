package com.rikkei.jobs.recruitment.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.JobBoardResponse;
import com.rikkei.jobs.recruitment.service.RecruitmentBoardService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** REST Controller exposing the 6-column Kanban recruitment board per Job Description (UT-04). */
@RestController
@RequestMapping("/api/v1")
@Tag(
        name = "Recruitment - Kanban Board",
        description =
                "Bảng Kanban 6 cột quản lý ứng viên theo từng tin tuyển dụng cho HR và Cán bộ"
                        + " (UT-04)")
public class RecruitmentBoardController {

    private final RecruitmentBoardService recruitmentBoardService;

    public RecruitmentBoardController(RecruitmentBoardService recruitmentBoardService) {
        this.recruitmentBoardService = recruitmentBoardService;
    }

    @Operation(
            summary = "Lấy dữ liệu bảng Kanban 6 cột theo tin tuyển dụng (UT-04)",
            description =
                    "Gom nhóm ứng viên theo 6 trạng thái SUBMITTED, SCREENING, INTERVIEW, OFFER,"
                            + " HIRED, REJECTED trong truy vấn tối ưu (không N+1). HR chỉ xem được"
                            + " JD thuộc công ty mình; STAFF xem ở chế độ chỉ đọc.",
            security = @SecurityRequirement(name = "bearerAuth"),
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Dữ liệu bảng Kanban",
                        content =
                                @Content(
                                        schema = @Schema(implementation = JobBoardResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "ID tin tuyển dụng không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền HR/STAFF hoặc cần đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy JD hoặc ngoài phạm vi công ty: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/jobs/{id}/board")
    @PreAuthorize("hasAnyRole('HR', 'STAFF')")
    public ResponseEntity<JobBoardResponse> getJobBoard(
            @PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(recruitmentBoardService.getJobBoard(id, principal));
    }
}
