package com.rikkei.jobs.assessment.service;

import com.rikkei.jobs.assessment.dto.request.CreateEvaluationRequest;
import com.rikkei.jobs.assessment.dto.request.UpdateEvaluationRequest;
import com.rikkei.jobs.assessment.dto.response.EvaluationResponse;
import java.util.Optional;
import java.util.Set;
import java.util.function.Supplier;

public interface EvaluationService {
    EvaluationResponse createEvaluation(CreateEvaluationRequest request, Long mentorId);

    void updateEvaluation(Long evaluationId, Long mentorId, UpdateEvaluationRequest request);

    void submitEvaluation(Long evaluationId, Long mentorId);

    EvaluationResponse getEvaluation(Long evaluationId, Long mentorId);

    Optional<EvaluationResponse> findExistingInternshipEvaluation(
            Long mentorId, Long userId, String batchId);

    EvaluationResponse findOrCreateInternshipEvaluation(
            Supplier<Long> templateIdSupplier, Long mentorId, Long userId, String batchId);

    EvaluationResponse findOrCreateInternshipEvaluation(
            Supplier<Long> templateIdSupplier,
            Long mentorId,
            Long userId,
            String batchId,
            Set<String> allCandidateBatchIds);
}
