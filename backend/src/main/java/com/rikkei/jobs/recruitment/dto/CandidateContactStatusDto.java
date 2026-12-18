package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.ContactAccessVia;

/**
 * Non-PII UT-03 contact unlock status summary for a candidate relative to one company. Deliberately
 * omits {@code email} and {@code phone}.
 */
public record CandidateContactStatusDto(
        boolean canSeeContact,
        ContactAccessVia accessVia,
        ContactRequestResponse latestContactRequest) {

    public static final CandidateContactStatusDto LOCKED =
            new CandidateContactStatusDto(false, null, null);
}
