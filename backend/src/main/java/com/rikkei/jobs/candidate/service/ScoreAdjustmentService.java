package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.CandidateSkillsChangedEvent;
import com.rikkei.jobs.candidate.model.ScoreAdjustment;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.model.SkillScoreId;
import com.rikkei.jobs.candidate.repository.ScoreAdjustmentRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ScoreAdjustmentService {

    private static final BigDecimal MAX_SCORE = new BigDecimal("100.00");
    private static final int MAX_REASON_LENGTH = 500;

    private final ScoreAdjustmentRepository scoreAdjustmentRepository;
    private final SkillScoreRepository skillScoreRepository;
    private final CompositeCompetencyService compositeCompetencyService;
    private final BadgeEvaluationService badgeEvaluationService;
    private final CandidateSkillLockService candidateSkillLockService;
    private final IdentityPublicService identityPublicService;
    private final SkillCatalogService skillCatalogService;
    private final Clock clock;
    private final ApplicationEventPublisher eventPublisher;

    public ScoreAdjustmentService(
            ScoreAdjustmentRepository scoreAdjustmentRepository,
            SkillScoreRepository skillScoreRepository,
            CompositeCompetencyService compositeCompetencyService,
            BadgeEvaluationService badgeEvaluationService,
            CandidateSkillLockService candidateSkillLockService,
            IdentityPublicService identityPublicService,
            SkillCatalogService skillCatalogService,
            Clock clock) {
        this(
                scoreAdjustmentRepository,
                skillScoreRepository,
                compositeCompetencyService,
                badgeEvaluationService,
                candidateSkillLockService,
                identityPublicService,
                skillCatalogService,
                clock,
                event -> {});
    }

    @Autowired
    public ScoreAdjustmentService(
            ScoreAdjustmentRepository scoreAdjustmentRepository,
            SkillScoreRepository skillScoreRepository,
            CompositeCompetencyService compositeCompetencyService,
            BadgeEvaluationService badgeEvaluationService,
            CandidateSkillLockService candidateSkillLockService,
            IdentityPublicService identityPublicService,
            SkillCatalogService skillCatalogService,
            Clock clock,
            ApplicationEventPublisher eventPublisher) {
        this.scoreAdjustmentRepository = scoreAdjustmentRepository;
        this.skillScoreRepository = skillScoreRepository;
        this.compositeCompetencyService = compositeCompetencyService;
        this.badgeEvaluationService = badgeEvaluationService;
        this.candidateSkillLockService = candidateSkillLockService;
        this.identityPublicService = identityPublicService;
        this.skillCatalogService = skillCatalogService;
        this.clock = clock;
        this.eventPublisher = eventPublisher != null ? eventPublisher : event -> {};
    }

    @Transactional(rollbackFor = Exception.class)
    public void adjustScore(
            Long userId, Long skillId, BigDecimal newScore, String reason, Long adminId) {
        int skillIdValue = validatePositiveSkillId(skillId);
        validatePositiveUserId(userId);
        if (newScore == null
                || newScore.compareTo(BigDecimal.ZERO) < 0
                || newScore.compareTo(MAX_SCORE) > 0) {
            throw new ValidationException("Điểm phải nằm trong khoảng 0 đến 100");
        }
        String normalizedReason = reason == null ? "" : reason.trim();
        if (normalizedReason.isBlank() || normalizedReason.length() > MAX_REASON_LENGTH) {
            throw new ValidationException("Lý do điều chỉnh phải từ 1 đến 500 ký tự");
        }

        requireUserAndSkillExist(userId, skillIdValue);
        candidateSkillLockService.acquireUserLock(userId);

        SkillScore currentScore =
                skillScoreRepository.findById(new SkillScoreId(userId, skillIdValue)).orElse(null);

        BigDecimal oldScore =
                currentScore == null || currentScore.getVerifiedScore() == null
                        ? null
                        : currentScore.getVerifiedScore().setScale(2, RoundingMode.HALF_UP);
        BigDecimal scaledNewScore = newScore.setScale(2, RoundingMode.HALF_UP);

        OffsetDateTime now = OffsetDateTime.now(clock);

        // Flush the closing UPDATE before inserting the replacement row so partial unique index
        // uq_score_adjustments_active is never violated within Hibernate's action queue.
        Optional<ScoreAdjustment> existingActive =
                scoreAdjustmentRepository.findByUserIdAndSkillIdAndRemovedAtIsNull(
                        userId, skillIdValue);
        if (existingActive.isPresent()) {
            ScoreAdjustment previous = existingActive.get();
            previous.remove(now);
            scoreAdjustmentRepository.saveAndFlush(previous);
        }

        ScoreAdjustment adjustment =
                new ScoreAdjustment(
                        userId,
                        skillIdValue,
                        oldScore,
                        scaledNewScore,
                        normalizedReason,
                        adminId,
                        now);
        scoreAdjustmentRepository.saveAndFlush(adjustment);

        compositeCompetencyService.recomputeComposite(userId);
        badgeEvaluationService.evaluateUserBadges(userId);
        eventPublisher.publishEvent(new CandidateSkillsChangedEvent(userId));
    }

    @Transactional(rollbackFor = Exception.class)
    public void removeAdjustment(Long userId, Long skillId) {
        int skillIdValue = validatePositiveSkillId(skillId);
        validatePositiveUserId(userId);
        requireUserAndSkillExist(userId, skillIdValue);

        candidateSkillLockService.acquireUserLock(userId);

        ScoreAdjustment active =
                scoreAdjustmentRepository
                        .findByUserIdAndSkillIdAndRemovedAtIsNull(userId, skillIdValue)
                        .orElseThrow(
                                () ->
                                        new ResourceNotFoundException(
                                                "Không tìm thấy điểm chỉnh tay đang hoạt động"));

        OffsetDateTime now = OffsetDateTime.now(clock);
        active.remove(now);
        scoreAdjustmentRepository.saveAndFlush(active);

        compositeCompetencyService.recomputeComposite(userId);
        badgeEvaluationService.evaluateUserBadges(userId);
        eventPublisher.publishEvent(new CandidateSkillsChangedEvent(userId));
    }

    private void validatePositiveUserId(Long userId) {
        if (userId == null || userId <= 0) {
            throw new ValidationException("Mã ứng viên không hợp lệ");
        }
    }

    private int validatePositiveSkillId(Long skillId) {
        if (skillId == null || skillId <= 0 || skillId > Integer.MAX_VALUE) {
            throw new ValidationException("Mã kỹ năng không hợp lệ");
        }
        return skillId.intValue();
    }

    private void requireUserAndSkillExist(Long userId, int skillIdValue) {
        if (!identityPublicService.existsById(userId)) {
            throw new ResourceNotFoundException("Không tìm thấy ứng viên");
        }
        if (!skillCatalogService.findByIds(List.of(skillIdValue)).containsKey(skillIdValue)) {
            throw new ResourceNotFoundException("Không tìm thấy kỹ năng");
        }
    }
}
