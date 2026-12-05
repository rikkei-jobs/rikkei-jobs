package com.rikkei.jobs.candidate.dto;

import java.util.List;

/** Public profile page data reached by scanning the QR code on an exported CV (HS-04). */
public record PublicProfileResponse(
        boolean publicVisible,
        String fullName,
        String headline,
        String summary,
        List<VerifiedSkillItem> verifiedSkills,
        List<InternshipItem> internships) {

    public PublicProfileResponse {
        verifiedSkills = verifiedSkills == null ? List.of() : List.copyOf(verifiedSkills);
        internships = internships == null ? List.of() : List.copyOf(internships);
    }

    /** Only skills with a verified score are exposed on the public page. */
    public record VerifiedSkillItem(String code, String name, int score, String level) {}

    /** Verified internship batches synced from PM. */
    public record InternshipItem(
            String batchName,
            String topicName,
            String groupName,
            String period,
            String mentorEmail) {}
}
