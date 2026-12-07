package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.CandidateFile;
import java.util.Collection;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CandidateFileRepository extends JpaRepository<CandidateFile, Long> {

    void deleteAllByUserIdAndIdIn(Long userId, Collection<Long> ids);
}
