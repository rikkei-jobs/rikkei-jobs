package com.rikkei.jobs.learning.repository;

import com.rikkei.jobs.learning.model.Enrollment;
import com.rikkei.jobs.learning.model.EnrollmentStatus;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Repository of the learning module {@code enrollments} table (DT-02). */
public interface EnrollmentRepository extends JpaRepository<Enrollment, Long> {

    List<Enrollment> findByUserIdOrderByEnrolledAtDescIdDesc(Long userId);

    /** DT-04: batch cohort load for the STAFF monitoring screen (one query for a whole page). */
    List<Enrollment> findByUserIdInOrderByEnrolledAtDescIdDesc(Collection<Long> userIds);

    Optional<Enrollment> findByUserIdAndLmsCourseId(Long userId, String lmsCourseId);

    boolean existsByUserIdAndLmsCourseId(Long userId, String lmsCourseId);

    List<Enrollment> findByStatusIn(Collection<EnrollmentStatus> statuses);

    List<Enrollment> findByUserIdAndStatusIn(Long userId, Collection<EnrollmentStatus> statuses);

    /**
     * Distinct candidate ids holding at least one enrollment in {@code statuses}, paged so the
     * daily refresh job never loads an unbounded set.
     */
    @Query(
            "select distinct e.userId from Enrollment e"
                    + " where e.status in :statuses order by e.userId asc")
    Page<Long> findDistinctUserIdsByStatusIn(
            Collection<EnrollmentStatus> statuses, Pageable pageable);

    boolean existsBySkillId(Integer skillId);
}
