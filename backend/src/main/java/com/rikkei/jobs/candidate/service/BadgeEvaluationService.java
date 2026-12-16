package com.rikkei.jobs.candidate.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.CandidateInternshipView;
import com.rikkei.jobs.candidate.dto.response.BadgeRuleDto;
import com.rikkei.jobs.candidate.model.Badge;
import com.rikkei.jobs.candidate.model.EvidenceSource;
import com.rikkei.jobs.candidate.model.SkillEvidence;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.model.UserBadge;
import com.rikkei.jobs.candidate.repository.BadgeRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.candidate.repository.UserBadgeRepository;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class BadgeEvaluationService {

    private static final String RULE_TYPE_SKILL_SCORE = "SKILL_SCORE";
    private static final String RULE_TYPE_INTERNSHIP_FINAL_SCORE = "INTERNSHIP_FINAL_SCORE";

    private final BadgeRepository badgeRepository;
    private final UserBadgeRepository userBadgeRepository;
    private final SkillCatalogService skillCatalogService;
    private final SkillScoreRepository skillScoreRepository;
    private final SkillEvidenceRepository skillEvidenceRepository;
    private final CandidateInternshipProvider candidateInternshipProvider;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public BadgeEvaluationService(
            BadgeRepository badgeRepository,
            UserBadgeRepository userBadgeRepository,
            SkillCatalogService skillCatalogService,
            SkillScoreRepository skillScoreRepository,
            SkillEvidenceRepository skillEvidenceRepository,
            CandidateInternshipProvider candidateInternshipProvider,
            ObjectMapper objectMapper,
            Clock clock) {
        this.badgeRepository = badgeRepository;
        this.userBadgeRepository = userBadgeRepository;
        this.skillCatalogService = skillCatalogService;
        this.skillScoreRepository = skillScoreRepository;
        this.skillEvidenceRepository = skillEvidenceRepository;
        this.candidateInternshipProvider = candidateInternshipProvider;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    @Transactional(rollbackFor = Exception.class)
    public void evaluateUserBadges(Long userId) {
        OffsetDateTime now = OffsetDateTime.now(clock);

        List<Badge> badges = badgeRepository.findAll();
        if (badges.isEmpty()) {
            return;
        }

        // Pre-parse rules and batch-load all cross-table data before looping to avoid N+1 queries.
        Map<Long, BadgeRuleDto> rulesByBadgeId = new HashMap<>();
        Set<String> requiredSkillCodes = new HashSet<>();
        for (Badge badge : badges) {
            BadgeRuleDto rule = BadgeRuleParser.parse(objectMapper, badge.getRule());
            rulesByBadgeId.put(badge.getId(), rule);
            if (rule != null && rule.skillCode() != null && !rule.skillCode().isBlank()) {
                requiredSkillCodes.add(rule.skillCode());
            }
        }

        Map<String, SkillDto> skillsByCode =
                requiredSkillCodes.isEmpty()
                        ? Map.of()
                        : skillCatalogService.findByCodes(requiredSkillCodes);

        Map<Integer, SkillScore> scoresBySkillId =
                skillScoreRepository.findByUserId(userId).stream()
                        .collect(
                                Collectors.toMap(
                                        SkillScore::getSkillId,
                                        Function.identity(),
                                        (first, second) -> first));

        Map<Integer, Set<EvidenceSource>> verifiedSourcesBySkillId = new HashMap<>();
        for (SkillEvidence evidence :
                skillEvidenceRepository.findByUserIdOrderByRecordedAtDesc(userId)) {
            if (evidence.isVerified() && evidence.getSource() != EvidenceSource.SELF) {
                verifiedSourcesBySkillId
                        .computeIfAbsent(evidence.getSkillId(), ignored -> new HashSet<>())
                        .add(evidence.getSource());
            }
        }

        List<CandidateInternshipView> internships =
                candidateInternshipProvider.findInternships(userId);

        Map<Long, UserBadge> activeBadges = new HashMap<>();
        for (UserBadge userBadge : userBadgeRepository.findByUserIdAndRevokedAtIsNull(userId)) {
            activeBadges.put(userBadge.getBadgeId(), userBadge);
        }

        List<UserBadge> toSave = new ArrayList<>();
        for (Badge badge : badges) {
            BadgeRuleDto rule = rulesByBadgeId.get(badge.getId());
            boolean eligible =
                    isEligible(
                            rule,
                            skillsByCode,
                            scoresBySkillId,
                            verifiedSourcesBySkillId,
                            internships);
            UserBadge active = activeBadges.get(badge.getId());

            if (eligible && active == null) {
                toSave.add(new UserBadge(userId, badge.getId(), now));
            } else if (!eligible && active != null) {
                active.revoke(now);
                toSave.add(active);
            }
        }

        if (!toSave.isEmpty()) {
            userBadgeRepository.saveAll(toSave);
        }
    }

    private boolean isEligible(
            BadgeRuleDto rule,
            Map<String, SkillDto> skillsByCode,
            Map<Integer, SkillScore> scoresBySkillId,
            Map<Integer, Set<EvidenceSource>> verifiedSourcesBySkillId,
            List<CandidateInternshipView> internships) {
        if (rule == null || rule.type() == null || rule.type().isBlank()) {
            return false;
        }
        return switch (rule.type()) {
            case RULE_TYPE_SKILL_SCORE ->
                    isSkillScoreEligible(
                            rule, skillsByCode, scoresBySkillId, verifiedSourcesBySkillId);
            case RULE_TYPE_INTERNSHIP_FINAL_SCORE -> isInternshipEligible(rule, internships);
            default -> false;
        };
    }

    private boolean isSkillScoreEligible(
            BadgeRuleDto rule,
            Map<String, SkillDto> skillsByCode,
            Map<Integer, SkillScore> scoresBySkillId,
            Map<Integer, Set<EvidenceSource>> verifiedSourcesBySkillId) {
        if (rule.skillCode() == null
                || rule.skillCode().isBlank()
                || rule.minScore() == null
                || rule.minSources() == null
                || rule.minSources() < 0) {
            return false;
        }
        SkillDto skill = skillsByCode.get(rule.skillCode());
        if (skill == null) {
            return false;
        }
        SkillScore score = scoresBySkillId.get(skill.id());
        if (score == null
                || score.getVerifiedScore() == null
                || score.getVerifiedScore().compareTo(rule.minScore()) < 0) {
            return false;
        }
        Set<EvidenceSource> sources = verifiedSourcesBySkillId.getOrDefault(skill.id(), Set.of());
        return sources.size() >= rule.minSources();
    }

    private boolean isInternshipEligible(
            BadgeRuleDto rule, List<CandidateInternshipView> internships) {
        if (rule.minScore() == null || internships == null || internships.isEmpty()) {
            return false;
        }
        String prefix = rule.sourceCodePrefix();
        boolean hasPrefix = prefix != null && !prefix.isBlank();
        for (CandidateInternshipView internship : internships) {
            if (hasPrefix
                    && (internship.batchId() == null || !internship.batchId().startsWith(prefix))) {
                continue;
            }
            if (internship.finalScore() != null
                    && internship.finalScore().compareTo(rule.minScore()) >= 0) {
                return true;
            }
        }
        return false;
    }
}
