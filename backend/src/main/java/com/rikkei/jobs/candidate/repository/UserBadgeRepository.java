package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.UserBadge;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserBadgeRepository extends JpaRepository<UserBadge, Long> {

    List<UserBadge> findByUserIdAndRevokedAtIsNull(Long userId);

    List<UserBadge> findByUserIdOrderByGrantedAtDescIdDesc(Long userId);
}
