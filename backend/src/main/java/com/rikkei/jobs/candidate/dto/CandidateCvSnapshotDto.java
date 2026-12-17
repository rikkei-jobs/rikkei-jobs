package com.rikkei.jobs.candidate.dto;

import java.util.Objects;

/** Owned candidate CV PDF snapshot exposed across the {@code CandidatePublicService} boundary. */
public record CandidateCvSnapshotDto(String filename, String contentType, byte[] content) {

    public CandidateCvSnapshotDto {
        Objects.requireNonNull(filename, "filename must not be null");
        Objects.requireNonNull(contentType, "contentType must not be null");
        content = content == null ? new byte[0] : content.clone();
    }

    @Override
    public byte[] content() {
        return content.clone();
    }
}
