package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.CandidateInternshipView;
import java.util.List;

/**
 * Dependency-inverted seam for the internship module (Rule 14). The candidate module declares what
 * it needs to render a CV and the public profile page; the internship module provides the
 * implementation, so no candidate -> internship source dependency is introduced.
 */
public interface CandidateInternshipProvider {

    /** Stored (previously synced) internship batches of one candidate, newest first. */
    List<CandidateInternshipView> findInternships(Long candidateUserId);
}
