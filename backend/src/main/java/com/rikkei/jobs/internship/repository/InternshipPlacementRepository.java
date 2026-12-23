package com.rikkei.jobs.internship.repository;

import com.rikkei.jobs.internship.model.InternshipPlacement;
import com.rikkei.jobs.internship.model.InternshipPlacementStatus;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InternshipPlacementRepository extends JpaRepository<InternshipPlacement, Long> {

    boolean existsByApplicationIdAndStatus(Long applicationId, InternshipPlacementStatus status);

    boolean existsByUserIdAndBatchIdAndStatus(
            Long userId, String batchId, InternshipPlacementStatus status);

    List<InternshipPlacement> findAllByJobIdInAndStatusOrderByPlacedAtDescIdDesc(
            Collection<Long> jobIds, InternshipPlacementStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM InternshipPlacement p WHERE p.id = :id")
    Optional<InternshipPlacement> findByIdForUpdate(@Param("id") Long id);

    List<InternshipPlacement> findAllByUserIdAndStatusOrderByPlacedAtDescIdDesc(
            Long userId, InternshipPlacementStatus status);
}
