package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.ContactAccessLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

/** Spring Data JPA repository for {@link ContactAccessLog} (UT-03). */
public interface ContactAccessLogRepository
        extends JpaRepository<ContactAccessLog, Long>, JpaSpecificationExecutor<ContactAccessLog> {

    Page<ContactAccessLog> findByUserId(Long userId, Pageable pageable);
}
