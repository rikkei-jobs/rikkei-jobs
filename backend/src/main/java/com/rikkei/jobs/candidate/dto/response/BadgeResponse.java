package com.rikkei.jobs.candidate.dto;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.OffsetDateTime;

public class BadgeResponse {

    private Long id;
    private String code;
    private String name;
    private String icon;
    private OffsetDateTime grantedAt;
    private OffsetDateTime revokedAt;
    private boolean active;
    private JsonNode rule;

    public BadgeResponse(
            Long id,
            String code,
            String name,
            String icon,
            OffsetDateTime grantedAt,
            OffsetDateTime revokedAt,
            JsonNode rule) {
        this.id = id;
        this.code = code;
        this.name = name;
        this.icon = icon;
        this.grantedAt = grantedAt;
        this.revokedAt = revokedAt;
        this.active = revokedAt == null;
        this.rule = rule;
    }

    public Long getId() {
        return id;
    }

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    public String getIcon() {
        return icon;
    }

    public OffsetDateTime getGrantedAt() {
        return grantedAt;
    }

    public OffsetDateTime getRevokedAt() {
        return revokedAt;
    }

    public boolean isActive() {
        return active;
    }

    public JsonNode getRule() {
        return rule;
    }
}
