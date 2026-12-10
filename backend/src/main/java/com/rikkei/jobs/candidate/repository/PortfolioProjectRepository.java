package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.PortfolioProject;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface PortfolioProjectRepository extends JpaRepository<PortfolioProject, Long> {

    @EntityGraph(attributePaths = "media")
    List<PortfolioProject> findByUserIdOrderBySortOrderAscIdAsc(Long userId);

    @EntityGraph(attributePaths = "media")
    List<PortfolioProject> findByUserIdAndVisibleTrueOrderBySortOrderAscIdAsc(Long userId);

    @EntityGraph(attributePaths = "media")
    Optional<PortfolioProject> findWithMediaByIdAndUserId(Long id, Long userId);

    Optional<PortfolioProject> findByIdAndUserId(Long id, Long userId);

    @EntityGraph(attributePaths = "media")
    List<PortfolioProject> findByUserIdAndIdIn(Long userId, Collection<Long> ids);

    Optional<PortfolioProject> findByUserIdAndInternshipId(Long userId, Long internshipId);

    long countByUserId(Long userId);

    /** Next free sort position; {@code -1} when the candidate has no projects yet. */
    @Query("select coalesce(max(p.sortOrder), -1) from PortfolioProject p where p.userId = :userId")
    int findMaxSortOrderByUserId(@Param("userId") Long userId);

    /** True when {@code url} is attached to a visible project of {@code userId}. */
    @Query(
            "select count(m) > 0 from PortfolioProject p join p.media m"
                    + " where p.userId = :userId and p.visible = true and m.url = :url")
    boolean existsVisibleMediaUrl(@Param("userId") Long userId, @Param("url") String url);
}
