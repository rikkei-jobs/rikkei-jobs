package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.Offer;
import com.rikkei.jobs.recruitment.model.OfferStatus;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface OfferRepository extends JpaRepository<Offer, Long> {

    Optional<Offer> findByApplicationId(Long applicationId);

    List<Offer> findByApplicationIdInOrderByCreatedAtDescIdDesc(Collection<Long> applicationIds);

    List<Offer> findByStatusAndResponseDeadlineBefore(
            OfferStatus status, OffsetDateTime deadlineCutoff);
}
