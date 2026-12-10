package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.PendingProfileReviewResponse;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.ProfileReviewAction;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.ProfileReviewRepository;
import com.rikkei.jobs.common.dto.PageResponse;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Bounded staff queue (HS-05/HS-06), ordered by actual submission time rather than later profile
 * edits. Supports optional class/course filters; only PENDING rows are ever returned.
 */
@Service
public class ProfileReviewQueueService {

    private final CandidateProfileRepository profileRepository;
    private final ProfileReviewRepository reviewRepository;

    public ProfileReviewQueueService(
            CandidateProfileRepository profileRepository,
            ProfileReviewRepository reviewRepository) {
        this.profileRepository = profileRepository;
        this.reviewRepository = reviewRepository;
    }

    /** HS-05 signature kept for compatibility; delegates with no class/course filter. */
    @Transactional(readOnly = true)
    public PageResponse<PendingProfileReviewResponse> pending(int page, int size, String sort) {
        return pending(page, size, sort, null, null);
    }

    @Transactional(readOnly = true)
    public PageResponse<PendingProfileReviewResponse> pending(
            int page, int size, String sort, String classCode, String courseName) {
        var pageable =
                ProfileReviewPagination.request(
                        page, size, sort, "submittedAt", "consentAt", "userId");
        String classFilter = classCode == null || classCode.isBlank() ? null : classCode.trim();
        String courseFilter = courseName == null || courseName.isBlank() ? null : courseName.trim();
        Page<CandidateProfile> profiles;
        if (classFilter != null && courseFilter != null) {
            profiles =
                    profileRepository.findByVisibilityAndClassCodeIgnoreCaseAndCourseNameIgnoreCase(
                            ProfileVisibility.PENDING, classFilter, courseFilter, pageable);
        } else if (classFilter != null) {
            profiles =
                    profileRepository.findByVisibilityAndClassCodeIgnoreCase(
                            ProfileVisibility.PENDING, classFilter, pageable);
        } else if (courseFilter != null) {
            profiles =
                    profileRepository.findByVisibilityAndCourseNameIgnoreCase(
                            ProfileVisibility.PENDING, courseFilter, pageable);
        } else {
            profiles = profileRepository.findByVisibility(ProfileVisibility.PENDING, pageable);
        }
        Set<Long> userIds =
                profiles.stream().map(CandidateProfile::getUserId).collect(Collectors.toSet());
        Map<Long, Long> rejected =
                userIds.isEmpty()
                        ? Map.of()
                        : ProfileReviewRepository.toMap(
                                reviewRepository.countByUserIdsAndAction(
                                        userIds, ProfileReviewAction.REJECT));
        var items =
                profiles.stream()
                        .map(
                                profile ->
                                        new PendingProfileReviewResponse(
                                                profile.getUserId(),
                                                profile.getFullName(),
                                                profile.getClassCode(),
                                                profile.getCourseName(),
                                                profile.getConsentAt(),
                                                rejected.getOrDefault(profile.getUserId(), 0L)))
                        .toList();
        return new PageResponse<>(
                items, page, size, profiles.getTotalElements(), profiles.getTotalPages());
    }
}
