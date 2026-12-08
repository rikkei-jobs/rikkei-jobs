package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.Cv;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CvRepository extends JpaRepository<Cv, Long> {

    @EntityGraph(attributePaths = "sections")
    List<Cv> findByUserIdOrderByIdAsc(Long userId);

    @EntityGraph(attributePaths = "sections")
    Optional<Cv> findWithSectionsById(Long id);

    @EntityGraph(attributePaths = "sections")
    Optional<Cv> findWithSectionsByPublicToken(String publicToken);

    long countByUserId(Long userId);

    boolean existsByIdAndUserId(Long id, Long userId);
}
