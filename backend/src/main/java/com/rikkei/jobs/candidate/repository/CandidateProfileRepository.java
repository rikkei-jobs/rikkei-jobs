package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.dto.PublicCandidateSummaryDto;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
import java.util.List;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface CandidateProfileRepository
        extends JpaRepository<CandidateProfile, Long>, JpaSpecificationExecutor<CandidateProfile> {

    /**
     * Shared recruiter-visibility condition for DN-03, DN-06 and UT-03: the candidate opted in
     * ({@code is_public}) AND a reviewer approved the profile ({@code visibility = PUBLIC}).
     *
     * <p>The single-flag {@code existsByUserIdAndPublicProfileTrue} query was removed in HS-05 so
     * no caller can accidentally bypass the review gate.
     */
    boolean existsByUserIdAndPublicProfileTrueAndVisibility(
            Long userId, ProfileVisibility visibility);

    Page<CandidateProfile> findByVisibility(ProfileVisibility visibility, Pageable pageable);

    @Query(
            "SELECT p.userId FROM CandidateProfile p "
                    + "WHERE p.publicProfile = true "
                    + "AND p.visibility = com.rikkei.jobs.candidate.model.ProfileVisibility.PUBLIC "
                    + "ORDER BY p.userId ASC")
    List<Long> findAllPublicUserIds();

    @Query(
            "SELECT new com.rikkei.jobs.candidate.dto.PublicCandidateSummaryDto("
                    + "p.userId, p.fullName, p.classCode, p.courseName, p.headline, p.avatarUrl) "
                    + "FROM CandidateProfile p "
                    + "WHERE p.publicProfile = true "
                    + "AND p.visibility = com.rikkei.jobs.candidate.model.ProfileVisibility.PUBLIC "
                    + "ORDER BY p.userId ASC")
    List<PublicCandidateSummaryDto> findAllPublicCandidateSummaries();

    @Query(
            "SELECT p.userId FROM CandidateProfile p WHERE p.publicProfile = true "
                    + "AND p.visibility = com.rikkei.jobs.candidate.model.ProfileVisibility.PUBLIC")
    List<Long> findPublicCandidateUserIds();

    @Query(
            "SELECT new com.rikkei.jobs.candidate.dto.PublicCandidateSummaryDto("
                    + "p.userId, p.fullName, p.classCode, p.courseName, p.headline, p.avatarUrl) "
                    + "FROM CandidateProfile p "
                    + "WHERE p.userId IN :userIds "
                    + "AND p.publicProfile = true "
                    + "AND p.visibility = com.rikkei.jobs.candidate.model.ProfileVisibility.PUBLIC "
                    + "ORDER BY p.userId ASC")
    List<PublicCandidateSummaryDto> findPublicCandidateSummariesByUserIds(
            @Param("userIds") Set<Long> userIds);

    /**
     * Back-fills LMS data on a profile row that was created without it (for example by a PUT before
     * the first GET, or by an older seed). LMS-owned program/class/course take the LMS value when
     * one is supplied; full name and email are filled only while still empty so a candidate's own
     * edits are never overwritten. A single UPDATE avoids a lost update against a concurrent PUT.
     */
    @Transactional(rollbackFor = Exception.class)
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(
            "update CandidateProfile p set"
                    + " p.program = coalesce(:program, p.program),"
                    + " p.classCode = coalesce(:classCode, p.classCode),"
                    + " p.courseName = coalesce(:courseName, p.courseName),"
                    + " p.fullName = coalesce(p.fullName, :fullName),"
                    + " p.email = coalesce(p.email, :email)"
                    + " where p.userId = :userId")
    int fillMissingLmsData(
            @Param("userId") Long userId,
            @Param("fullName") String fullName,
            @Param("email") String email,
            @Param("program") String program,
            @Param("classCode") String classCode,
            @Param("courseName") String courseName);

    @Query(
            "SELECT p.userId FROM CandidateProfile p "
                    + "WHERE p.courseName IS NOT NULL "
                    + "AND LOWER(TRIM(p.courseName)) = LOWER(TRIM(:courseName))")
    java.util.List<Long> findUserIdsByCourseNameIgnoreCase(@Param("courseName") String courseName);

    @Query(
            "SELECT DISTINCT TRIM(p.courseName) FROM CandidateProfile p "
                    + "WHERE p.courseName IS NOT NULL AND TRIM(p.courseName) <> '' "
                    + "ORDER BY TRIM(p.courseName) ASC")
    java.util.List<String> findDistinctCourseNames();
}
