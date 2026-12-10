package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.CandidateMissingSkillDto;
import com.rikkei.jobs.candidate.dto.ChooseTargetRequest;
import com.rikkei.jobs.candidate.dto.GapAnalysisResponse;
import com.rikkei.jobs.candidate.dto.GapItemDto;
import com.rikkei.jobs.candidate.dto.GapTargetDto;
import com.rikkei.jobs.candidate.dto.TargetPositionDto;
import com.rikkei.jobs.candidate.model.CandidateTarget;
import com.rikkei.jobs.candidate.model.GapResult;
import com.rikkei.jobs.candidate.model.GapTargetType;
import com.rikkei.jobs.candidate.model.PositionSkill;
import com.rikkei.jobs.candidate.model.SkillLevel;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.model.TargetPosition;
import com.rikkei.jobs.candidate.repository.CandidateTargetRepository;
import com.rikkei.jobs.candidate.repository.GapResultRepository;
import com.rikkei.jobs.candidate.repository.PositionSkillRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.candidate.repository.TargetPositionRepository;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.JobDetailDto;
import com.rikkei.jobs.company.dto.JobSkillRequirementDto;
import com.rikkei.jobs.company.service.JobQueryService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * DT-01: selects the candidate target and computes the verified-skill gap against a target position
 * or a job description.
 */
@Service
public class GapAnalysisService {

    private static final String TARGET_NOT_SELECTED = "Chưa chọn vị trí hoặc JD mục tiêu";
    private static final String POSITION_NOT_FOUND = "Không tìm thấy vị trí mục tiêu";
    private static final String INVALID_TARGET =
            "Chỉ được chọn một mục tiêu: positionId hoặc jobId";

    private final TargetPositionRepository targetPositionRepository;
    private final PositionSkillRepository positionSkillRepository;
    private final CandidateTargetRepository candidateTargetRepository;
    private final GapResultRepository gapResultRepository;
    private final GapResultPersistenceService gapResultPersistenceService;
    private final SkillScoreRepository skillScoreRepository;
    private final SkillCatalogService skillCatalogService;
    private final JobQueryService jobQueryService;
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public GapAnalysisService(
            TargetPositionRepository targetPositionRepository,
            PositionSkillRepository positionSkillRepository,
            CandidateTargetRepository candidateTargetRepository,
            GapResultRepository gapResultRepository,
            GapResultPersistenceService gapResultPersistenceService,
            SkillScoreRepository skillScoreRepository,
            SkillCatalogService skillCatalogService,
            JobQueryService jobQueryService,
            JdbcTemplate jdbcTemplate,
            Clock clock) {
        this.targetPositionRepository = targetPositionRepository;
        this.positionSkillRepository = positionSkillRepository;
        this.candidateTargetRepository = candidateTargetRepository;
        this.gapResultRepository = gapResultRepository;
        this.gapResultPersistenceService = gapResultPersistenceService;
        this.skillScoreRepository = skillScoreRepository;
        this.skillCatalogService = skillCatalogService;
        this.jobQueryService = jobQueryService;
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    /** All positions a candidate can pick as a target. */
    @Transactional(readOnly = true)
    public List<TargetPositionDto> listTargetPositions() {
        return targetPositionRepository.findAllByOrderByNameAsc().stream()
                .map(
                        position ->
                                new TargetPositionDto(
                                        position.getId(),
                                        position.getCode(),
                                        position.getName(),
                                        position.getDescription()))
                .toList();
    }

    /** Stores exactly one target (position or job) for the candidate. */
    @Transactional
    public GapTargetDto chooseTarget(Long userId, ChooseTargetRequest request) {
        boolean hasPosition = request.positionId() != null;
        boolean hasJob = request.jobId() != null;
        if (hasPosition == hasJob) {
            throw new ValidationException(INVALID_TARGET);
        }

        lockCandidate(userId);
        OffsetDateTime now = OffsetDateTime.now(clock);
        CandidateTarget target =
                candidateTargetRepository
                        .findById(userId)
                        .orElseGet(() -> new CandidateTarget(userId));

        if (hasPosition) {
            TargetPosition position = requirePosition(request.positionId());
            target.choosePosition(position.getId(), now);
        } else {
            JobDetailDto job = jobQueryService.getOpenJob(request.jobId());
            target.chooseJob(job.id(), now);
        }

        candidateTargetRepository.save(target);
        return toTargetDto(target);
    }

    /** Returns the saved target or 404 when the candidate has not chosen one yet. */
    @Transactional(readOnly = true)
    public GapTargetDto getTarget(Long userId) {
        return toTargetDto(requireTarget(userId));
    }

    /**
     * Computes the gap against {@code jobIdOverride} when present, otherwise against the saved
     * target. Warm reads run read-only without advisory locks and persist only when persisted
     * deficits differ.
     */
    public GapAnalysisResponse analyze(Long userId, Long jobIdOverride) {
        GapResultPersistenceService.PersistTargetSnapshot snapshot =
                gapResultPersistenceService.readOnly(() -> computeSnapshot(userId, jobIdOverride));

        if (!snapshot.matchesExisting()) {
            snapshot =
                    gapResultPersistenceService.persistDeficits(
                            userId, () -> computeSnapshot(userId, jobIdOverride));
        }

        List<GapItemDto> items =
                snapshot.missingSkills().stream().map(GapAnalysisService::toItemDto).toList();
        return new GapAnalysisResponse(snapshot.targetDto(), snapshot.readiness(), items);
    }

    private GapResultPersistenceService.PersistTargetSnapshot computeSnapshot(
            Long userId, Long jobIdOverride) {
        ResolvedTarget target =
                jobIdOverride != null
                        ? jobTarget(jobQueryService.getOpenJob(jobIdOverride))
                        : resolveSavedTarget(userId);

        Map<Integer, BigDecimal> verifiedScores =
                skillScoreRepository.findByUserId(userId).stream()
                        .filter(score -> score.getVerifiedScore() != null)
                        .collect(
                                Collectors.toMap(
                                        SkillScore::getSkillId,
                                        SkillScore::getVerifiedScore,
                                        (first, second) -> first));

        GapAnalysisCalculator.Outcome outcome =
                GapAnalysisCalculator.analyze(target.requirements(), verifiedScores);
        List<GapResult> existing =
                gapResultRepository.findByUserIdAndTargetTypeAndTargetId(
                        userId, target.type(), target.id());
        boolean matches = matchesExisting(existing, outcome.missingSkills());
        return new GapResultPersistenceService.PersistTargetSnapshot(
                target.dto(),
                target.type(),
                target.id(),
                outcome.readiness(),
                outcome.missingSkills(),
                matches);
    }

    private static boolean matchesExisting(
            List<GapResult> existing, List<GapAnalysisCalculator.MissingSkill> missingSkills) {
        if (existing.size() != missingSkills.size()) {
            return false;
        }
        if (existing.isEmpty()) {
            return true;
        }
        Map<Integer, GapResult> bySkillId = new LinkedHashMap<>(existing.size());
        for (GapResult row : existing) {
            if (bySkillId.put(row.getSkillId(), row) != null) {
                return false;
            }
        }
        for (GapAnalysisCalculator.MissingSkill missing : missingSkills) {
            GapResult row = bySkillId.get(missing.skillId());
            if (row == null
                    || row.getRequired().compareTo(missing.required()) != 0
                    || row.getCurrent().compareTo(missing.current()) != 0
                    || row.getGap().compareTo(missing.gap()) != 0) {
                return false;
            }
        }
        return true;
    }

    private ResolvedTarget resolveSavedTarget(Long userId) {
        CandidateTarget target = requireTarget(userId);
        if (target.getPositionId() != null) {
            return positionTarget(requirePosition(target.getPositionId()));
        }
        return jobTarget(jobQueryService.getOpenJob(target.getJobId()));
    }

    private ResolvedTarget positionTarget(TargetPosition position) {
        List<PositionSkill> positionSkills =
                positionSkillRepository.findByPositionId(position.getId());
        Map<Integer, SkillDto> catalogue =
                skillCatalogService.findByIds(
                        positionSkills.stream().map(PositionSkill::getSkillId).distinct().toList());

        List<GapAnalysisCalculator.Requirement> requirements =
                positionSkills.stream()
                        .map(
                                positionSkill ->
                                        toPositionRequirement(
                                                positionSkill,
                                                catalogue.get(positionSkill.getSkillId())))
                        .sorted(Comparator.comparing(GapAnalysisCalculator.Requirement::skillCode))
                        .toList();

        GapTargetDto dto =
                new GapTargetDto(
                        GapTargetType.POSITION.name(),
                        position.getId(),
                        position.getCode(),
                        position.getName(),
                        position.getDescription());
        return new ResolvedTarget(dto, GapTargetType.POSITION, position.getId(), requirements);
    }

    private ResolvedTarget jobTarget(JobDetailDto job) {
        Map<String, SkillDto> catalogue =
                skillCatalogService.findByCodes(
                        job.requiredSkills().stream()
                                .map(JobSkillRequirementDto::skillCode)
                                .distinct()
                                .toList());

        Map<Integer, GapAnalysisCalculator.Requirement> bySkillId = new LinkedHashMap<>();
        for (JobSkillRequirementDto required : job.requiredSkills()) {
            SkillDto skill = catalogue.get(required.skillCode());
            if (skill == null) {
                continue;
            }
            GapAnalysisCalculator.Requirement requirement =
                    new GapAnalysisCalculator.Requirement(
                            skill.id(),
                            skill.code(),
                            skill.name(),
                            BigDecimal.valueOf(required.requiredLevel()),
                            Boolean.TRUE.equals(required.mandatory()));
            bySkillId.merge(skill.id(), requirement, GapAnalysisService::mergeRequirements);
        }

        List<GapAnalysisCalculator.Requirement> requirements =
                bySkillId.values().stream()
                        .sorted(Comparator.comparing(GapAnalysisCalculator.Requirement::skillCode))
                        .toList();
        GapTargetDto dto =
                new GapTargetDto(
                        GapTargetType.JOB.name(), job.id(), null, job.title(), job.description());
        return new ResolvedTarget(dto, GapTargetType.JOB, job.id(), requirements);
    }

    private static GapAnalysisCalculator.Requirement toPositionRequirement(
            PositionSkill positionSkill, SkillDto skill) {
        String code = skill != null ? skill.code() : "SKILL_" + positionSkill.getSkillId();
        String name = skill != null ? skill.name() : code;
        return new GapAnalysisCalculator.Requirement(
                positionSkill.getSkillId(),
                code,
                name,
                BigDecimal.valueOf(positionSkill.getMinScore()),
                true);
    }

    private static GapAnalysisCalculator.Requirement mergeRequirements(
            GapAnalysisCalculator.Requirement first, GapAnalysisCalculator.Requirement second) {
        return new GapAnalysisCalculator.Requirement(
                first.skillId(),
                first.skillCode(),
                first.skillName(),
                first.required().max(second.required()),
                first.mandatory() || second.mandatory());
    }

    /**
     * DT-02: returns the deficits of the saved target without persisting anything, each carrying
     * the candidate current proficiency band so the learning module can filter courses. A candidate
     * without a saved target has no deficits to train against and receives an empty list.
     */
    @Transactional(readOnly = true)
    public List<CandidateMissingSkillDto> missingSkills(Long userId) {
        Optional<CandidateTarget> saved = candidateTargetRepository.findById(userId);
        if (saved.isEmpty()
                || (saved.get().getPositionId() == null && saved.get().getJobId() == null)) {
            return List.of();
        }

        ResolvedTarget target =
                saved.get().getPositionId() != null
                        ? positionTarget(requirePosition(saved.get().getPositionId()))
                        : jobTarget(jobQueryService.getOpenJob(saved.get().getJobId()));

        Map<Integer, BigDecimal> verifiedScores =
                skillScoreRepository.findByUserId(userId).stream()
                        .filter(score -> score.getVerifiedScore() != null)
                        .collect(
                                Collectors.toMap(
                                        SkillScore::getSkillId,
                                        SkillScore::getVerifiedScore,
                                        (first, second) -> first));

        GapAnalysisCalculator.Outcome outcome =
                GapAnalysisCalculator.analyze(target.requirements(), verifiedScores);
        Map<Integer, Boolean> mandatoryBySkill = new LinkedHashMap<>();
        for (GapAnalysisCalculator.Requirement requirement : target.requirements()) {
            mandatoryBySkill.merge(
                    requirement.skillId(),
                    requirement.mandatory(),
                    (first, second) -> first || second);
        }
        return outcome.missingSkills().stream()
                .map(
                        missing ->
                                new CandidateMissingSkillDto(
                                        missing.skillId(),
                                        missing.skillCode(),
                                        missing.skillName(),
                                        missing.required(),
                                        missing.current(),
                                        missing.gap(),
                                        missing.priority(),
                                        SkillLevel.fromScore(missing.current()).name(),
                                        mandatoryBySkill.getOrDefault(
                                                missing.skillId(), Boolean.FALSE)))
                .toList();
    }

    /**
     * DT-03: full snapshot of the saved target for roadmap generation. Mandatory missing skills
     * come first, then descending gap, then skill code; the readiness is the DT-01 figure at call
     * time.
     */
    @Transactional(readOnly = true)
    public com.rikkei.jobs.candidate.dto.CandidateGapSnapshotDto gapSnapshot(Long userId) {
        CandidateTarget saved = requireTarget(userId);
        ResolvedTarget target =
                saved.getPositionId() != null
                        ? positionTarget(requirePosition(saved.getPositionId()))
                        : jobTarget(jobQueryService.getOpenJob(saved.getJobId()));

        Map<Integer, BigDecimal> verifiedScores =
                skillScoreRepository.findByUserId(userId).stream()
                        .filter(score -> score.getVerifiedScore() != null)
                        .collect(
                                Collectors.toMap(
                                        SkillScore::getSkillId,
                                        SkillScore::getVerifiedScore,
                                        (first, second) -> first));

        GapAnalysisCalculator.Outcome outcome =
                GapAnalysisCalculator.analyze(target.requirements(), verifiedScores);
        Map<Integer, Boolean> mandatoryBySkill = new LinkedHashMap<>();
        for (GapAnalysisCalculator.Requirement requirement : target.requirements()) {
            mandatoryBySkill.merge(
                    requirement.skillId(),
                    requirement.mandatory(),
                    (first, second) -> first || second);
        }
        List<CandidateMissingSkillDto> missing =
                outcome.missingSkills().stream()
                        .map(
                                item ->
                                        new CandidateMissingSkillDto(
                                                item.skillId(),
                                                item.skillCode(),
                                                item.skillName(),
                                                item.required(),
                                                item.current(),
                                                item.gap(),
                                                item.priority(),
                                                SkillLevel.fromScore(item.current()).name(),
                                                mandatoryBySkill.getOrDefault(
                                                        item.skillId(), Boolean.FALSE)))
                        .sorted(
                                Comparator.comparing(
                                                (CandidateMissingSkillDto dto) -> !dto.mandatory())
                                        .thenComparing(
                                                CandidateMissingSkillDto::gap,
                                                Comparator.reverseOrder())
                                        .thenComparing(CandidateMissingSkillDto::skillCode))
                        .toList();
        return new com.rikkei.jobs.candidate.dto.CandidateGapSnapshotDto(
                target.dto(),
                outcome.readiness(),
                missing,
                target.requirements().stream()
                        .map(GapAnalysisCalculator.Requirement::skillId)
                        .distinct()
                        .toList());
    }

    /**
     * DT-03: readiness against one specific target. A target that no longer resolves (deleted
     * position, closed JD) falls back to the readiness against the saved target.
     */
    @Transactional(readOnly = true)
    public int readinessForTarget(Long userId, String targetType, Long targetId) {
        ResolvedTarget target;
        try {
            target =
                    GapTargetType.JOB.name().equals(targetType)
                            ? jobTarget(jobQueryService.getOpenJob(targetId))
                            : positionTarget(requirePosition(targetId));
        } catch (ResourceNotFoundException ex) {
            return gapSnapshot(userId).readiness();
        }
        Map<Integer, BigDecimal> verifiedScores =
                skillScoreRepository.findByUserId(userId).stream()
                        .filter(score -> score.getVerifiedScore() != null)
                        .collect(
                                Collectors.toMap(
                                        SkillScore::getSkillId,
                                        SkillScore::getVerifiedScore,
                                        (first, second) -> first));
        return GapAnalysisCalculator.analyze(target.requirements(), verifiedScores).readiness();
    }

    private static GapItemDto toItemDto(GapAnalysisCalculator.MissingSkill missing) {
        return new GapItemDto(
                missing.skillId(),
                missing.skillCode(),
                missing.skillName(),
                missing.required(),
                missing.current(),
                missing.gap(),
                missing.priority());
    }

    /**
     * Serializes target selection and gap recomputation per candidate with a transaction-scoped
     * advisory lock, so concurrent requests cannot race on the gap_results primary key.
     */
    private void lockCandidate(Long userId) {
        jdbcTemplate.query(
                "SELECT pg_advisory_xact_lock(?)",
                statement -> statement.setLong(1, userId),
                (ResultSetExtractor<Void>) resultSet -> null);
    }

    private CandidateTarget requireTarget(Long userId) {
        CandidateTarget target =
                candidateTargetRepository
                        .findById(userId)
                        .orElseThrow(() -> new ResourceNotFoundException(TARGET_NOT_SELECTED));
        if (target.getPositionId() == null && target.getJobId() == null) {
            throw new ResourceNotFoundException(TARGET_NOT_SELECTED);
        }
        return target;
    }

    private TargetPosition requirePosition(Long positionId) {
        return targetPositionRepository
                .findById(positionId)
                .orElseThrow(() -> new ResourceNotFoundException(POSITION_NOT_FOUND));
    }

    private GapTargetDto toTargetDto(CandidateTarget target) {
        if (target.getPositionId() != null) {
            return positionTarget(requirePosition(target.getPositionId())).dto();
        }
        return jobTarget(jobQueryService.getOpenJob(target.getJobId())).dto();
    }

    private record ResolvedTarget(
            GapTargetDto dto,
            GapTargetType type,
            Long id,
            List<GapAnalysisCalculator.Requirement> requirements) {}
}
