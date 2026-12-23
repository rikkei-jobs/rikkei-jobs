package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.DataReport;
import com.rikkei.jobs.candidate.model.DataReportStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

/** Repository of candidate data-wrongness reports (NT-12). */
public interface DataReportRepository extends JpaRepository<DataReport, Long> {

    Page<DataReport> findByUserIdOrderByCreatedAtDescIdDesc(Long userId, Pageable pageable);

    Page<DataReport> findByStatusOrderByCreatedAtDescIdDesc(
            DataReportStatus status, Pageable pageable);

    Page<DataReport> findAllByOrderByCreatedAtDescIdDesc(Pageable pageable);
}
