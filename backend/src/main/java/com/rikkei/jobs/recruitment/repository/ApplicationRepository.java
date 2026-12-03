package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import java.util.Collection;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface ApplicationRepository extends JpaRepository<Application, Long> {

    List<Application> findByUserIdOrderByCreatedAtDesc(Long userId);

    @Query(
            """
            SELECT a FROM Application a
            WHERE (:jobId IS NULL OR a.jobId = :jobId)
              AND (:status IS NULL OR a.status = :status)
            ORDER BY a.createdAt DESC, a.id DESC
            """)
    Page<Application> findFiltered(
            @Param("jobId") Long jobId,
            @Param("status") ApplicationStatus status,
            Pageable pageable);

    @Query(
            """
            SELECT a FROM Application a
            WHERE a.jobId IN :jobIds
              AND (:jobId IS NULL OR a.jobId = :jobId)
              AND (:status IS NULL OR a.status = :status)
            ORDER BY a.createdAt DESC, a.id DESC
            """)
    Page<Application> findFilteredByJobIds(
            @Param("jobIds") Collection<Long> jobIds,
            @Param("jobId") Long jobId,
            @Param("status") ApplicationStatus status,
            Pageable pageable);
}
