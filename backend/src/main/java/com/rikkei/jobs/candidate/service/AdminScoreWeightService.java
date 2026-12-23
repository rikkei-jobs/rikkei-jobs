package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.CandidateSkillsChangedEvent;
import com.rikkei.jobs.candidate.dto.ScoreWeightDto;
import com.rikkei.jobs.candidate.dto.UpdateScoreWeightsRequest;
import com.rikkei.jobs.candidate.model.ScoreWeight;
import com.rikkei.jobs.candidate.repository.ScoreWeightRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.common.exception.ValidationException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * NT-12: ADMIN management of the DG-03 source weights. The four weights must total exactly 100; a
 * valid save recomputes every candidate composite score.
 */
@Service
@Transactional(readOnly = true)
public class AdminScoreWeightService {

    private static final List<String> KNOWN_SOURCES =
            List.of("LMS", "EXAM", "INTERNSHIP", "MENTOR");
    private static final Set<String> KNOWN_SOURCE_SET = Set.copyOf(KNOWN_SOURCES);

    private final ScoreWeightRepository scoreWeightRepository;
    private final SkillEvidenceRepository skillEvidenceRepository;
    private final CompositeCompetencyService compositeCompetencyService;
    private final ApplicationEventPublisher eventPublisher;

    public AdminScoreWeightService(
            ScoreWeightRepository scoreWeightRepository,
            SkillEvidenceRepository skillEvidenceRepository,
            CompositeCompetencyService compositeCompetencyService,
            ApplicationEventPublisher eventPublisher) {
        this.scoreWeightRepository = scoreWeightRepository;
        this.skillEvidenceRepository = skillEvidenceRepository;
        this.compositeCompetencyService = compositeCompetencyService;
        this.eventPublisher = eventPublisher;
    }

    /** The four source weights in canonical source order (missing rows read as 0). */
    public List<ScoreWeightDto> getWeights() {
        Map<String, Integer> bySource = new LinkedHashMap<>();
        for (ScoreWeight weight : scoreWeightRepository.findAll()) {
            bySource.put(weight.getSource(), weight.getWeight());
        }
        return KNOWN_SOURCES.stream()
                .map(source -> new ScoreWeightDto(source, bySource.getOrDefault(source, 0)))
                .toList();
    }

    /**
     * Replaces all four weights. Rejects unknown/duplicate/missing sources and any total other than
     * 100 with {@code 400 VALIDATION_ERROR}; on success recomputes composite scores.
     */
    @Transactional(rollbackFor = Exception.class)
    public List<ScoreWeightDto> updateWeights(UpdateScoreWeightsRequest request) {
        if (request == null || request.weights() == null || request.weights().isEmpty()) {
            throw new ValidationException("Thiếu danh sách trọng số");
        }
        Map<String, Integer> bySource = new LinkedHashMap<>();
        for (ScoreWeightDto weight : request.weights()) {
            String source = weight.source() == null ? "" : weight.source().trim().toUpperCase();
            if (!KNOWN_SOURCE_SET.contains(source)) {
                throw new ValidationException("Nguồn trọng số không hợp lệ: " + weight.source());
            }
            if (bySource.putIfAbsent(source, weight.weight()) != null) {
                throw new ValidationException("Trùng nguồn trọng số: " + source);
            }
        }
        if (!bySource.keySet().equals(KNOWN_SOURCE_SET)) {
            throw new ValidationException("Phải đủ 4 nguồn trọng số LMS, EXAM, INTERNSHIP, MENTOR");
        }
        int total = bySource.values().stream().mapToInt(Integer::intValue).sum();
        if (total != 100) {
            throw new ValidationException("Tổng trọng số phải bằng 100 (hiện tại: " + total + ")");
        }

        for (String source : KNOWN_SOURCES) {
            ScoreWeight entity =
                    scoreWeightRepository
                            .findById(source)
                            .orElseGet(() -> new ScoreWeight(source, bySource.get(source)));
            entity.updateWeight(bySource.get(source));
            scoreWeightRepository.save(entity);
        }

        for (Long userId : skillEvidenceRepository.findDistinctUserIds()) {
            compositeCompetencyService.recomputeComposite(userId);
            eventPublisher.publishEvent(new CandidateSkillsChangedEvent(userId));
        }
        return getWeights();
    }
}
