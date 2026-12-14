package com.rikkei.jobs.candidate.dto;

import java.time.LocalDate;

/** Certificate entry returned by the HS-02 profile API. */
public record CertificateResponse(
        Long id,
        String name,
        String issuer,
        LocalDate issuedAt,
        LocalDate expiresAt,
        String fileUrl,
        String fileType) {}
