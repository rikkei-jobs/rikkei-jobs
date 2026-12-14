package com.rikkei.jobs.ai.dto;

/** One anti-fabrication warning attached to an AI draft. */
public record AiDraftWarning(String kind, String value) {

    public static final String KIND_UNSUPPORTED_CLAIM = "UNSUPPORTED_CLAIM";
    public static final String KIND_NUMERIC_CLAIM = "NUMERIC_CLAIM";
}
