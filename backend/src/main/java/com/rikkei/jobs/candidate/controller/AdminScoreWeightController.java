package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.ScoreWeightDto;
import com.rikkei.jobs.candidate.dto.UpdateScoreWeightsRequest;
import com.rikkei.jobs.candidate.service.AdminScoreWeightService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** NT-12: ADMIN-only management of the four DG-03 source weights (total must equal 100). */
@Tag(name = "Admin Score Weights", description = "ADMIN quản lý trọng số nguồn điểm (NT-12)")
@RestController
@RequestMapping("/api/v1/admin/score-weights")
public class AdminScoreWeightController {

    private static final String FORBIDDEN_DOC =
            "Không có quyền ADMIN hoặc yêu cầu đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD";

    private final AdminScoreWeightService scoreWeightService;

    public AdminScoreWeightController(AdminScoreWeightService scoreWeightService) {
        this.scoreWeightService = scoreWeightService;
    }

    @Operation(
            summary = "Lấy 4 trọng số nguồn điểm",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách trọng số theo nguồn",
                        content =
                                @Content(
                                        array =
                                                @ArraySchema(
                                                        schema =
                                                                @Schema(
                                                                        implementation =
                                                                                ScoreWeightDto
                                                                                        .class)))),
                @ApiResponse(
                        responseCode = "403",
                        description = FORBIDDEN_DOC,
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping
    public List<ScoreWeightDto> getWeights() {
        return scoreWeightService.getWeights();
    }

    @Operation(
            summary = "Lưu bộ trọng số mới (tổng phải bằng 100)",
            description =
                    "Đủ 4 nguồn LMS/EXAM/INTERNSHIP/MENTOR và tổng đúng 100 nếu không trả 400"
                            + " VALIDATION_ERROR. Lưu hợp lệ thì tính lại điểm composite cho mọi ứng viên.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Bộ trọng số vừa lưu",
                        content =
                                @Content(
                                        array =
                                                @ArraySchema(
                                                        schema =
                                                                @Schema(
                                                                        implementation =
                                                                                ScoreWeightDto
                                                                                        .class)))),
                @ApiResponse(
                        responseCode = "400",
                        description =
                                "Tổng trọng số khác 100 hoặc nguồn không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = FORBIDDEN_DOC,
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping
    public List<ScoreWeightDto> updateWeights(
            @Valid @RequestBody UpdateScoreWeightsRequest request) {
        return scoreWeightService.updateWeights(request);
    }
}
