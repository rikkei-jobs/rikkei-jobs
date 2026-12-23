package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.CvAiSnapshot;

/**
 * Public seam of the candidate module for AI-02 (Rule 14). The ai module builds its prompt from the
 * snapshot returned here and, on accept, asks the candidate module to write the text into the
 * candidate-owned tables. Ownership is always verified: foreign or unknown IDs raise 404.
 */
public interface CandidateCvAiService {

    /**
     * Profile data allowed for AI rewriting of one CV section. {@code section} is {@code SUMMARY}
     * or {@code PROJECT}; {@code projectId} is required for PROJECT and must belong to the
     * candidate.
     */
    CvAiSnapshot buildSnapshot(Long userId, Long cvId, String section, Long projectId);

    /** Writes the accepted text into the profile summary or the project description. */
    void applyText(Long userId, Long cvId, String section, Long projectId, String text);

    /** Raises 404 when the CV does not exist or belongs to another candidate. */
    void assertCvOwned(Long userId, Long cvId);
}
