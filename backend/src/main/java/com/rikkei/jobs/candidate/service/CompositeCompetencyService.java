package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.SkillSourceContributionDto;
import com.rikkei.jobs.candidate.model.CandidateTarget;
import com.rikkei.jobs.candidate.model.EvidenceSource;
import com.rikkei.jobs.candidate.model.ScoreAdjustment;
import com.rikkei.jobs.candidate.model.ScoreWeight;
import com.rikkei.jobs.candidate.model.SkillEvidence;
import com.rikkei.jobs.candidate.model.SkillLevel;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.repository.CandidateTargetRepository;
import com.rikkei.jobs.candidate.repository.PositionSkillRepository;
import com.rikkei.jobs.candidate.repository.ScoreAdjustmentRepository;
import com.rikkei.jobs.candidate.repository.ScoreWeightRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.company.dto.JobSkillRequirementDto;
import com.rikkei.jobs.company.service.JobQueryService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class CompositeCompetencyService {

    private static final int SCORE_SCALE = 2;
    private static final BigDecimal ZERO = BigDecimal.ZERO;

    private static final List<EvidenceSource> COMPOSITE_SOURCES =
            List.of(
                    EvidenceSource.LMS,
                    EvidenceSource.EXAM,
                    EvidenceSource.INTERNSHIP,
                    EvidenceSource.MENTOR);

    private final SkillEvidenceRepository skillEvidenceRepository;
    private final SkillScoreRepository skillScoreRepository;
    private final ScoreWeightRepository scoreWeightRepository;
    private final ScoreAdjustmentRepository scoreAdjustmentRepository;
    private final CandidateTargetRepository candidateTargetRepository;
    private final PositionSkillRepository positionSkillRepository;
    private final JobQueryService jobQueryService;
    private final SkillCatalogService skillCatalogService;
    private final Clock clock;

    public CompositeCompetencyService(
            SkillEvidenceRepository skillEvidenceRepository,
            SkillScoreRepository skillScoreRepository,
            ScoreWeightRepository scoreWeightRepository,
            ScoreAdjustmentRepository scoreAdjustmentRepository,
            CandidateTargetRepository candidateTargetRepository,
            PositionSkillRepository positionSkillRepository,
            JobQueryService jobQueryService,
            SkillCatalogService skillCatalogService,
            Clock clock) {
        this.skillEvidenceRepository = skillEvidenceRepository;
        this.skillScoreRepository = skillScoreRepository;
        this.scoreWeightRepository = scoreWeightRepository;
        this.scoreAdjustmentRepository = scoreAdjustmentRepository;
        this.candidateTargetRepository = candidateTargetRepository;
        this.positionSkillRepository = positionSkillRepository;
        this.jobQueryService = jobQueryService;
        this.skillCatalogService = skillCatalogService;
        this.clock = clock;
    }

    @Transactional(rollbackFor = Exception.class)
    public int recomputeComposite(Long userId) {
        OffsetDateTime now = OffsetDateTime.now(clock);

        List<SkillEvidence> evidences =
                skillEvidenceRepository.findByUserIdOrderByRecordedAtDesc(userId);

        Map<Integer, List<SkillEvidence>> evidencesBySkill =
                evidences.stream()
                        .filter(SkillEvidence::isVerified)
                        .filter(e -> e.getSource() != EvidenceSource.SELF)
                        .collect(Collectors.groupingBy(SkillEvidence::getSkillId));

        Map<String, BigDecimal> sourceWeights = loadSourceWeights();
        Map<Integer, BigDecimal> adjustments = loadActiveAdjustments(userId);
        Map<Integer, SkillScore> existingScores =
                skillScoreRepository.findByUserId(userId).stream()
                        .collect(
                                Collectors.toMap(
                                        SkillScore::getSkillId,
                                        Function.identity(),
                                        (first, second) -> first));

        Set<Integer> skillIds = new HashSet<>();
        // Include SELF-only skills and existing skill_scores so removed overrides or stale
        // verified scores are cleared/deleted cleanly without leaving orphan rows.
        evidences.stream().map(SkillEvidence::getSkillId).forEach(skillIds::add);
        skillIds.addAll(adjustments.keySet());
        skillIds.addAll(existingScores.keySet());

        List<SkillScore> toSave = new ArrayList<>();
        List<SkillScore> toDelete = new ArrayList<>();
        int updatedCount = 0;

        for (Integer skillId : skillIds) {
            BigDecimal score = adjustments.get(skillId);
            if (score == null) {
                score =
                        calculateCompositeScore(
                                evidencesBySkill.getOrDefault(skillId, List.of()),
                                sourceWeights,
                                now);
            }

            SkillScore existing = existingScores.get(skillId);
            if (score == null) {
                if (existing == null) {
                    continue;
                }
                if (existing.getSelfScore() == null) {
                    toDelete.add(existing);
                } else {
                    existing.update(null, existing.getSelfScore(), null, now);
                    toSave.add(existing);
                }
            } else {
                BigDecimal normalizedScore = score.setScale(SCORE_SCALE, RoundingMode.HALF_UP);
                SkillScore target = existing != null ? existing : new SkillScore(userId, skillId);
                target.update(
                        normalizedScore,
                        target.getSelfScore(),
                        SkillLevel.fromScore(normalizedScore),
                        now);
                toSave.add(target);
                updatedCount++;
            }
        }

        if (!toDelete.isEmpty()) {
            skillScoreRepository.deleteAll(toDelete);
        }
        if (!toSave.isEmpty()) {
            skillScoreRepository.saveAll(toSave);
        }

        return updatedCount;
    }

    private Optional<BigDecimal> calculateSourceScore(
            Collection<SkillEvidence> evidences, EvidenceSource source, OffsetDateTime now) {
        List<SkillScoreCalculator.Input> inputs =
                evidences.stream()
                        .filter(e -> e.getSource() == source)
                        .filter(SkillEvidence::isVerified)
                        .map(
                                e ->
                                        new SkillScoreCalculator.Input(
                                                e.getScore(), e.getWeight(), e.getRecordedAt()))
                        .toList();

        if (inputs.isEmpty()) {
            return Optional.empty();
        }
        return SkillScoreCalculator.verifiedScore(inputs, now);
    }

    private BigDecimal calculateCompositeScore(
            Collection<SkillEvidence> evidences,
            Map<String, BigDecimal> sourceWeights,
            OffsetDateTime now) {
        BigDecimal numerator = ZERO;
        BigDecimal denominator = ZERO;

        for (EvidenceSource source : COMPOSITE_SOURCES) {
            Optional<BigDecimal> sourceScore = calculateSourceScore(evidences, source, now);
            BigDecimal sourceWeight = sourceWeights.get(source.name());
            if (sourceScore.isEmpty() || sourceWeight == null || sourceWeight.signum() <= 0) {
                continue;
            }
            numerator = numerator.add(sourceScore.get().multiply(sourceWeight));
            denominator = denominator.add(sourceWeight);
        }

        if (denominator.signum() == 0) {
            return null;
        }
        return numerator.divide(denominator, SCORE_SCALE, RoundingMode.HALF_UP);
    }

    private Map<String, BigDecimal> loadSourceWeights() {
        Map<String, BigDecimal> weights = new HashMap<>();
        for (ScoreWeight weight : scoreWeightRepository.findAll()) {
            if (weight.getWeight() != null) {
                weights.put(weight.getSource(), BigDecimal.valueOf(weight.getWeight()));
            }
        }
        return weights;
    }

    private Map<Integer, BigDecimal> loadActiveAdjustments(Long userId) {
        Map<Integer, ScoreAdjustment> latest = new HashMap<>();
        List<ScoreAdjustment> adjustments =
                scoreAdjustmentRepository.findByUserIdAndRemovedAtIsNull(userId);
        for (ScoreAdjustment adjustment : adjustments) {
            latest.merge(
                    adjustment.getSkillId(),
                    adjustment,
                    (oldValue, newValue) ->
                            oldValue.getCreatedAt().isAfter(newValue.getCreatedAt())
                                    ? oldValue
                                    : newValue);
        }

        Map<Integer, BigDecimal> result = new HashMap<>();
        latest.forEach((skillId, adjustment) -> result.put(skillId, adjustment.getNewScore()));
        return result;
    }

    public Optional<BigDecimal> calculateOverallScore(Long userId) {
        List<Integer> targetSkillIds = findTargetSkillIds(userId);
        if (targetSkillIds.isEmpty()) {
            return Optional.empty();
        }

        Map<Integer, BigDecimal> scores =
                skillScoreRepository.findByUserId(userId).stream()
                        .filter(s -> s.getVerifiedScore() != null)
                        .collect(
                                Collectors.toMap(
                                        SkillScore::getSkillId,
                                        SkillScore::getVerifiedScore,
                                        (first, second) -> first));

        BigDecimal total = ZERO;
        for (Integer skillId : targetSkillIds) {
            total = total.add(scores.getOrDefault(skillId, ZERO));
        }

        return Optional.of(
                total.divide(
                        BigDecimal.valueOf(targetSkillIds.size()),
                        SCORE_SCALE,
                        RoundingMode.HALF_UP));
    }

    private List<Integer> findTargetSkillIds(Long userId) {
        Optional<CandidateTarget> optionalTarget = candidateTargetRepository.findById(userId);
        if (optionalTarget.isEmpty()) {
            return List.of();
        }

        CandidateTarget target = optionalTarget.get();
        if (target.getPositionId() != null) {
            return positionSkillRepository.findByPositionId(target.getPositionId()).stream()
                    .map(positionSkill -> positionSkill.getSkillId())
                    .distinct()
                    .toList();
        }

        if (target.getJobId() != null) {
            List<String> skillCodes =
                    jobQueryService.getJobRequiredSkills(target.getJobId()).stream()
                            .map(JobSkillRequirementDto::skillCode)
                            .distinct()
                            .toList();
            if (skillCodes.isEmpty()) {
                return List.of();
            }
            return skillCatalogService.findByCodes(skillCodes).values().stream()
                    .map(SkillDto::id)
                    .distinct()
                    .toList();
        }

        return List.of();
    }

    public Map<Integer, List<SkillSourceContributionDto>> getSourceContributions(
            Long userId, Collection<Integer> skillIds) {
        if (skillIds == null || skillIds.isEmpty()) {
            return Map.of();
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        Set<Integer> requestedSkillIds = new HashSet<>(skillIds);

        Map<Integer, List<SkillEvidence>> evidencesBySkill =
                skillEvidenceRepository.findByUserIdOrderByRecordedAtDesc(userId).stream()
                        .filter(e -> requestedSkillIds.contains(e.getSkillId()))
                        .filter(SkillEvidence::isVerified)
                        .filter(e -> e.getSource() != EvidenceSource.SELF)
                        .collect(Collectors.groupingBy(SkillEvidence::getSkillId));

        Map<String, BigDecimal> weights = loadSourceWeights();
        Map<Integer, List<SkillSourceContributionDto>> result = new HashMap<>();

        for (Integer skillId : requestedSkillIds) {
            List<SkillEvidence> evidences = evidencesBySkill.getOrDefault(skillId, List.of());
            Map<EvidenceSource, BigDecimal> sourceScores = new EnumMap<>(EvidenceSource.class);
            BigDecimal totalWeight = ZERO;

            for (EvidenceSource source : COMPOSITE_SOURCES) {
                Optional<BigDecimal> score = calculateSourceScore(evidences, source, now);
                BigDecimal weight = weights.get(source.name());
                if (score.isPresent() && weight != null && weight.signum() > 0) {
                    sourceScores.put(source, score.get());
                    totalWeight = totalWeight.add(weight);
                }
            }

            if (totalWeight.signum() == 0) {
                result.put(skillId, List.of());
                continue;
            }

            List<SkillSourceContributionDto> contributions = new ArrayList<>();
            for (EvidenceSource source : COMPOSITE_SOURCES) {
                BigDecimal score = sourceScores.get(source);
                if (score == null) {
                    continue;
                }
                BigDecimal weight = weights.get(source.name());
                BigDecimal contribution =
                        score.multiply(weight)
                                .divide(totalWeight, SCORE_SCALE, RoundingMode.HALF_UP);
                contributions.add(
                        new SkillSourceContributionDto(source.name(), score, weight, contribution));
            }
            result.put(skillId, List.copyOf(contributions));
        }

        return Map.copyOf(result);
    }

    public Set<Integer> getActiveAdjustmentSkillIds(Long userId) {
        return scoreAdjustmentRepository.findByUserIdAndRemovedAtIsNull(userId).stream()
                .map(ScoreAdjustment::getSkillId)
                .collect(Collectors.toUnmodifiableSet());
    }
}
