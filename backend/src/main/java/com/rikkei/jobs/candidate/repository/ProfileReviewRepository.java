package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.ProfileReview;
import com.rikkei.jobs.candidate.model.ProfileReviewAction;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ProfileReviewRepository extends JpaRepository<ProfileReview, Long> {

    Page<ProfileReview> findByUserId(Long userId, Pageable pageable);

    Optional<ProfileReview> findFirstByUserIdAndActionOrderByCreatedAtDescIdDesc(
            Long userId, ProfileReviewAction action);
}
