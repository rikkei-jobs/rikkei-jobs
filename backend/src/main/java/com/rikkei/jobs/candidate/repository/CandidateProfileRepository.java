package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CandidateProfileRepository extends JpaRepository<CandidateProfile, Long> {

    /**
     * Shared recruiter-visibility condition for DN-03, DN-06 and UT-03 (HS-05): the candidate opted
     * in ({@code is_public}) AND a reviewer approved the profile ({@code visibility = PUBLIC}).
     *
     * <p>The single-flag {@code existsByUserIdAndPublicProfileTrue} query was removed in HS-05 so
     * no caller can accidentally bypass the review gate.
     */
    boolean existsByUserIdAndPublicProfileTrueAndVisibility(
            Long userId, ProfileVisibility visibility);

    Page<CandidateProfile> findByVisibility(ProfileVisibility visibility, Pageable pageable);

    Page<CandidateProfile> findByVisibilityAndClassCodeIgnoreCase(
            ProfileVisibility visibility, String classCode, Pageable pageable);

    Page<CandidateProfile> findByVisibilityAndCourseNameIgnoreCase(
            ProfileVisibility visibility, String courseName, Pageable pageable);

    Page<CandidateProfile> findByVisibilityAndClassCodeIgnoreCaseAndCourseNameIgnoreCase(
            ProfileVisibility visibility, String classCode, String courseName, Pageable pageable);
}
