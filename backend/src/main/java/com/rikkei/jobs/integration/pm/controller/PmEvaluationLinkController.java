package com.rikkei.jobs.integration.pm.controller;

import com.rikkei.jobs.common.exception.InvalidServiceKeyException;
import com.rikkei.jobs.integration.pm.dto.CreateEvaluationLinkRequest;
import com.rikkei.jobs.integration.pm.dto.CreateEvaluationLinkResponse;
import com.rikkei.jobs.integration.pm.dto.ResolveEvaluationLinkResponse;
import com.rikkei.jobs.integration.pm.service.EvaluationLinkService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
public class PmEvaluationLinkController {

    private final EvaluationLinkService evaluationLinkService;
    private final String serviceKey;

    public PmEvaluationLinkController(
            EvaluationLinkService evaluationLinkService,
            @Value("${external.api.service-key}") String serviceKey) {
        this.evaluationLinkService = evaluationLinkService;
        this.serviceKey = serviceKey;
    }

    @Operation(summary = "LMS-PM tạo link đánh giá mentor")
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

    @Operation(summary = "Xác thực link và cấp phiên mentor")
    @GetMapping("/api/v1/evaluate/{token}")
    public ResponseEntity<ResolveEvaluationLinkResponse> resolveLink(@PathVariable String token) {

        return ResponseEntity.ok(evaluationLinkService.resolveLink(token));
    }

    private static boolean secureEquals(String expected, String actual) {

        if (expected == null || actual == null) {
            return false;
        }

        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8), actual.getBytes(StandardCharsets.UTF_8));
    }
}
