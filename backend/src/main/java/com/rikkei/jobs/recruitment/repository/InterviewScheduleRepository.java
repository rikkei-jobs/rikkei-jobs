package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.InterviewSchedule;
import com.rikkei.jobs.recruitment.model.InterviewScheduleStatus;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface InterviewScheduleRepository extends JpaRepository<InterviewSchedule, Long> {

    List<InterviewSchedule> findByRoundIdOrderByCreatedAtDescIdDesc(Long roundId);

    List<InterviewSchedule> findByRoundIdInOrderByCreatedAtDescIdDesc(Collection<Long> roundIds);

    Optional<InterviewSchedule> findByRoundIdAndStatus(
            Long roundId, InterviewScheduleStatus status);

    List<InterviewSchedule> findByStatus(InterviewScheduleStatus status);
}
