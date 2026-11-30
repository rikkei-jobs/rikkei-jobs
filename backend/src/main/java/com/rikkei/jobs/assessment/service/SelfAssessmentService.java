package com.rikkei.jobs.assessment.service;

import com.rikkei.jobs.assessment.dto.request.SelfAssessmentRequest;
import com.rikkei.jobs.assessment.dto.response.SelfAssessmentSubmissionResponse;
import com.rikkei.jobs.assessment.dto.response.SelfAssessmentTemplateResponse;
import com.rikkei.jobs.assessment.dto.response.SkillComparisonResponse;
import java.util.List;

public interface SelfAssessmentService {

    SelfAssessmentTemplateResponse getTemplate(Long userId);

    SelfAssessmentSubmissionResponse submitAssessment(Long userId, SelfAssessmentRequest request);

    List<SkillComparisonResponse> getSkillComparison(Long userId);
}
