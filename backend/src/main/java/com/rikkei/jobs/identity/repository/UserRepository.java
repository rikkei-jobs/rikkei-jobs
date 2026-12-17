package com.rikkei.jobs.identity.repository;

import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.model.UserStatus;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM User u WHERE u.id = :id")
    Optional<User> findByIdForUpdate(@Param("id") Long id);

    Optional<User> findByEmail(String email);

    Optional<User> findByLmsUserId(String lmsUserId);

    boolean existsByEmail(String email);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByLmsUserId(String lmsUserId);

    @Query("SELECT u FROM User u JOIN FETCH u.role WHERE LOWER(u.email) = LOWER(:email)")
    Optional<User> findByEmailIgnoreCaseWithRole(@Param("email") String email);

    @Query("SELECT u FROM User u JOIN FETCH u.role WHERE u.id = :id")
    Optional<User> findByIdWithRole(@Param("id") Long id);

    @Query(
            "SELECT u FROM User u JOIN u.role r "
                    + "WHERE u.companyId = :companyId "
                    + "AND r.name = :roleName "
                    + "AND u.status = :status "
                    + "ORDER BY u.id ASC")
    List<User> findByCompanyIdAndRoleNameAndStatus(
            @Param("companyId") Long companyId,
            @Param("roleName") String roleName,
            @Param("status") UserStatus status);

    @Query(
            "SELECT u FROM User u JOIN u.role r "
                    + "WHERE r.name = 'CANDIDATE' "
                    + "AND u.status = com.rikkei.jobs.identity.model.UserStatus.ACTIVE "
                    + "AND u.lmsUserId IS NOT NULL "
                    + "AND TRIM(u.lmsUserId) <> '' "
                    + "ORDER BY u.id ASC")
    Page<User> findActiveSyncCandidates(Pageable pageable);

    @Query("SELECT u FROM User u JOIN u.role r WHERE r.name = 'CANDIDATE' ORDER BY u.id ASC")
    Page<User> findAllCandidatesForSync(Pageable pageable);

    @Query(
            "SELECT u FROM User u JOIN u.role r "
                    + "WHERE r.name = 'CANDIDATE' "
                    + "AND (LOWER(u.fullName) LIKE :pattern ESCAPE '!' "
                    + "OR LOWER(u.email) LIKE :pattern ESCAPE '!' "
                    + "OR LOWER(COALESCE(u.lmsUserId, '')) LIKE :pattern ESCAPE '!') "
                    + "ORDER BY u.id ASC")
    Page<User> searchCandidatesForSync(@Param("pattern") String pattern, Pageable pageable);

    @Query(
            "SELECT u.companyId, COUNT(u) FROM User u JOIN u.role r "
                    + "WHERE u.companyId IN :companyIds AND r.name = 'HR' "
                    + "GROUP BY u.companyId")
    List<Object[]> countHrAccountsByCompanyIds(@Param("companyIds") Set<Long> companyIds);

    @Query(
            "SELECT u FROM User u JOIN FETCH u.role r "
                    + "WHERE u.companyId = :companyId AND r.name = 'HR' "
                    + "ORDER BY u.createdAt DESC, u.id DESC")
    List<User> findHrAccountsByCompanyIdOrderByCreatedAtDescIdDesc(
            @Param("companyId") Long companyId);

    @Query(
            "SELECT u.id FROM User u JOIN u.role r "
                    + "WHERE u.id IN :userIds "
                    + "AND u.status = com.rikkei.jobs.identity.model.UserStatus.ACTIVE "
                    + "AND r.name = 'CANDIDATE'")
    Set<Long> findActiveCandidateIds(@Param("userIds") Collection<Long> userIds);
}
