package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.ChangeLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

/** Repository of the NT-12 audit trail (change_logs). */
public interface ChangeLogRepository
        extends JpaRepository<ChangeLog, Long>, JpaSpecificationExecutor<ChangeLog> {}
