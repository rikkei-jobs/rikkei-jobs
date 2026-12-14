package com.rikkei.jobs.candidate.dto;

import java.util.List;

/**
 * Immutable snapshot of the profile facts that AI-02 is allowed to use when rewriting one CV
 * section. Built and owned by the candidate module and passed across the module boundary (Rule 14).
 * Nothing in this record is invented: every field comes from the candidate's own verified profile.
 */
public record CvAiSnapshot(
        Long cvId,
        String section,
        Long projectId,
        String currentText,
        String headline,
        String targetPosition,
        List<Skill> skills,
        List<String> educations,
        List<String> certificates,
        List<String> internships,
        Project project) {

    public CvAiSnapshot {
        skills = skills == null ? List.of() : List.copyOf(skills);
        educations = educations == null ? List.of() : List.copyOf(educations);
        certificates = certificates == null ? List.of() : List.copyOf(certificates);
        internships = internships == null ? List.of() : List.copyOf(internships);
    }

    /** One competency row; {@code verified} mirrors HS-01 verified scores. */
    public record Skill(String code, String name, Integer score, String level, boolean verified) {}

    /** The project being rewritten; null for the SUMMARY section. */
    public record Project(
            Long id,
            String name,
            String role,
            String techStack,
            String description,
            String repoUrl,
            String demoUrl,
            boolean verified) {}
}
