package com.rikkei.jobs.common.exception;

import org.springframework.http.HttpStatus;

/**
 * Thrown when the configured AI provider fails to return valid structured JSON after the single
 * allowed retry. Maps to HTTP 502 with code AI_INVALID_RESPONSE.
 */
public class AiInvalidResponseException extends ApiException {

    private static final long serialVersionUID = 1L;

    public AiInvalidResponseException() {
        super(
                "AI_INVALID_RESPONSE",
                "AI trả về dữ liệu không hợp lệ. Vui lòng thử lại sau.",
                HttpStatus.BAD_GATEWAY);
    }
}
