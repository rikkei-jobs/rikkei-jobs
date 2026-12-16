package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.ContactRequest;
import com.rikkei.jobs.recruitment.model.ContactRequestStatus;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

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
}
