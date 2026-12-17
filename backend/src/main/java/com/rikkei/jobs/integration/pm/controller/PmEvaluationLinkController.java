package com.rikkei.jobs.integration.pm.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.exception.InvalidServiceKeyException;
import com.rikkei.jobs.integration.pm.dto.CreateEvaluationLinkRequest;
import com.rikkei.jobs.integration.pm.dto.CreateEvaluationLinkResponse;
import com.rikkei.jobs.integration.pm.dto.ResolveEvaluationLinkResponse;
import com.rikkei.jobs.integration.pm.service.EvaluationLinkService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/** REST controller for issuing and resolving signed-in mentor evaluation links from lms-pm. */
@RestController
@Tag(
        name = "PM Evaluation Links",
        description = "Tạo và xác thực liên kết đánh giá thực tập dành cho mentor từ lms-pm")
public class PmEvaluationLinkController {

    private final EvaluationLinkService evaluationLinkService;
    private final String serviceKey;

    public PmEvaluationLinkController(
            EvaluationLinkService evaluationLinkService,
            @Value("${external.api.service-key}") String serviceKey) {
        this.evaluationLinkService = evaluationLinkService;
        this.serviceKey = serviceKey;
    }

    @Operation(
            summary = "LMS-PM tạo link đánh giá mentor",
            description =
                    "Hệ thống lms-pm gọi để tạo liên kết đánh giá một chạm cho mentor đã được"
                            + " phân công thực tập sinh trong batchId. Yêu cầu header X-Service-Key"
                            + " hợp lệ.")
    @ApiResponses({
        @ApiResponse(
                responseCode = "201",
                description = "Tạo link đánh giá thành công",
                content =
                        @Content(
                                schema =
                                        @Schema(
                                                implementation =
                                                        CreateEvaluationLinkResponse.class))),
        @ApiResponse(
                responseCode = "400",
                description = "Dữ liệu đầu vào không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Thiếu hoặc sai X-Service-Key: INVALID_SERVICE_KEY",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description =
                        "Không tìm thấy ứng viên hoặc mentor chưa được phân công vào đợt thực tập: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    @PostMapping("/api/v1/integrations/pm/evaluation-links")
    public ResponseEntity<CreateEvaluationLinkResponse> createLink(
            @RequestHeader(value = "X-Service-Key", required = false) String suppliedKey,
            @Valid @RequestBody CreateEvaluationLinkRequest request) {
        if (!secureEquals(serviceKey, suppliedKey)) {
            throw new InvalidServiceKeyException("Thiếu hoặc sai X-Service-Key");
        }
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(evaluationLinkService.createLink(request));
    }

    @Operation(
            summary = "Xác thực link và cấp phiên mentor",
            description =
                    "Xác thực token từ email lms-pm, tạo hoặc tái sử dụng tài khoản MENTOR, trả về"
                            + " JWT cùng phiếu đánh giá DRAFT/SUBMITTED tương ứng.")
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Xác thực link và khởi tạo phiên đánh giá thành công",
                content =
                        @Content(
                                schema =
                                        @Schema(
                                                implementation =
                                                        ResolveEvaluationLinkResponse.class))),
        @ApiResponse(
                responseCode = "400",
                description = "Token không đúng định dạng URL-safe: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description =
                        "Link không tồn tại hoặc phân công mentor không còn hiệu lực: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "409",
                description = "Email mentor đã được sử dụng bởi vai trò khác: CONFLICT",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "410",
                description = "Link đánh giá đã hết hạn: EVALUATION_LINK_EXPIRED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    @GetMapping("/api/v1/evaluate/{token}")
    public ResponseEntity<ResolveEvaluationLinkResponse> resolveLink(@PathVariable String token) {
        return ResponseEntity.ok(evaluationLinkService.resolveLink(token));
    }

    private static boolean secureEquals(String expected, String actual) {
        if (expected == null || expected.isBlank() || actual == null || actual.isBlank()) {
            return false;
        }
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8), actual.getBytes(StandardCharsets.UTF_8));
    }
}
