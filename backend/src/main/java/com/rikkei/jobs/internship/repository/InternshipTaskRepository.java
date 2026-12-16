package com.rikkei.jobs.internship.repository;

import com.rikkei.jobs.internship.model.InternshipTask;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InternshipTaskRepository extends JpaRepository<InternshipTask, Long> {

    List<InternshipTask> findByInternshipId(Long internshipId);

    List<InternshipTask> findByInternshipIdOrderByIdAsc(Long internshipId);

    List<InternshipTask> findByInternshipIdAndAcceptedAtIsNotNullOrderByAcceptedAtAscIdAsc(
            Long internshipId);
}
