package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.CandidateProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public interface CandidateProfileRepository extends JpaRepository<CandidateProfile, Long> {

    boolean existsByUserIdAndPublicProfileTrue(Long userId);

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
}
