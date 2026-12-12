package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.PendingProfileReviewResponse;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.data.core.PropertyPath;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Bounded staff queue, ordered by actual submission time rather than later profile edits. */
@Service
public class ProfileReviewQueueService {

    private final CandidateProfileRepository profileRepository;
    private final IdentityPublicService identityPublicService;

    public ProfileReviewQueueService(
            CandidateProfileRepository profileRepository,
            IdentityPublicService identityPublicService) {
        this.profileRepository = profileRepository;
        this.identityPublicService = identityPublicService;
    }

    @Transactional(readOnly = true)
    public PageResponse<PendingProfileReviewResponse> pending(int page, int size, String sort) {
        var pageable =
                ProfileReviewPagination.request(
                        page,
                        size,
                        sort,
                        "submittedAt",
                        PropertyPath.of((CandidateProfile profile) -> profile.getConsentAt()),
                        PropertyPath.of((CandidateProfile profile) -> profile.getUserId()));
        Page<CandidateProfile> profiles =
                profileRepository.findByVisibility(ProfileVisibility.PENDING, pageable);
        Set<Long> userIds =
                profiles.stream().map(CandidateProfile::getUserId).collect(Collectors.toSet());
        Map<Long, UserSummaryDto> users =
                userIds.isEmpty() ? Map.of() : identityPublicService.getUsersByIds(userIds);
        var items =
                profiles.stream()
                        .map(
                                profile -> {
                                    UserSummaryDto user = users.get(profile.getUserId());
                                    return new PendingProfileReviewResponse(
                                            profile.getUserId(),
                                            user == null ? null : user.fullName(),
                                            user == null ? null : user.email(),
                                            profile.getConsentAt());
                                })
                        .toList();
        return new PageResponse<>(
                items, page, size, profiles.getTotalElements(), profiles.getTotalPages());
    }
}
