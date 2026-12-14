package com.rikkei.jobs.candidate.dto.response;

import java.time.OffsetDateTime;

/** Candidate badge award/revocation history item returned by GET /profiles/{userId}/badges. */
public record BadgeResponse(
        Long id,
        String code,
        String name,
        String icon,
        OffsetDateTime grantedAt,
        OffsetDateTime revokedAt,
        boolean active,
        BadgeRuleDto rule) {}
