package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.InterviewRound;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface InterviewRoundRepository extends JpaRepository<InterviewRound, Long> {

    List<InterviewRound> findByApplicationIdOrderByRoundNoAsc(Long applicationId);

    List<InterviewRound> findByApplicationIdIn(Collection<Long> applicationIds);

    Optional<InterviewRound> findByIdAndApplicationId(Long id, Long applicationId);

    int countByApplicationId(Long applicationId);
}
