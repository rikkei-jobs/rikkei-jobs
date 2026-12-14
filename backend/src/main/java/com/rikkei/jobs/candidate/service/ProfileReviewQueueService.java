package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.PendingProfileReviewResponse;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.ProfileReviewAction;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.ProfileReviewRepository;
import com.rikkei.jobs.common.dto.PageResponse;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.data.core.PropertyPath;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Bounded staff queue (HS-05/HS-06), ordered by actual submission time rather than later profile
 * edits. Supports server-side name search (never PII), class/course filters; only PENDING rows are
 * ever returned.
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

    /** HS-05 signature kept for compatibility; delegates with no search/class/course filter. */
    @Transactional(readOnly = true)
    public PageResponse<PendingProfileReviewResponse> pending(int page, int size, String sort) {
        return pending(page, size, sort, null, null, null);
    }

    @Transactional(readOnly = true)
    public PageResponse<PendingProfileReviewResponse> pending(
            int page, int size, String sort, String q, String classCode, String courseName) {
        var pageable =
                ProfileReviewPagination.request(
                        page,
                        size,
                        sort,
                        "submittedAt",
                        PropertyPath.of((CandidateProfile profile) -> profile.getConsentAt()),
                        PropertyPath.of((CandidateProfile profile) -> profile.getUserId()));
        String qFilter = trimToNull(q);
        String classFilter = trimToNull(classCode);
        String courseFilter = trimToNull(courseName);

        Specification<CandidateProfile> spec =
                (root, query, cb) -> {
                    List<Predicate> predicates = new ArrayList<>();
                    predicates.add(cb.equal(root.get("visibility"), ProfileVisibility.PENDING));
                    if (qFilter != null) {
                        // Search fullName only (never email/phone) to avoid a PII oracle.
                        String pattern = "%" + escapeLike(qFilter.toLowerCase(Locale.ROOT)) + "%";
                        predicates.add(
                                cb.like(
                                        cb.lower(cb.coalesce(root.<String>get("fullName"), "")),
                                        pattern,
                                        '!'));
                    }
                    if (classFilter != null) {
                        predicates.add(
                                cb.equal(
                                        cb.lower(root.<String>get("classCode")),
                                        classFilter.toLowerCase(Locale.ROOT)));
                    }
                    if (courseFilter != null) {
                        predicates.add(
                                cb.equal(
                                        cb.lower(root.<String>get("courseName")),
                                        courseFilter.toLowerCase(Locale.ROOT)));
                    }
                    return cb.and(predicates.toArray(Predicate[]::new));
                };

        Page<CandidateProfile> profiles = profileRepository.findAll(spec, pageable);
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
                                                displayName(profile),
                                                profile.getClassCode(),
                                                profile.getCourseName(),
                                                profile.getConsentAt(),
                                                rejected.getOrDefault(profile.getUserId(), 0L)))
                        .toList();
        return new PageResponse<>(
                items, page, size, profiles.getTotalElements(), profiles.getTotalPages());
    }

    static String displayName(CandidateProfile profile) {
        String fullName = profile.getFullName();
        return fullName == null || fullName.isBlank()
                ? "Ứng viên #" + profile.getUserId()
                : fullName.trim();
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String escapeLike(String value) {
        return value.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }
}
