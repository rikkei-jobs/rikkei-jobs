package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.InterviewSlot;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Spring Data JPA repository for {@link InterviewSlot} entities (UT-06). */
public interface InterviewSlotRepository extends JpaRepository<InterviewSlot, Long> {

    List<InterviewSlot> findByRoundIdOrderByStartAtAsc(Long roundId);

    List<InterviewSlot> findByRoundIdInOrderByStartAtAsc(Collection<Long> roundIds);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM InterviewSlot s WHERE s.id = :id AND s.roundId = :roundId")
    Optional<InterviewSlot> findLockedByIdAndRoundId(
            @Param("id") Long id, @Param("roundId") Long roundId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM InterviewSlot s WHERE s.roundId = :roundId ORDER BY s.startAt ASC")
    List<InterviewSlot> findLockedByRoundId(@Param("roundId") Long roundId);
}
