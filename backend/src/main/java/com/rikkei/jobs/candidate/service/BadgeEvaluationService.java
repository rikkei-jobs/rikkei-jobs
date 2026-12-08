package com.rikkei.jobs.candidate.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.rikkei.jobs.assessment.model.Skill;
import com.rikkei.jobs.assessment.repository.SkillRepository;
import com.rikkei.jobs.candidate.model.Badge;
import com.rikkei.jobs.candidate.model.EvidenceSource;
import com.rikkei.jobs.candidate.model.ExternalRecord;
import com.rikkei.jobs.candidate.model.SkillEvidence;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.model.UserBadge;
import com.rikkei.jobs.candidate.repository.BadgeRepository;
import com.rikkei.jobs.candidate.repository.ExternalRecordRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.candidate.repository.UserBadgeRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BadgeEvaluationService {

    private final BadgeRepository badgeRepository;
    private final UserBadgeRepository userBadgeRepository;
    private final SkillRepository skillRepository;
    private final SkillScoreRepository skillScoreRepository;
    private final SkillEvidenceRepository skillEvidenceRepository;
    private final ExternalRecordRepository externalRecordRepository;
    private final Clock clock;

    public BadgeEvaluationService(
            BadgeRepository badgeRepository,
            UserBadgeRepository userBadgeRepository,
            SkillRepository skillRepository,
            SkillScoreRepository skillScoreRepository,
            SkillEvidenceRepository skillEvidenceRepository,
            ExternalRecordRepository externalRecordRepository,
            Clock clock) {
        this.badgeRepository = badgeRepository;
        this.userBadgeRepository = userBadgeRepository;
        this.skillRepository = skillRepository;
        this.skillScoreRepository = skillScoreRepository;
        this.skillEvidenceRepository = skillEvidenceRepository;
        this.externalRecordRepository = externalRecordRepository;
        this.clock = clock;
    }

    @Transactional
    public void evaluateUserBadges(Long userId) {
        OffsetDateTime now = OffsetDateTime.now(clock);

        Map<Long, UserBadge> activeBadges = new HashMap<>();

        for (UserBadge userBadge : userBadgeRepository.findByUserIdAndRevokedAtIsNull(userId)) {
            activeBadges.put(userBadge.getBadgeId(), userBadge);
        }

        for (Badge badge : badgeRepository.findAll()) {
            boolean eligible = isEligible(userId, badge.getRule());

            UserBadge active = activeBadges.get(badge.getId());

            if (eligible && active == null) {
                userBadgeRepository.save(new UserBadge(userId, badge.getId(), now));
            } else if (!eligible && active != null) {
                active.revoke(now);
                userBadgeRepository.save(active);
            }
        }
    }

    private boolean isEligible(Long userId, JsonNode rule) {
        String type = rule.path("type").asText();

        return switch (type) {
            case "SKILL_SCORE" -> isSkillScoreEligible(userId, rule);
            case "INTERNSHIP_FINAL_SCORE" -> isInternshipEligible(userId, rule);
            default ->
                    throw new IllegalArgumentException(
                            "Badge rule type không được hỗ trợ: " + type);
        };
    }

    private boolean isSkillScoreEligible(Long userId, JsonNode rule) {
        String skillCode = rule.path("skillCode").asText();
        BigDecimal minScore = BigDecimal.valueOf(rule.path("minScore").asDouble());
        int minSources = rule.path("minSources").asInt(1);

        Skill skill = skillRepository.findByCode(skillCode).orElse(null);

        if (skill == null) {
            return false;
        }

        SkillScore score =
                skillScoreRepository.findByUserId(userId).stream()
                        .filter(item -> item.getSkillId().equals(skill.getId()))
                        .findFirst()
                        .orElse(null);

        if (score == null
                || score.getVerifiedScore() == null
                || score.getVerifiedScore().compareTo(minScore) < 0) {
            return false;
        }

        Set<EvidenceSource> sources = new HashSet<>();

        List<SkillEvidence> evidences =
                skillEvidenceRepository.findByUserIdOrderByRecordedAtDesc(userId);

        for (SkillEvidence evidence : evidences) {
            if (evidence.getSkillId().equals(skill.getId())
                    && evidence.isVerified()
                    && evidence.getSource() != EvidenceSource.SELF) {
                sources.add(evidence.getSource());
            }
        }

        return sources.size() >= minSources;
    }

    private boolean isInternshipEligible(Long userId, JsonNode rule) {
        BigDecimal minScore = BigDecimal.valueOf(rule.path("minScore").asDouble());

        String sourceCodePrefix = rule.path("sourceCodePrefix").asText("");

        BigDecimal minExternalScore = minScore.multiply(BigDecimal.TEN);

        List<ExternalRecord> records = externalRecordRepository.findByUserId(userId);

        for (ExternalRecord record : records) {
            if (!"INTERNSHIP".equals(record.getSource().name())) {
                continue;
            }

            if (record.getSourceCode() == null
                    || !record.getSourceCode().startsWith(sourceCodePrefix)) {
                continue;
            }

            if (record.getScore() != null && record.getScore().compareTo(minExternalScore) >= 0) {
                return true;
            }
        }

        return false;
    }
}
