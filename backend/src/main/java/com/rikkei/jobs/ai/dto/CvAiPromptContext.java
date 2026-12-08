package com.rikkei.jobs.ai.dto;

import com.rikkei.jobs.candidate.dto.CvAiSnapshot;
import java.util.List;

/**
 * Everything one draft generation may use: the candidate profile snapshot plus, when the candidate
 * picked a JD, that JD's required skills. Serialized verbatim into {@code
 * ai_drafts.input_snapshot}.
 */
public record CvAiPromptContext(CvAiSnapshot snapshot, List<AiJobSkill> jobSkills) {

    public CvAiPromptContext {
        jobSkills = jobSkills == null ? List.of() : List.copyOf(jobSkills);
    }
}
