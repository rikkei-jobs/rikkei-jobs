package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.EmploymentRecord;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface EmploymentRecordRepository extends JpaRepository<EmploymentRecord, Long> {

    List<EmploymentRecord> findByUserIdOrderByStartDateDescCreatedAtDesc(Long userId);

    Optional<EmploymentRecord> findByApplicationId(Long applicationId);

    List<EmploymentRecord> findByApplicationIdIn(Collection<Long> applicationIds);
}
