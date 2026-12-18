package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.ContactRequest;
import com.rikkei.jobs.recruitment.model.ContactRequestStatus;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Spring Data JPA repository for {@link ContactRequest} (UT-03). */
public interface ContactRequestRepository
        extends JpaRepository<ContactRequest, Long>, JpaSpecificationExecutor<ContactRequest> {

    boolean existsByCompanyIdAndUserIdAndStatus(
            Long companyId, Long userId, ContactRequestStatus status);

    List<ContactRequest> findByCompanyIdAndUserIdInOrderByCreatedAtDescIdDesc(
            Long companyId, Collection<Long> userIds);

    Optional<ContactRequest> findFirstByCompanyIdAndUserIdOrderByCreatedAtDescIdDesc(
            Long companyId, Long userId);

    Page<ContactRequest> findByStatus(ContactRequestStatus status, Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM ContactRequest r WHERE r.id = :id")
    Optional<ContactRequest> findByIdForUpdate(@Param("id") Long id);
}
