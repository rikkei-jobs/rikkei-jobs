package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.ScoreWeight;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ScoreWeightRepository
    extends JpaRepository<ScoreWeight, String> {
}
