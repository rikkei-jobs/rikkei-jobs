package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.ProfileReview;
import com.rikkei.jobs.candidate.model.ProfileReviewAction;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface ProfileReviewRepository extends JpaRepository<ProfileReview, Long> {

    Page<ProfileReview> findByUserId(Long userId, Pageable pageable);

    Optional<ProfileReview> findFirstByUserIdAndActionOrderByCreatedAtDescIdDesc(
            Long userId, ProfileReviewAction action);

    /** HS-06 queue: how many times each candidate has been sent back (REJECT rows). */
    @Query(
            "SELECT r.userId AS userId, COUNT(r) AS cnt FROM ProfileReview r "
                    + "WHERE r.userId IN :userIds AND r.action = :action GROUP BY r.userId")
    java.util.List<RejectionCount> countByUserIdsAndAction(
            @Param("userIds") Collection<Long> userIds,
            @Param("action") ProfileReviewAction action);

    /** Projection for {@link #countByUserIdsAndAction}. */
    interface RejectionCount {
        Long getUserId();

        Long getCnt();
    }

    static Map<Long, Long> toMap(java.util.List<RejectionCount> rows) {
        java.util.Map<Long, Long> map = new java.util.HashMap<>();
        for (RejectionCount row : rows) {
            map.put(row.getUserId(), row.getCnt());
        }
        return map;
    }
}
