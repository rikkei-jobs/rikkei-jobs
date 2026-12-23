package com.rikkei.jobs.recruitment.repository;

import com.rikkei.jobs.recruitment.model.MatchScore;
import com.rikkei.jobs.recruitment.model.MatchScoreId;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Spring Data JPA repository for cached {@code match_scores} entries (DN-06). */
public interface MatchScoreRepository extends JpaRepository<MatchScore, MatchScoreId> {

    /** JDBC form of the upsert, for batching. */
    String UPSERT_SQL_JDBC =
            "INSERT INTO match_scores (job_id, user_id, score, detail, stale, computed_at) "
                    + "VALUES (?, ?, ?, CAST(? AS jsonb), FALSE, ?) "
                    + "ON CONFLICT (job_id, user_id) DO UPDATE SET score = EXCLUDED.score, "
                    + "detail = EXCLUDED.detail, stale = FALSE, computed_at = EXCLUDED.computed_at";

    Optional<MatchScore> findByJobIdAndUserId(Long jobId, Long userId);

    @Query("SELECT m.userId FROM MatchScore m WHERE m.jobId = :jobId AND m.stale = FALSE")
    Set<Long> findFreshUserIds(@Param("jobId") Long jobId);

    Page<MatchScore> findByJobIdAndUserIdInAndScoreGreaterThanEqual(
            Long jobId, Collection<Long> userIds, int score, Pageable pageable);

    @Modifying(flushAutomatically = true)
    @Query(
            value =
                    """
                    INSERT INTO match_scores (job_id, user_id, score, detail, stale, computed_at)
                    VALUES (:jobId, :userId, :score, CAST(:detail AS jsonb), FALSE, :computedAt)
                    ON CONFLICT (job_id, user_id) DO UPDATE SET
                        score = EXCLUDED.score,
                        detail = EXCLUDED.detail,
                        stale = FALSE,
                        computed_at = EXCLUDED.computed_at
                    """,
            nativeQuery = true)
    void upsertMatchScore(
            @Param("jobId") Long jobId,
            @Param("userId") Long userId,
            @Param("score") int score,
            @Param("detail") String detail,
            @Param("computedAt") OffsetDateTime computedAt);

    @Modifying(flushAutomatically = true)
    @Query(
            value = "UPDATE match_scores SET stale = TRUE WHERE job_id = :jobId AND stale = FALSE",
            nativeQuery = true)
    int markStaleByJobId(@Param("jobId") Long jobId);

    @Modifying(flushAutomatically = true)
    @Query(
            value =
                    "UPDATE match_scores SET stale = TRUE WHERE user_id = :userId AND stale = FALSE",
            nativeQuery = true)
    int markStaleByUserId(@Param("userId") Long userId);
}
