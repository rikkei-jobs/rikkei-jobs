package com.rikkei.jobs.candidate.dto;

import jakarta.validation.constraints.AssertTrue;

/** HS-05 publish request. Consent is required and cannot be implied. */
public record PublishProfileRequest(
        @AssertTrue(message = "Bạn cần đồng ý điều khoản công khai hồ sơ trước khi gửi duyệt")
                boolean consent) {}
