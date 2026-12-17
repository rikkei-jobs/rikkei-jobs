package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.ProfileReviewResponse;
import com.rikkei.jobs.candidate.dto.ProfileVisibilityResponse;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.ProfileReview;
import com.rikkei.jobs.candidate.model.ProfileReviewAction;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.ProfileReviewRepository;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.time.Clock;
import java.time.OffsetDateTime;
import org.springframework.data.core.PropertyPath;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * HS-05 profile visibility workflow.
 *
 * <pre>
 * PRIVATE  --submit-->  PENDING  --approve--> PUBLIC
 *                          |  \--reject---> REJECTED --submit--> PENDING
 *                          \--withdraw--> PRIVATE
 * PUBLIC   --withdraw-->  PRIVATE
 * </pre>
 *
 * <p>Any transition outside that machine returns 409. Every accepted transition writes one {@code
 * profile_reviews} row with the actor and timestamp.
 */
@Service
public class ProfileVisibilityService {

    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy hồ sơ ứng viên";
    private static final String INVALID_TRANSITION_MESSAGE =
            "Trạng thái hồ sơ hiện tại không cho phép thao tác này";

    private final CandidateProfileRepository profileRepository;
    private final ProfileReviewRepository reviewRepository;
    private final Clock clock;

    public ProfileVisibilityService(
            CandidateProfileRepository profileRepository,
            ProfileReviewRepository reviewRepository,
            Clock clock) {
        this.profileRepository = profileRepository;
        this.reviewRepository = reviewRepository;
        this.clock = clock;
    }

    /**
     * Shared recruiter-visibility rule for DN-03, DN-06 and UT-03: the candidate opted in AND a
     * reviewer approved the profile.
     */
    @Transactional(readOnly = true)
    public boolean isVisibleToRecruiters(Long userId) {
        return profileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                userId, ProfileVisibility.PUBLIC);
    }

    @Transactional(readOnly = true)
    public ProfileVisibilityResponse currentState(Long userId) {
        return profileRepository
                .findById(userId)
                .map(this::toState)
                // A candidate who has never opened their profile is PRIVATE, not missing.
                .orElseGet(
                        () ->
                                new ProfileVisibilityResponse(
                                        ProfileVisibility.PRIVATE.name(),
                                        false,
                                        false,
                                        null,
                                        null,
                                        null));
    }

    /** Builds the state payload; the rejection reason only surfaces while REJECTED. */
    private ProfileVisibilityResponse toState(CandidateProfile profile) {
        String lastRejection =
                profile.getVisibility() == ProfileVisibility.REJECTED
                        ? reviewRepository
                                .findFirstByUserIdAndActionOrderByCreatedAtDescIdDesc(
                                        profile.getUserId(), ProfileReviewAction.REJECT)
                                .map(ProfileReview::getReason)
                                .orElse(null)
                        : null;
        return new ProfileVisibilityResponse(
                profile.getVisibility().name(),
                profile.isPublicProfile(),
                profile.isVisibleToRecruiters(),
                lastRejection,
                profile.getConsentAt(),
                profile.getConsentWithdrawnAt());
    }

    @Transactional(readOnly = true)
    public PageResponse<ProfileReviewResponse> history(
            Long userId, int page, int size, String sort) {
        var pageable =
                ProfileReviewPagination.request(
                        page,
                        size,
                        sort,
                        "createdAt",
                        PropertyPath.of((ProfileReview review) -> review.getCreatedAt()),
                        PropertyPath.of((ProfileReview review) -> review.getId()));
        Page<ProfileReview> reviews = reviewRepository.findByUserId(userId, pageable);
        var items =
                reviews.stream()
                        .map(
                                review ->
                                        new ProfileReviewResponse(
                                                review.getId(),
                                                review.getAction().name(),
                                                review.getReason(),
                                                review.getActorId(),
                                                review.getCreatedAt()))
                        .toList();
        return new PageResponse<>(
                items, page, size, reviews.getTotalElements(), reviews.getTotalPages());
    }

    /**
     * Candidate submits for review. Requires explicit consent and the candidate's own intent to be
     * public; PENDING and PUBLIC are already submitted, so they return 409.
     */
    @Transactional(rollbackFor = Exception.class)
    public ProfileVisibilityResponse submit(Long userId, boolean consent) {
        if (!consent) {
            throw new ValidationException(
                    "Bạn cần đồng ý điều khoản công khai hồ sơ trước khi gửi duyệt");
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        // A fresh candidate has no row yet; build it in memory and persist once below.
        CandidateProfile profile =
                profileRepository
                        .findById(userId)
                        .orElseGet(() -> new CandidateProfile(userId, now));
        if (profile.getVisibility() == ProfileVisibility.PENDING
                || profile.getVisibility() == ProfileVisibility.PUBLIC) {
            throw new ConflictException(
                    "INVALID_VISIBILITY_TRANSITION", INVALID_TRANSITION_MESSAGE);
        }

        profile.submitForReview(now);
        // Flush versioned update before writing audit history so optimistic lock conflicts fail
        // fast.
        profileRepository.saveAndFlush(profile);
        recordReview(userId, ProfileReviewAction.SUBMIT, null, userId, now);
        return toState(profile);
    }

    /** Candidate withdraws. Takes effect immediately; only PENDING and PUBLIC can be withdrawn. */
    @Transactional(rollbackFor = Exception.class)
    public ProfileVisibilityResponse withdraw(Long userId) {
        CandidateProfile profile = profileRepository.findById(userId).orElse(null);
        if (profile == null
                || (profile.getVisibility() != ProfileVisibility.PENDING
                        && profile.getVisibility() != ProfileVisibility.PUBLIC)) {
            throw new ConflictException(
                    "INVALID_VISIBILITY_TRANSITION", INVALID_TRANSITION_MESSAGE);
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        profile.withdrawFromReview(now);
        profileRepository.saveAndFlush(profile);
        recordReview(userId, ProfileReviewAction.WITHDRAW, null, userId, now);
        return toState(profile);
    }

    /** Staff approves. Only PENDING can be approved. */
    @Transactional(rollbackFor = Exception.class)
    public ProfileVisibilityResponse approve(Long actorId, Long userId) {
        CandidateProfile profile = requirePending(userId);
        OffsetDateTime now = OffsetDateTime.now(clock);
        profile.approve(now);
        profileRepository.saveAndFlush(profile);
        recordReview(userId, ProfileReviewAction.APPROVE, null, actorId, now);
        return toState(profile);
    }

    /** Staff rejects with a mandatory reason. Only PENDING can be rejected. */
    @Transactional(rollbackFor = Exception.class)
    public ProfileVisibilityResponse reject(Long actorId, Long userId, String reason) {
        if (reason == null || reason.isBlank()) {
            throw new ValidationException("Lý do từ chối không được để trống");
        }
        CandidateProfile profile = requirePending(userId);
        OffsetDateTime now = OffsetDateTime.now(clock);
        profile.reject(now);
        profileRepository.saveAndFlush(profile);
        recordReview(userId, ProfileReviewAction.REJECT, reason.trim(), actorId, now);
        return toState(profile);
    }

    private CandidateProfile requireProfile(Long userId) {
        return profileRepository
                .findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND_MESSAGE));
    }

    private CandidateProfile requirePending(Long userId) {
        CandidateProfile profile = requireProfile(userId);
        if (profile.getVisibility() != ProfileVisibility.PENDING) {
            throw new ConflictException(
                    "INVALID_VISIBILITY_TRANSITION", INVALID_TRANSITION_MESSAGE);
        }
        return profile;
    }

    private void recordReview(
            Long userId,
            ProfileReviewAction action,
            String reason,
            Long actorId,
            OffsetDateTime now) {
        reviewRepository.save(new ProfileReview(userId, action, reason, actorId, now));
    }
}
