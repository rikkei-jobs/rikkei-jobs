package com.rikkei.jobs.candidate.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.candidate.dto.response.BadgeRuleDto;

final class BadgeRuleParser {

    private BadgeRuleParser() {}

    static BadgeRuleDto parse(ObjectMapper objectMapper, String rawRule) {
        if (rawRule == null || rawRule.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(rawRule, BadgeRuleDto.class);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Không thể phân tích quy tắc huy hiệu JSONB", ex);
        }
    }
}
