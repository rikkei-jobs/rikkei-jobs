
package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.assessment.model.Skill;
import com.rikkei.jobs.assessment.repository.SkillRepository;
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
import com.rikkei.jobs.company.model.JobSkill;
import com.rikkei.jobs.company.repository.JobSkillRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.Comparator;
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
public class CompositeCompetencyService {

    private static final int SCORE_SCALE = 2;
    private static final BigDecimal ZERO = BigDecimal.ZERO;

    private static final List<EvidenceSource> COMPOSITE_SOURCES = List.of(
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
    private final JobSkillRepository jobSkillRepository;
    private final SkillRepository skillRepository;
    private final Clock clock;

    public CompositeCompetencyService(
        SkillEvidenceRepository skillEvidenceRepository,
        SkillScoreRepository skillScoreRepository,
        ScoreWeightRepository scoreWeightRepository,
        ScoreAdjustmentRepository scoreAdjustmentRepository,
        CandidateTargetRepository candidateTargetRepository,
        PositionSkillRepository positionSkillRepository,
        JobSkillRepository jobSkillRepository,
        SkillRepository skillRepository,
        Clock clock) {
        this.skillEvidenceRepository = skillEvidenceRepository;
        this.skillScoreRepository = skillScoreRepository;
        this.scoreWeightRepository = scoreWeightRepository;
        this.scoreAdjustmentRepository = scoreAdjustmentRepository;
        this.candidateTargetRepository = candidateTargetRepository;
        this.positionSkillRepository = positionSkillRepository;
        this.jobSkillRepository = jobSkillRepository;
        this.skillRepository = skillRepository;
        this.clock = clock;
    }

    @Transactional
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

        Set<Integer> skillIds = new HashSet<>();

        // Bao gồm cả kỹ năng chỉ có SELF evidence để xóa verified_score cũ
        // nhưng không làm mất self_score.
        evidences.stream()
            .map(SkillEvidence::getSkillId)
            .forEach(skillIds::add);

        skillIds.addAll(adjustments.keySet());

        int updatedCount = 0;

        for (Integer skillId : skillIds) {
            BigDecimal score = adjustments.get(skillId);

            if (score == null) {
                score = calculateCompositeScore(
                    evidencesBySkill.getOrDefault(skillId, List.of()),
                    sourceWeights,
                    now);
            }

            Optional<SkillScore> existing =
                skillScoreRepository.findById(
                    new com.rikkei.jobs.candidate.model.SkillScoreId(
                        userId,
                        skillId));

            SkillScore skillScore = existing.orElseGet(
                () -> new SkillScore(userId, skillId));

            if (score == null) {
                skillScore.update(
                    null,
                    skillScore.getSelfScore(),
                    null,
                    now);
            } else {
                skillScore.update(
                    score,
                    skillScore.getSelfScore(),
                    SkillLevel.fromScore(score),
                    now);

                updatedCount++;
            }

            skillScoreRepository.save(skillScore);
        }

        return updatedCount;
    }

    private Optional<BigDecimal> calculateSourceScore(
        Collection<SkillEvidence> evidences,
        EvidenceSource source,
        OffsetDateTime now) {

        List<SkillScoreCalculator.Input> inputs =
            evidences.stream()
                .filter(e -> e.getSource() == source)
                .filter(SkillEvidence::isVerified)
                .map(e -> new SkillScoreCalculator.Input(
                    e.getScore(),
                    e.getWeight(),
                    e.getRecordedAt()))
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
            Optional<BigDecimal> sourceScore =
                calculateSourceScore(evidences, source, now);

            BigDecimal sourceWeight = sourceWeights.get(source.name());

            if (sourceScore.isEmpty()
                || sourceWeight == null
                || sourceWeight.signum() <= 0) {
                continue;
            }

            numerator = numerator.add(
                sourceScore.get().multiply(sourceWeight));

            denominator = denominator.add(sourceWeight);
        }

        if (denominator.signum() == 0) {
            return null;
        }

        return numerator.divide(
            denominator,
            SCORE_SCALE,
            RoundingMode.HALF_UP);
    }

    private Map<String, BigDecimal> loadSourceWeights() {
        Map<String, BigDecimal> weights = new HashMap<>();

        for (ScoreWeight weight : scoreWeightRepository.findAll()) {
            if (weight.getWeight() != null) {
                weights.put(
                    weight.getSource(),
                    BigDecimal.valueOf(weight.getWeight()));
            }
        }

        return weights;
    }

    private Map<Integer, BigDecimal> loadActiveAdjustments(Long userId) {
        Map<Integer, ScoreAdjustment> latest = new HashMap<>();

        List<ScoreAdjustment> adjustments =
            scoreAdjustmentRepository.findByUserIdAndRemovedAtIsNull(userId);

        for (ScoreAdjustment adjustment : adjustments) {
            Integer skillId = Math.toIntExact(adjustment.getSkillId());

            latest.merge(
                skillId,
                adjustment,
                (oldValue, newValue) ->
                    oldValue.getCreatedAt().isAfter(newValue.getCreatedAt())
                        ? oldValue
                        : newValue);
        }

        Map<Integer, BigDecimal> result = new HashMap<>();

        latest.forEach((skillId, adjustment) ->
            result.put(
                skillId,
                BigDecimal.valueOf(adjustment.getNewScore())));

        return result;
    }

    @Transactional(readOnly = true)
    public Optional<BigDecimal> calculateOverallScore(Long userId) {
        List<Integer> targetSkillIds = findTargetSkillIds(userId);

        if (targetSkillIds.isEmpty()) {
            return Optional.empty();
        }

        Map<Integer, BigDecimal> scores =
            skillScoreRepository.findByUserId(userId).stream()
                .filter(s -> s.getVerifiedScore() != null)
                .collect(Collectors.toMap(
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
        Optional<CandidateTarget> optionalTarget =
            candidateTargetRepository.findById(userId);

        if (optionalTarget.isEmpty()) {
            return List.of();
        }

        CandidateTarget target = optionalTarget.get();

        if (target.getPositionId() != null) {
            return positionSkillRepository
                .findByPositionId(target.getPositionId())
                .stream()
                .map(positionSkill -> positionSkill.getSkillId())
                .distinct()
                .toList();
        }

        if (target.getJobId() != null) {
            List<String> skillCodes =
                jobSkillRepository.findByJobId(target.getJobId())
                    .stream()
                    .map(JobSkill::getSkillCode)
                    .distinct()
                    .toList();

            if (skillCodes.isEmpty()) {
                return List.of();
            }

            return skillRepository.findByCodeIn(skillCodes)
                .stream()
                .map(Skill::getId)
                .distinct()
                .toList();
        }

        return List.of();
    }

    @Transactional(readOnly = true)
    public Map<Integer, List<SkillSourceContributionDto>> getSourceContributions(
        Long userId,
        Collection<Integer> skillIds
    ) {
        if (skillIds.isEmpty()) {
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
            List<SkillEvidence> evidences =
                evidencesBySkill.getOrDefault(skillId, List.of());

            Map<EvidenceSource, BigDecimal> sourceScores =
                new java.util.EnumMap<>(EvidenceSource.class);

            BigDecimal totalWeight = ZERO;

            for (EvidenceSource source : COMPOSITE_SOURCES) {
                Optional<BigDecimal> score =
                    calculateSourceScore(evidences, source, now);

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

            List<SkillSourceContributionDto> contributions =
                new java.util.ArrayList<>();

            for (EvidenceSource source : COMPOSITE_SOURCES) {
                BigDecimal score = sourceScores.get(source);

                if (score == null) {
                    continue;
                }

                BigDecimal weight = weights.get(source.name());

                BigDecimal contribution = score.multiply(weight)
                    .divide(totalWeight, SCORE_SCALE, RoundingMode.HALF_UP);

                contributions.add(new SkillSourceContributionDto(
                    source.name(),
                    score,
                    weight,
                    contribution
                ));
            }

            result.put(skillId, List.copyOf(contributions));
        }

        return Map.copyOf(result);
    }

    @Transactional(readOnly = true)
    public Set<Integer> getActiveAdjustmentSkillIds(Long userId) {
        return scoreAdjustmentRepository
            .findByUserIdAndRemovedAtIsNull(userId)
            .stream()
            .map(adjustment -> Math.toIntExact(adjustment.getSkillId()))
            .collect(Collectors.toUnmodifiableSet());
    }
}
