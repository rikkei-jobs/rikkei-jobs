package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.ApplicationStatusHistory;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

/** Spring Data JPA Repository for ApplicationStatusHistory entities. */
public interface ApplicationStatusHistoryRepository
        extends JpaRepository<ApplicationStatusHistory, Long> {

    /** Retrieves all history transitions for an application in ascending chronological order. */
    List<ApplicationStatusHistory> findByApplicationIdOrderByCreatedAtAscIdAsc(Long applicationId);
}
