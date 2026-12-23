package com.rikkei.jobs.candidate.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.CandidateContactInfoDto;
import com.rikkei.jobs.candidate.dto.CandidateCvSnapshotDto;
import com.rikkei.jobs.candidate.dto.CandidateGapSnapshotDto;
import com.rikkei.jobs.candidate.dto.CandidateMissingSkillDto;
import com.rikkei.jobs.candidate.dto.CandidatePublicSummaryDto;
import com.rikkei.jobs.candidate.dto.CandidateSelfVerifiedScoreDto;
import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.candidate.dto.CandidateSkillSummaryDto;
import com.rikkei.jobs.candidate.dto.CandidateTargetEvaluationDto;
import com.rikkei.jobs.candidate.dto.MentorSkillEvidenceDto;
import com.rikkei.jobs.candidate.dto.PmInternshipResultCommand;
import com.rikkei.jobs.candidate.dto.PublicCandidateSummaryDto;
import com.rikkei.jobs.candidate.dto.SelfSkillScoreCommand;
import com.rikkei.jobs.candidate.dto.SourceSyncCounts;
import com.rikkei.jobs.candidate.dto.TargetKey;
import com.rikkei.jobs.candidate.dto.TargetSummaryDto;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.EvidenceSource;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
import com.rikkei.jobs.candidate.model.SkillEvidence;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.CandidateTargetRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.candidate.repository.TargetPositionRepository;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.candidate.service.CandidateSkillLockService;
import com.rikkei.jobs.candidate.service.CvService;
import com.rikkei.jobs.candidate.service.ExternalRecordNormalizer;
import com.rikkei.jobs.candidate.service.GapAnalysisService;
import com.rikkei.jobs.candidate.service.SkillRecomputeService;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import jakarta.persistence.criteria.Predicate;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Implementation of CandidatePublicService for cross-module boundary compliance (Rule 14). */
@Service
public class CandidatePublicServiceImpl implements CandidatePublicService {

    private static final Logger log = LoggerFactory.getLogger(CandidatePublicServiceImpl.class);
    private static final String SELF_ASSESSMENT_EVIDENCE_TITLE = "Tự đánh giá";

    private final SkillEvidenceRepository skillEvidenceRepository;
    private final SkillRecomputeService skillRecomputeService;
    private final CandidateProfileRepository candidateProfileRepository;
    private final SkillScoreRepository skillScoreRepository;
    private final SkillCatalogService skillCatalogService;
    private final Clock clock;
    private final CandidateSkillLockService candidateSkillLockService;
    private final ExternalRecordNormalizer externalRecordNormalizer;
    private final CandidateTargetRepository candidateTargetRepository;
    private final TargetPositionRepository targetPositionRepository;
    private final GapAnalysisService gapAnalysisService;
    private final ObjectMapper objectMapper;
    private final CvService cvService;
    private final IdentityPublicService identityPublicService;

    // Preserved for unit tests that only exercise PM internship recording.
    public CandidatePublicServiceImpl(
            SkillEvidenceRepository skillEvidenceRepository,
            SkillRecomputeService skillRecomputeService,
            CandidateProfileRepository candidateProfileRepository,
            SkillScoreRepository skillScoreRepository,
            SkillCatalogService skillCatalogService,
            Clock clock,
            CandidateSkillLockService candidateSkillLockService,
            ExternalRecordNormalizer externalRecordNormalizer) {
        this(
                skillEvidenceRepository,
                skillRecomputeService,
                candidateProfileRepository,
                skillScoreRepository,
                skillCatalogService,
                clock,
                candidateSkillLockService,
                externalRecordNormalizer,
                null,
                null,
                null,
                null,
                null,
                null);
    }

    // Preserved for unit tests that exercise DT-02 without target position repositories.
    public CandidatePublicServiceImpl(
            SkillEvidenceRepository skillEvidenceRepository,
            SkillRecomputeService skillRecomputeService,
            CandidateProfileRepository candidateProfileRepository,
            SkillScoreRepository skillScoreRepository,
            SkillCatalogService skillCatalogService,
            Clock clock,
            CandidateSkillLockService candidateSkillLockService,
            ExternalRecordNormalizer externalRecordNormalizer,
            GapAnalysisService gapAnalysisService,
            ObjectMapper objectMapper) {
        this(
                skillEvidenceRepository,
                skillRecomputeService,
                candidateProfileRepository,
                skillScoreRepository,
                skillCatalogService,
                clock,
                candidateSkillLockService,
                externalRecordNormalizer,
                null,
                null,
                gapAnalysisService,
                objectMapper,
                null,
                null);
    }

    public CandidatePublicServiceImpl(
            SkillEvidenceRepository skillEvidenceRepository,
            SkillRecomputeService skillRecomputeService,
            CandidateProfileRepository candidateProfileRepository,
            SkillScoreRepository skillScoreRepository,
            SkillCatalogService skillCatalogService,
            Clock clock,
            CandidateSkillLockService candidateSkillLockService,
            ExternalRecordNormalizer externalRecordNormalizer,
            CandidateTargetRepository candidateTargetRepository,
            TargetPositionRepository targetPositionRepository,
            GapAnalysisService gapAnalysisService,
            ObjectMapper objectMapper) {
        this(
                skillEvidenceRepository,
                skillRecomputeService,
                candidateProfileRepository,
                skillScoreRepository,
                skillCatalogService,
                clock,
                candidateSkillLockService,
                externalRecordNormalizer,
                candidateTargetRepository,
                targetPositionRepository,
                gapAnalysisService,
                objectMapper,
                null,
                null);
    }

    public CandidatePublicServiceImpl(
            SkillEvidenceRepository skillEvidenceRepository,
            SkillRecomputeService skillRecomputeService,
            CandidateProfileRepository candidateProfileRepository,
            SkillScoreRepository skillScoreRepository,
            SkillCatalogService skillCatalogService,
            Clock clock,
            CandidateSkillLockService candidateSkillLockService,
            ExternalRecordNormalizer externalRecordNormalizer,
            CandidateTargetRepository candidateTargetRepository,
            TargetPositionRepository targetPositionRepository,
            GapAnalysisService gapAnalysisService,
            ObjectMapper objectMapper,
            CvService cvService) {
        this(
                skillEvidenceRepository,
                skillRecomputeService,
                candidateProfileRepository,
                skillScoreRepository,
                skillCatalogService,
                clock,
                candidateSkillLockService,
                externalRecordNormalizer,
                candidateTargetRepository,
                targetPositionRepository,
                gapAnalysisService,
                objectMapper,
                cvService,
                null);
    }

    @Autowired
    public CandidatePublicServiceImpl(
            SkillEvidenceRepository skillEvidenceRepository,
            SkillRecomputeService skillRecomputeService,
            CandidateProfileRepository candidateProfileRepository,
            SkillScoreRepository skillScoreRepository,
            SkillCatalogService skillCatalogService,
            Clock clock,
            CandidateSkillLockService candidateSkillLockService,
            ExternalRecordNormalizer externalRecordNormalizer,
            CandidateTargetRepository candidateTargetRepository,
            TargetPositionRepository targetPositionRepository,
            GapAnalysisService gapAnalysisService,
            ObjectMapper objectMapper,
            CvService cvService,
            IdentityPublicService identityPublicService) {
        this.skillEvidenceRepository = skillEvidenceRepository;
        this.skillRecomputeService = skillRecomputeService;
        this.candidateProfileRepository = candidateProfileRepository;
        this.skillScoreRepository = skillScoreRepository;
        this.skillCatalogService = skillCatalogService;
        this.clock = clock;
        this.candidateSkillLockService = candidateSkillLockService;
        this.externalRecordNormalizer = externalRecordNormalizer;
        this.candidateTargetRepository = candidateTargetRepository;
        this.targetPositionRepository = targetPositionRepository;
        this.gapAnalysisService = gapAnalysisService;
        this.objectMapper = objectMapper;
        this.cvService = cvService;
        this.identityPublicService = identityPublicService;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void acquireCandidateSkillLock(Long candidateUserId) {
        candidateSkillLockService.acquireUserLock(candidateUserId);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void recordMentorEvidences(
            Long candidateUserId, List<MentorSkillEvidenceDto> evidences) {
        if (evidences == null || evidences.isEmpty()) {
            return;
        }
        candidateSkillLockService.acquireUserLock(candidateUserId);

        List<SkillEvidence> entities =
                evidences.stream()
                        .map(
                                dto ->
                                        new SkillEvidence(
                                                candidateUserId,
                                                dto.skillId(),
                                                EvidenceSource.MENTOR,
                                                dto.evaluationId() != null
                                                        ? dto.evaluationId().toString()
                                                        : null,
                                                dto.title(),
                                                dto.score(),
                                                dto.weight(),
                                                dto.recordedAt(),
                                                true))
                        .toList();

        skillEvidenceRepository.saveAll(entities);
    }

    /**
     * Records PM external records idempotently by {@code (candidateUserId, ExternalSource.PM,
     * batchId)} using the unified D3 normalizer (preserving manual overrides, computing {@code
     * recordedAt} from {@code endDate} at 00:00 {@code Asia/Ho_Chi_Minh} or preserving {@code
     * recordedAt} when {@code endDate} is absent and effective score is unchanged, and pruning
     * excess duplicate PM rows of the same {@code (userId, batchId)}) and recomputes verified
     * skills when the record is inserted, updated, or deduplicated. Previously synced batches
     * omitted from {@code results} are retained locally rather than deleted.
     *
     * <p><b>Skip invariant:</b> When a single matching canonical {@link
     * com.rikkei.jobs.candidate.model.ExternalRecord} already exists with identical effective
     * {@code title}, effective scaled {@code score}, effective {@code recordedAt}, and (when
     * provided) {@code payload}, both the {@code external_records} write and {@link
     * SkillRecomputeService#recomputeSkills} are skipped.
     */
    @Override
    @Transactional(rollbackFor = Exception.class)
    public void recordPmInternshipResults(
            Long candidateUserId, List<PmInternshipResultCommand> results) {
        if (candidateUserId == null || candidateUserId <= 0) {
            throw new ValidationException("User ID không hợp lệ");
        }
        if (results == null || results.isEmpty()) {
            return;
        }

        candidateSkillLockService.acquireUserLock(candidateUserId);

        OffsetDateTime now = OffsetDateTime.now(clock);
        ExternalRecordNormalizer.PmUpsertOutcome outcome =
                externalRecordNormalizer.upsertPmCommands(
                        candidateUserId, results, now, true, log::warn);

        if (outcome.anyChanged()) {
            skillRecomputeService.recomputeSkills(candidateUserId);
        }
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void recomputeCandidateSkills(Long candidateUserId) {
        skillRecomputeService.recomputeSkills(candidateUserId);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isProfilePublic(Long candidateUserId) {
        return candidateProfileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                candidateUserId, com.rikkei.jobs.candidate.model.ProfileVisibility.PUBLIC);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CandidateSkillScoreDto> getVerifiedSkillScores(Long candidateUserId) {
        List<SkillScore> scores =
                skillScoreRepository.findByUserId(candidateUserId).stream()
                        .filter(score -> score.getVerifiedScore() != null)
                        .toList();
        if (scores.isEmpty()) {
            return List.of();
        }

        Map<Integer, SkillDto> catalogue =
                skillCatalogService.findByIds(
                        scores.stream().map(score -> score.getSkillId()).toList());

        return scores.stream()
                .map(score -> toCandidateSkillScoreDto(score, catalogue))
                .filter(Objects::nonNull)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, List<CandidateSkillScoreDto>> getVerifiedSkillScoresByUserIds(
            Set<Long> candidateUserIds) {
        if (candidateUserIds == null || candidateUserIds.isEmpty()) {
            return Map.of();
        }
        List<SkillScore> scores =
                skillScoreRepository.findByUserIdIn(candidateUserIds).stream()
                        .filter(score -> score.getVerifiedScore() != null)
                        .toList();
        if (scores.isEmpty()) {
            return Map.of();
        }

        Map<Integer, SkillDto> catalogue =
                skillCatalogService.findByIds(
                        scores.stream().map(score -> score.getSkillId()).distinct().toList());

        return scores.stream()
                .collect(
                        Collectors.groupingBy(
                                score -> score.getUserId(),
                                Collectors.collectingAndThen(
                                        Collectors.toList(),
                                        userScores ->
                                                userScores.stream()
                                                        .map(
                                                                s ->
                                                                        toCandidateSkillScoreDto(
                                                                                s, catalogue))
                                                        .filter(Objects::nonNull)
                                                        .toList())));
    }

    private static CandidateSkillScoreDto toCandidateSkillScoreDto(
            SkillScore score, Map<Integer, SkillDto> catalogue) {
        SkillDto skill = catalogue.get(score.getSkillId());
        if (skill == null) {
            return null;
        }
        int value = score.getVerifiedScore().setScale(0, RoundingMode.HALF_UP).intValue();
        return new CandidateSkillScoreDto(skill.code(), value);
    }

    @Override
    @Transactional(readOnly = true)
    public OffsetDateTime getSkillsUpdatedAt(Long candidateUserId) {
        return skillScoreRepository.findByUserId(candidateUserId).stream()
                .map(score -> score.getUpdatedAt())
                .filter(updatedAt -> updatedAt != null)
                .max(Comparator.naturalOrder())
                .orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CandidateSkillSummaryDto> getCandidateSkillSummaries(Long candidateUserId) {
        if (candidateUserId == null || candidateUserId <= 0) {
            return List.of();
        }
        List<SkillScore> scores = skillScoreRepository.findByUserId(candidateUserId);
        if (scores.isEmpty()) {
            return List.of();
        }
        Map<Integer, SkillDto> catalogue =
                skillCatalogService.findByIds(
                        scores.stream().map(score -> score.getSkillId()).toList());

        return scores.stream()
                .filter(score -> catalogue.containsKey(score.getSkillId()))
                .sorted(
                        Comparator.comparing(
                                        (SkillScore s) -> catalogue.get(s.getSkillId()).group())
                                .thenComparing(
                                        (SkillScore score) -> score.getVerifiedScore(),
                                        Comparator.nullsLast(Comparator.reverseOrder()))
                                .thenComparing(s -> catalogue.get(s.getSkillId()).code()))
                .map(
                        score -> {
                            SkillDto skill = catalogue.get(score.getSkillId());
                            return new CandidateSkillSummaryDto(
                                    skill.id(),
                                    skill.code(),
                                    skill.name(),
                                    score.getVerifiedScore(),
                                    score.getSelfScore(),
                                    score.getLevel() == null ? null : score.getLevel().name());
                        })
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<String> getTargetPositionName(Long candidateUserId) {
        if (candidateUserId == null
                || candidateUserId <= 0
                || candidateTargetRepository == null
                || targetPositionRepository == null) {
            return Optional.empty();
        }
        return candidateTargetRepository
                .findById(candidateUserId)
                .map(target -> target.getPositionId())
                .flatMap(targetPositionRepository::findById)
                .map(position -> position.getName());
    }

    @Override
    @Transactional(readOnly = true)
    public List<CandidateSelfVerifiedScoreDto> getSelfAndVerifiedScores(Long candidateUserId) {
        if (candidateUserId == null || candidateUserId <= 0) {
            return List.of();
        }
        List<SkillScore> scores =
                skillScoreRepository.findByUserId(candidateUserId).stream()
                        .filter(
                                score ->
                                        score.getVerifiedScore() != null
                                                || score.getSelfScore() != null)
                        .toList();
        if (scores.isEmpty()) {
            return List.of();
        }
        Map<Integer, SkillDto> catalogue =
                skillCatalogService.findByIds(
                        scores.stream().map(score -> score.getSkillId()).toList());

        return scores.stream()
                .filter(score -> catalogue.containsKey(score.getSkillId()))
                .map(
                        score -> {
                            SkillDto skill = catalogue.get(score.getSkillId());
                            return new CandidateSelfVerifiedScoreDto(
                                    skill.id(),
                                    skill.code(),
                                    skill.name(),
                                    score.getVerifiedScore(),
                                    score.getSelfScore());
                        })
                .toList();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void recordSelfAssessmentScores(
            Long candidateUserId, List<SelfSkillScoreCommand> scores) {
        if (candidateUserId == null || candidateUserId <= 0) {
            throw new ValidationException("User ID không hợp lệ");
        }
        if (scores == null || scores.isEmpty()) {
            throw new ValidationException("Danh sách điểm tự đánh giá không được để trống");
        }

        Set<Integer> skillIds = new HashSet<>();
        for (SelfSkillScoreCommand cmd : scores) {
            if (cmd == null || cmd.skillId() == null) {
                throw new ValidationException("Mã kỹ năng không được để trống");
            }
            if (cmd.score() < 0 || cmd.score() > 100) {
                throw new ValidationException("Điểm tự đánh giá phải từ 0 đến 100");
            }
            if (!skillIds.add(cmd.skillId())) {
                throw new ValidationException("Kỹ năng đánh giá bị trùng lặp");
            }
        }

        candidateSkillLockService.acquireUserLock(candidateUserId);

        // Only replace SELF evidences for submitted skills so unrelated HS-01 SELF skills survive.
        skillEvidenceRepository.deleteByUserIdAndSourceAndSkillIdIn(
                candidateUserId, EvidenceSource.SELF, skillIds);

        OffsetDateTime now = OffsetDateTime.now(clock);
        List<SkillEvidence> evidences =
                scores.stream()
                        .map(
                                cmd ->
                                        new SkillEvidence(
                                                candidateUserId,
                                                cmd.skillId(),
                                                EvidenceSource.SELF,
                                                null,
                                                SELF_ASSESSMENT_EVIDENCE_TITLE,
                                                BigDecimal.valueOf(cmd.score())
                                                        .setScale(2, RoundingMode.HALF_UP),
                                                BigDecimal.ONE,
                                                now,
                                                false))
                        .toList();
        skillEvidenceRepository.saveAll(evidences);

        skillRecomputeService.recomputeSkills(candidateUserId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CandidateMissingSkillDto> getMissingSkills(Long candidateUserId) {
        if (candidateUserId == null || candidateUserId <= 0 || gapAnalysisService == null) {
            return List.of();
        }
        return gapAnalysisService.missingSkills(candidateUserId);
    }

    @Override
    @Transactional(readOnly = true)
    public com.rikkei.jobs.candidate.dto.CandidateGapSnapshotDto getGapSnapshot(
            Long candidateUserId) {
        return gapAnalysisService.gapSnapshot(candidateUserId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CandidatePublicSummaryDto> findCandidateSummariesByClassAndCourse(
            String courseName, String classCode) {
        String courseFilter = normalizeFilter(courseName);
        String classFilter = normalizeFilter(classCode);
        Specification<CandidateProfile> spec =
                (root, query, cb) -> {
                    List<Predicate> predicates = new ArrayList<>();
                    if (courseFilter != null) {
                        predicates.add(
                                cb.equal(
                                        cb.lower(root.get("courseName")),
                                        courseFilter.toLowerCase(Locale.ROOT)));
                    }
                    if (classFilter != null) {
                        predicates.add(
                                cb.equal(
                                        cb.lower(root.get("classCode")),
                                        classFilter.toLowerCase(Locale.ROOT)));
                    }
                    return cb.and(predicates.toArray(Predicate[]::new));
                };
        return candidateProfileRepository.findAll(spec, Sort.by(Sort.Order.asc("userId"))).stream()
                .map(CandidatePublicServiceImpl::toPublicSummary)
                .toList();
    }

    private static String normalizeFilter(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, CandidateGapSnapshotDto> getGapSnapshotsByUserIds(
            Collection<Long> candidateUserIds) {
        if (candidateUserIds == null || candidateUserIds.isEmpty() || gapAnalysisService == null) {
            return Map.of();
        }
        return gapAnalysisService.gapSnapshotsByUserIds(candidateUserIds);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isSkillInUse(Integer skillId) {
        if (skillId == null) {
            return false;
        }
        return skillEvidenceRepository.existsBySkillId(skillId)
                || skillScoreRepository.existsBySkillId(skillId);
    }

    @Override
    @Transactional(readOnly = true)
    public int getReadinessForTarget(Long candidateUserId, String targetType, Long targetId) {
        return gapAnalysisService.readinessForTarget(candidateUserId, targetType, targetId);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<CandidateTargetEvaluationDto> getTargetEvaluation(
            Long candidateUserId, String targetType, Long targetId) {
        if (gapAnalysisService == null) {
            return Optional.empty();
        }
        return gapAnalysisService.targetEvaluation(candidateUserId, targetType, targetId);
    }

    @Override
    @Transactional(readOnly = true)
    public Map<TargetKey, TargetSummaryDto> getTargetSummaries(Collection<TargetKey> targets) {
        if (gapAnalysisService == null) {
            return Map.of();
        }
        return gapAnalysisService.targetSummaries(targets);
    }

    /**
     * DT-02 completion evidence uses the unified D3 normalizer: the LMS course becomes one {@code
     * external_records} row ({@code source=LMS}, {@code source_code=lmsCourseId}) whose payload
     * carries the 0-10 raw score, which V58 {@code skill_mappings} rows then fan out to the mapped
     * skills during recomputation. An unscored completion records no evidence.
     */
    @Override
    @Transactional(rollbackFor = Exception.class)
    public void recordLmsCourseCompletion(
            Long candidateUserId,
            String lmsCourseId,
            String courseName,
            BigDecimal rawScore,
            OffsetDateTime recordedAt) {
        if (candidateUserId == null || candidateUserId <= 0) {
            throw new ValidationException("User ID không hợp lệ");
        }
        if (lmsCourseId == null || lmsCourseId.isBlank()) {
            throw new ValidationException("Mã khoá học LMS không được để trống");
        }
        if (rawScore == null) {
            return;
        }

        candidateSkillLockService.acquireUserLock(candidateUserId);

        OffsetDateTime now = OffsetDateTime.now(clock);
        OffsetDateTime effectiveRecordedAt = recordedAt != null ? recordedAt : now;
        ObjectNode payload = objectMapper.createObjectNode();
        payload.put("subjectCode", lmsCourseId);
        if (courseName != null && !courseName.isBlank()) {
            payload.put("subjectName", courseName);
        }
        payload.put("score", rawScore);

        SourceSyncCounts counts =
                externalRecordNormalizer.upsertLmsItems(
                        candidateUserId,
                        1,
                        List.of(
                                new ExternalRecordNormalizer.ParsedLmsItem(
                                        lmsCourseId, courseName, rawScore, payload)),
                        effectiveRecordedAt);

        if (counts.inserted() + counts.updated() > 0) {
            skillRecomputeService.recomputeSkills(candidateUserId);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<CandidatePublicSummaryDto> searchPublicCandidates(
            String keyword, int page, int size) {
        if (page < 1 || size < 1 || size > 100) {
            throw new ValidationException(
                    "Tham số phân trang không hợp lệ (page >= 1, 1 <= size <= 100)");
        }
        Set<Long> activeCandidateIds = null;
        if (identityPublicService != null) {
            List<Long> publicUserIds = candidateProfileRepository.findAllPublicUserIds();
            if (publicUserIds.isEmpty()) {
                return new PageResponse<>(List.of(), page, size, 0L, 0);
            }
            activeCandidateIds = identityPublicService.getActiveCandidateIds(publicUserIds);
            if (activeCandidateIds.isEmpty()) {
                return new PageResponse<>(List.of(), page, size, 0L, 0);
            }
        }
        Set<Long> allowedActiveIds = activeCandidateIds;
        String trimmedKeyword = keyword == null ? "" : keyword.trim();
        Specification<CandidateProfile> spec =
                (root, query, cb) -> {
                    List<Predicate> predicates = new ArrayList<>();
                    predicates.add(cb.isTrue(root.get("publicProfile")));
                    predicates.add(cb.equal(root.get("visibility"), ProfileVisibility.PUBLIC));
                    if (allowedActiveIds != null) {
                        predicates.add(root.get("userId").in(allowedActiveIds));
                    }
                    if (!trimmedKeyword.isEmpty()) {
                        String pattern =
                                "%"
                                        + trimmedKeyword
                                                .toLowerCase(Locale.ROOT)
                                                .replace("\\", "\\\\")
                                                .replace("%", "\\%")
                                                .replace("_", "\\_")
                                        + "%";
                        // Search public profile attributes only; never query email/phone/address.
                        predicates.add(
                                cb.or(
                                        cb.like(cb.lower(root.get("fullName")), pattern, '\\'),
                                        cb.like(cb.lower(root.get("headline")), pattern, '\\'),
                                        cb.like(cb.lower(root.get("program")), pattern, '\\')));
                    }
                    return cb.and(predicates.toArray(Predicate[]::new));
                };
        Page<CandidateProfile> resultPage =
                candidateProfileRepository.findAll(
                        spec,
                        PageRequest.of(
                                page - 1,
                                size,
                                Sort.by(Sort.Order.asc("fullName"), Sort.Order.asc("userId"))));
        List<CandidatePublicSummaryDto> items =
                resultPage.getContent().stream()
                        .map(CandidatePublicServiceImpl::toPublicSummary)
                        .toList();
        return new PageResponse<>(
                items, page, size, resultPage.getTotalElements(), resultPage.getTotalPages());
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<CandidatePublicSummaryDto> getCandidateSummary(Long candidateUserId) {
        if (candidateUserId == null || candidateUserId <= 0) {
            return Optional.empty();
        }
        return candidateProfileRepository
                .findById(candidateUserId)
                .map(CandidatePublicServiceImpl::toPublicSummary);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<CandidateContactInfoDto> getCandidateContactInfo(Long candidateUserId) {
        if (candidateUserId == null || candidateUserId <= 0) {
            return Optional.empty();
        }
        return candidateProfileRepository
                .findById(candidateUserId)
                .map(
                        profile ->
                                new CandidateContactInfoDto(
                                        profile.getUserId(),
                                        profile.getEmail(),
                                        profile.getPhone()));
    }

    @Override
    @Transactional(readOnly = true)
    public Set<Long> findUserIdsByCourseName(String courseName) {
        if (courseName == null || courseName.isBlank()) {
            return Set.of();
        }
        return Set.copyOf(
                candidateProfileRepository.findUserIdsByCourseNameIgnoreCase(courseName.trim()));
    }

    @Override
    @Transactional(readOnly = true)
    public List<String> findDistinctCourseNames() {
        return candidateProfileRepository.findDistinctCourseNames();
    }

    private static CandidatePublicSummaryDto toPublicSummary(CandidateProfile profile) {
        boolean visible =
                profile.isPublicProfile() && profile.getVisibility() == ProfileVisibility.PUBLIC;
        return new CandidatePublicSummaryDto(
                profile.getUserId(),
                profile.getFullName(),
                profile.getHeadline(),
                profile.getSummary(),
                profile.getProgram(),
                profile.getClassCode(),
                profile.getCourseName(),
                profile.getAvatarUrl(),
                visible);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<CandidateCvSnapshotDto> getOwnedCvSnapshot(Long cvId, Long candidateUserId) {
        if (cvService == null) {
            return Optional.empty();
        }
        return cvService.exportOwnedPdfForApplication(candidateUserId, cvId);
    }

    @Override
    @Transactional(readOnly = true)
    public Set<Long> findPublicCandidateIds() {
        List<Long> publicIds = candidateProfileRepository.findPublicCandidateUserIds();
        if (publicIds.isEmpty() || identityPublicService == null) {
            return Set.copyOf(publicIds);
        }
        return identityPublicService.getActiveCandidateIds(publicIds);
    }

    @Override
    @Transactional(readOnly = true)
    public Set<Long> filterUserIdsWithVerifiedSkills(Set<Long> userIds, Set<Integer> skillIds) {
        if (userIds == null || userIds.isEmpty() || skillIds == null || skillIds.isEmpty()) {
            return userIds == null ? Set.of() : userIds;
        }
        return Set.copyOf(
                skillScoreRepository.findUserIdsWithAllVerifiedSkills(
                        userIds, skillIds, skillIds.size()));
    }

    @Override
    @Transactional(readOnly = true)
    public List<PublicCandidateSummaryDto> findAllPublicCandidates() {
        List<PublicCandidateSummaryDto> publicProfiles =
                candidateProfileRepository.findAllPublicCandidateSummaries();
        if (publicProfiles.isEmpty() || identityPublicService == null) {
            return publicProfiles;
        }
        Set<Long> activeCandidateIds =
                identityPublicService.getActiveCandidateIds(
                        publicProfiles.stream().map(PublicCandidateSummaryDto::userId).toList());
        return publicProfiles.stream()
                .filter(profile -> activeCandidateIds.contains(profile.userId()))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, PublicCandidateSummaryDto> findPublicCandidatesByUserIds(Set<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            return Map.of();
        }
        List<PublicCandidateSummaryDto> publicProfiles =
                candidateProfileRepository.findPublicCandidateSummariesByUserIds(userIds);
        if (publicProfiles.isEmpty()) {
            return Map.of();
        }
        Set<Long> activeCandidateIds =
                identityPublicService == null
                        ? publicProfiles.stream()
                                .map(PublicCandidateSummaryDto::userId)
                                .collect(Collectors.toSet())
                        : identityPublicService.getActiveCandidateIds(
                                publicProfiles.stream()
                                        .map(PublicCandidateSummaryDto::userId)
                                        .toList());
        return publicProfiles.stream()
                .filter(profile -> activeCandidateIds.contains(profile.userId()))
                .collect(
                        Collectors.toMap(
                                PublicCandidateSummaryDto::userId,
                                dto -> dto,
                                (first, second) -> first));
    }
}
