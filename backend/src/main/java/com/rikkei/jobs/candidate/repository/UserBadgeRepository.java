
package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.UserBadge;
import com.rikkei.jobs.candidate.model.UserBadgeId;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface UserBadgeRepository
    extends JpaRepository<UserBadge, UserBadgeId> {

    List<UserBadge> findByUserIdAndRevokedAtIsNull(Long userId);

    List<UserBadge> findByUserIdOrderByGrantedAtDesc(Long userId);
}
