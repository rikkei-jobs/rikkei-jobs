package com.rikkei.jobs.assessment.service;

import com.rikkei.jobs.assessment.dto.response.MentorCandidateSummaryResponse;
import com.rikkei.jobs.assessment.dto.response.MentorEvaluationTasksResponse;
import com.rikkei.jobs.assessment.model.EvaluationContext;

public interface MentorEvaluationService {
    MentorEvaluationTasksResponse getEvaluationTasks(
            Long mentorId, String mentorEmail, EvaluationContext context, String batchId);

    MentorCandidateSummaryResponse getCandidateSummary(
            Long mentorId,
            String mentorEmail,
            EvaluationContext context,
            Long userId,
            String batchId,
            Long interviewRoundId);
}
