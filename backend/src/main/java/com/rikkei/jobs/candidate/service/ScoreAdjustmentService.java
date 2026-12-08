package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.model.ScoreAdjustment;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.repository.ScoreAdjustmentRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ScoreAdjustmentService {

    private final ScoreAdjustmentRepository scoreAdjustmentRepository;
    private final SkillScoreRepository skillScoreRepository;
    private final CompositeCompetencyService compositeCompetencyService;
    private final BadgeEvaluationService badgeEvaluationService;
    private final Clock clock;

    public ScoreAdjustmentService(
        ScoreAdjustmentRepository scoreAdjustmentRepository,
        SkillScoreRepository skillScoreRepository,
        CompositeCompetencyService compositeCompetencyService,
        BadgeEvaluationService badgeEvaluationService,
        Clock clock) {
        this.scoreAdjustmentRepository = scoreAdjustmentRepository;
        this.skillScoreRepository = skillScoreRepository;
        this.compositeCompetencyService = compositeCompetencyService;
        this.badgeEvaluationService = badgeEvaluationService;
        this.clock = clock;
    }

    @Transactional
    public void adjustScore(
        Long userId,
        Long skillId,
        Double newScore,
        String reason,
        Long adminId) {

        if (newScore == null || newScore < 0 || newScore > 100) {
            throw new IllegalArgumentException(
                "Điểm phải nằm trong khoảng 0 đến 100");
        }

        Integer skillIdValue = Math.toIntExact(skillId);

        SkillScore currentScore = skillScoreRepository.findByUserId(userId).stream()
            .filter(item -> item.getSkillId().equals(skillIdValue))
            .findFirst()
            .orElse(null);

        Double oldScore = currentScore == null
            || currentScore.getVerifiedScore() == null
            ? null
            : currentScore.getVerifiedScore().doubleValue();

        OffsetDateTime now = OffsetDateTime.now(clock);

        // Kết thúc adjustment cũ của cùng kỹ năng để chỉ còn một override hoạt động.
        List<ScoreAdjustment> activeAdjustments =
            scoreAdjustmentRepository.findByUserIdAndRemovedAtIsNull(userId);

        for (ScoreAdjustment adjustment : activeAdjustments) {
            if (adjustment.getSkillId().equals(skillId)) {
                adjustment.remove(now);
                scoreAdjustmentRepository.save(adjustment);
            }
        }

        ScoreAdjustment adjustment = new ScoreAdjustment(
            userId,
            skillId,
            oldScore,
            newScore,
            reason,
            adminId,
            now);

        scoreAdjustmentRepository.save(adjustment);

        compositeCompetencyService.recomputeComposite(userId);
        badgeEvaluationService.evaluateUserBadges(userId);
    }

    @Transactional
    public void removeAdjustment(Long userId, Long skillId) {
        OffsetDateTime now = OffsetDateTime.now(clock);

        List<ScoreAdjustment> activeAdjustments =
            scoreAdjustmentRepository.findByUserIdAndRemovedAtIsNull(userId);

        boolean found = false;

        for (ScoreAdjustment adjustment : activeAdjustments) {
            if (adjustment.getSkillId().equals(skillId)) {
                adjustment.remove(now);
                scoreAdjustmentRepository.save(adjustment);
                found = true;
            }
        }

        if (!found) {
            throw new IllegalArgumentException(
                "Không tìm thấy điểm chỉnh tay đang hoạt động");
        }

        // Sau khi bỏ override, điểm được tính lại từ evidence.
        compositeCompetencyService.recomputeComposite(userId);
        badgeEvaluationService.evaluateUserBadges(userId);
    }
}
