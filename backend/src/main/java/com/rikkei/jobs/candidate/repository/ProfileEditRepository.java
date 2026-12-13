package com.rikkei.jobs.candidate.repository;

import com.rikkei.jobs.candidate.model.ProfileEdit;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProfileEditRepository extends JpaRepository<ProfileEdit, Long> {

    List<ProfileEdit> findByUserIdOrderByCreatedAtDescIdDesc(Long userId);
}
