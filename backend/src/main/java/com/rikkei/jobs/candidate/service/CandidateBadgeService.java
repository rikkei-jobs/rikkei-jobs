package com.rikkei.jobs.candidate.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.candidate.dto.response.BadgeResponse;
import com.rikkei.jobs.candidate.model.Badge;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
import com.rikkei.jobs.candidate.model.UserBadge;
import com.rikkei.jobs.candidate.repository.BadgeRepository;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.UserBadgeRepository;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class CandidateBadgeService {

    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy hồ sơ năng lực";

    private final BadgeRepository badgeRepository;
    private final UserBadgeRepository userBadgeRepository;
    private final CandidateProfileRepository candidateProfileRepository;
    private final ObjectMapper objectMapper;

    public CandidateBadgeService(
            BadgeRepository badgeRepository,
            UserBadgeRepository userBadgeRepository,
            CandidateProfileRepository candidateProfileRepository,
            ObjectMapper objectMapper) {
        this.badgeRepository = badgeRepository;
        this.userBadgeRepository = userBadgeRepository;
        this.candidateProfileRepository = candidateProfileRepository;
        this.objectMapper = objectMapper;
    }

    /**
     * Returns badges of a candidate according to D6 ownership and HS-05 two-key profile visibility
     * rules.
     */
    public List<BadgeResponse> getBadges(Long viewerUserId, String viewerRole, Long targetUserId) {
        boolean isSelf =
                OwnershipGuard.requireSelfOrRoles(
                        viewerUserId,
                        viewerRole,
                        targetUserId,
                        Set.of(OwnershipGuard.ROLE_CANDIDATE),
                        Set.of(OwnershipGuard.ROLE_HR),
                        NOT_FOUND_MESSAGE);

        if (!isSelf
                && !candidateProfileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                        targetUserId, ProfileVisibility.PUBLIC)) {
            throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
        }

        Map<Long, Badge> badgesById =
                badgeRepository.findAll().stream()
                        .collect(Collectors.toMap(Badge::getId, Function.identity()));

        List<UserBadge> userBadges =
                userBadgeRepository.findByUserIdOrderByGrantedAtDescIdDesc(targetUserId);

        return userBadges.stream()
                .filter(userBadge -> badgesById.containsKey(userBadge.getBadgeId()))
                .map(
                        userBadge -> {
                            Badge badge = badgesById.get(userBadge.getBadgeId());
                            return new BadgeResponse(
                                    badge.getId(),
                                    badge.getCode(),
                                    badge.getName(),
                                    badge.getIcon(),
                                    userBadge.getGrantedAt(),
                                    userBadge.getRevokedAt(),
                                    userBadge.isActive(),
                                    BadgeRuleParser.parse(objectMapper, badge.getRule()));
                        })
                .toList();
    }
}
