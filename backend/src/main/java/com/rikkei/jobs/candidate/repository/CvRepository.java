package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.Cv;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CvRepository extends JpaRepository<Cv, Long> {

    @EntityGraph(attributePaths = "sections")
    List<Cv> findByUserIdOrderByIdAsc(Long userId);

    @EntityGraph(attributePaths = "sections")
    Optional<Cv> findWithSectionsById(Long id);

    @Query("SELECT c.userId FROM Cv c WHERE c.publicToken = :publicToken")
    Optional<Long> findUserIdByPublicToken(@Param("publicToken") String publicToken);

    long countByUserId(Long userId);
}
