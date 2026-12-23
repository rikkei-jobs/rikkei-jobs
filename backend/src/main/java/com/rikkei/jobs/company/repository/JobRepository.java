package com.rikkei.jobs.company.repository;

import com.rikkei.jobs.company.dto.JobApplicationInfoDto;
import com.rikkei.jobs.company.model.Job;
import jakarta.persistence.LockModeType;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface JobRepository extends JpaRepository<Job, Long>, JpaSpecificationExecutor<Job> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT j FROM Job j WHERE j.id = :id")
    Optional<Job> findByIdForUpdate(@Param("id") Long id);

    List<Job> findByStatusAndDeadlineAfter(String status, OffsetDateTime now);

    /** Staff moderation queue (DN-07), oldest submission first. */
    @Query(
            "SELECT j FROM Job j WHERE j.status = :status "
                    + "AND (:companyId IS NULL OR j.companyId = :companyId) "
                    + "ORDER BY j.updatedAt ASC, j.id ASC")
    Page<Job> findForModeration(
            @Param("status") String status, @Param("companyId") Long companyId, Pageable pageable);

    /** Closes every approved JD whose deadline has passed and returns how many were closed. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(
            "UPDATE Job j SET j.status = 'CLOSED', j.updatedAt = :now "
                    + "WHERE j.status = 'APPROVED' AND j.deadline <= :now")
    int closeExpiredApproved(@Param("now") OffsetDateTime now);

    Page<Job> findByCompanyId(Long companyId, Pageable pageable);

    Page<Job> findByCompanyIdAndStatus(Long companyId, String status, Pageable pageable);

    @Query(
            "SELECT j FROM Job j WHERE j.companyId = :companyId "
                    + "AND j.status = 'APPROVED' AND j.deadline > :now")
    Page<Job> findActiveApprovedByCompanyId(
            @Param("companyId") Long companyId,
            @Param("now") OffsetDateTime now,
            Pageable pageable);

    @Query(
            "SELECT j FROM Job j WHERE j.companyId = :companyId "
                    + "AND j.status = 'APPROVED' AND j.deadline <= :now")
    Page<Job> findExpiredByCompanyId(
            @Param("companyId") Long companyId,
            @Param("now") OffsetDateTime now,
            Pageable pageable);

    @Query("SELECT j.id FROM Job j WHERE j.companyId = :companyId")
    Set<Long> findIdsByCompanyId(@Param("companyId") Long companyId);

    @Query(
            "SELECT j.companyId, COUNT(j) FROM Job j "
                    + "WHERE j.companyId IN :companyIds GROUP BY j.companyId")
    List<Object[]> countJobsByCompanyIds(@Param("companyIds") Set<Long> companyIds);

    long countByCompanyId(Long companyId);

    @Query("SELECT MAX(j.updatedAt) FROM Job j")
    Optional<OffsetDateTime> findLatestUpdatedAt();

    @Query(
            "SELECT new com.rikkei.jobs.company.dto.JobApplicationInfoDto("
                    + "j.id, j.title, j.companyId, j.companyName, j.status, j.deadline) "
                    + "FROM Job j WHERE j.id IN :jobIds")
    List<JobApplicationInfoDto> findApplicationInfoByIds(@Param("jobIds") Set<Long> jobIds);

    List<Job> findByTypeAndStatusOrderByCreatedAtDescIdDesc(String type, String status);

    @Query(
            "SELECT j FROM Job j "
                    + "WHERE j.id = :jobId "
                    + "AND j.status = 'APPROVED' "
                    + "AND j.deadline > :now "
                    + "AND (j.companyId IS NULL OR NOT EXISTS ("
                    + "SELECT 1 FROM Company c WHERE c.id = j.companyId "
                    + "AND c.status = com.rikkei.jobs.company.model.CompanyStatus.LOCKED))")
    Optional<Job> findOpenPublicJobById(
            @Param("jobId") Long jobId, @Param("now") OffsetDateTime now);

    @Query(
            "SELECT COUNT(j) FROM Job j "
                    + "WHERE j.status = 'APPROVED' "
                    + "AND j.deadline > :now "
                    + "AND (j.companyId IS NULL OR NOT EXISTS ("
                    + "SELECT 1 FROM Company c WHERE c.id = j.companyId "
                    + "AND c.status = com.rikkei.jobs.company.model.CompanyStatus.LOCKED))")
    long countOpenPublicJobs(@Param("now") OffsetDateTime now);

    @Query(
            "SELECT COUNT(j) FROM Job j "
                    + "WHERE j.status = 'APPROVED' "
                    + "AND j.deadline > :now "
                    + "AND j.deadline <= :soonCutoff "
                    + "AND (j.companyId IS NULL OR NOT EXISTS ("
                    + "SELECT 1 FROM Company c WHERE c.id = j.companyId "
                    + "AND c.status = com.rikkei.jobs.company.model.CompanyStatus.LOCKED))")
    long countClosingSoonPublicJobs(
            @Param("now") OffsetDateTime now, @Param("soonCutoff") OffsetDateTime soonCutoff);

    @Query(
            "SELECT COALESCE(NULLIF(TRIM(j.city), ''), TRIM(j.location)), COUNT(j) FROM Job j "
                    + "WHERE j.status = 'APPROVED' "
                    + "AND j.deadline > :now "
                    + "AND COALESCE(NULLIF(TRIM(j.city), ''), TRIM(j.location)) IS NOT NULL AND COALESCE(NULLIF(TRIM(j.city), ''), TRIM(j.location)) <> '' "
                    + "AND (j.companyId IS NULL OR NOT EXISTS ("
                    + "SELECT 1 FROM Company c WHERE c.id = j.companyId "
                    + "AND c.status = com.rikkei.jobs.company.model.CompanyStatus.LOCKED)) "
                    + "GROUP BY COALESCE(NULLIF(TRIM(j.city), ''), TRIM(j.location)) "
                    + "ORDER BY COUNT(j) DESC, COALESCE(NULLIF(TRIM(j.city), ''), TRIM(j.location)) ASC")
    List<Object[]> findPublicLocationFacets(@Param("now") OffsetDateTime now);

    @Query(
            "SELECT TRIM(j.position), COUNT(j) FROM Job j "
                    + "WHERE j.status = 'APPROVED' "
                    + "AND j.deadline > :now "
                    + "AND TRIM(j.position) IS NOT NULL AND TRIM(j.position) <> '' "
                    + "AND (j.companyId IS NULL OR NOT EXISTS ("
                    + "SELECT 1 FROM Company c WHERE c.id = j.companyId "
                    + "AND c.status = com.rikkei.jobs.company.model.CompanyStatus.LOCKED)) "
                    + "GROUP BY TRIM(j.position) "
                    + "ORDER BY COUNT(j) DESC, TRIM(j.position) ASC")
    List<Object[]> findPublicPositionFacets(@Param("now") OffsetDateTime now);

    @Query(
            "SELECT j.level, COUNT(j) FROM Job j "
                    + "WHERE j.status = 'APPROVED' "
                    + "AND j.deadline > :now "
                    + "AND j.level IS NOT NULL AND j.level <> '' "
                    + "AND (j.companyId IS NULL OR NOT EXISTS ("
                    + "SELECT 1 FROM Company c WHERE c.id = j.companyId "
                    + "AND c.status = com.rikkei.jobs.company.model.CompanyStatus.LOCKED)) "
                    + "GROUP BY j.level "
                    + "ORDER BY COUNT(j) DESC, j.level ASC")
    List<Object[]> findPublicLevelFacets(@Param("now") OffsetDateTime now);

    @Query(
            "SELECT j.type, COUNT(j) FROM Job j "
                    + "WHERE j.status = 'APPROVED' "
                    + "AND j.deadline > :now "
                    + "AND j.type IS NOT NULL AND j.type <> '' "
                    + "AND (j.companyId IS NULL OR NOT EXISTS ("
                    + "SELECT 1 FROM Company c WHERE c.id = j.companyId "
                    + "AND c.status = com.rikkei.jobs.company.model.CompanyStatus.LOCKED)) "
                    + "GROUP BY j.type "
                    + "ORDER BY COUNT(j) DESC, j.type ASC")
    List<Object[]> findPublicTypeFacets(@Param("now") OffsetDateTime now);

    @Query(
            "SELECT js.skillCode, COUNT(DISTINCT j.id) FROM JobSkill js, Job j "
                    + "WHERE js.jobId = j.id "
                    + "AND j.status = 'APPROVED' "
                    + "AND j.deadline > :now "
                    + "AND (j.companyId IS NULL OR NOT EXISTS ("
                    + "SELECT 1 FROM Company c WHERE c.id = j.companyId "
                    + "AND c.status = com.rikkei.jobs.company.model.CompanyStatus.LOCKED)) "
                    + "GROUP BY js.skillCode "
                    + "ORDER BY COUNT(DISTINCT j.id) DESC, js.skillCode ASC")
    List<Object[]> findPublicSkillFacets(@Param("now") OffsetDateTime now);

    @Query(
            "SELECT j FROM Job j "
                    + "WHERE j.id <> :jobId "
                    + "AND j.status = 'APPROVED' "
                    + "AND j.deadline > :now "
                    + "AND (j.companyId IS NULL OR NOT EXISTS ("
                    + "SELECT 1 FROM Company c WHERE c.id = j.companyId "
                    + "AND c.status = com.rikkei.jobs.company.model.CompanyStatus.LOCKED)) "
                    + "AND ((:hasLocation = true AND j.location IS NOT NULL AND LOWER(TRIM(j.location)) = LOWER(:location)) "
                    + "OR (:hasSkills = true AND EXISTS (SELECT 1 FROM JobSkill js WHERE js.jobId = j.id AND js.skillCode IN :skillCodes))) "
                    + "ORDER BY j.createdAt DESC, j.id DESC")
    List<Job> findRelatedPublicJobs(
            @Param("jobId") Long jobId,
            @Param("now") OffsetDateTime now,
            @Param("hasLocation") boolean hasLocation,
            @Param("location") String location,
            @Param("hasSkills") boolean hasSkills,
            @Param("skillCodes") Collection<String> skillCodes,
            Pageable pageable);

    @Query(
            "SELECT new com.rikkei.jobs.company.dto.ReportJobMetadataDto("
                    + "j.id, j.title, j.companyId, j.companyName, j.status) "
                    + "FROM Job j "
                    + "WHERE (:companyId IS NULL OR j.companyId = :companyId) "
                    + "AND (:jobId IS NULL OR j.id = :jobId) "
                    + "ORDER BY j.companyId ASC, j.createdAt DESC, j.id DESC")
    List<com.rikkei.jobs.company.dto.ReportJobMetadataDto> findReportJobs(
            @Param("companyId") Long companyId, @Param("jobId") Long jobId);
}
