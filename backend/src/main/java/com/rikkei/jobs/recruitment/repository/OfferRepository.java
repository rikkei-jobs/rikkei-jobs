package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.Offer;
import com.rikkei.jobs.recruitment.model.OfferStatus;
import jakarta.persistence.LockModeType;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Spring Data JPA Repository for Offer entities (UT-07). */
public interface OfferRepository extends JpaRepository<Offer, Long> {

    interface OverdueOfferRef {
        Long getId();

        Long getApplicationId();
    }

    Optional<Offer> findByApplicationId(Long applicationId);

    @Query("SELECT o.applicationId FROM Offer o WHERE o.id = :id")
    Optional<Long> findApplicationIdById(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Offer o WHERE o.id = :id")
    Optional<Offer> findByIdForUpdate(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Offer o WHERE o.applicationId = :applicationId")
    Optional<Offer> findByApplicationIdForUpdate(@Param("applicationId") Long applicationId);

    List<Offer> findByApplicationIdInOrderByCreatedAtDescIdDesc(Collection<Long> applicationIds);

    @Query(
            """
            SELECT o.id AS id, o.applicationId AS applicationId
            FROM Offer o
            WHERE o.status = :status
              AND o.responseDeadline <= :cutoff
            ORDER BY o.responseDeadline ASC, o.id ASC
            """)
    List<OverdueOfferRef> findOverdueOfferIds(
            @Param("status") OfferStatus status, @Param("cutoff") OffsetDateTime cutoff);
}
