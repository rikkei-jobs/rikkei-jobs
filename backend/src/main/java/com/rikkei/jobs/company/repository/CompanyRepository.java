package com.rikkei.jobs.company.repository;

import com.rikkei.jobs.company.model.Company;
import com.rikkei.jobs.company.model.CompanyStatus;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CompanyRepository extends JpaRepository<Company, Long> {

    boolean existsByTaxCode(String taxCode);

    Optional<Company> findByTaxCode(String taxCode);

    Page<Company> findByStatus(CompanyStatus status, Pageable pageable);

    @Query(
            "SELECT c FROM Company c "
                    + "WHERE LOWER(c.name) LIKE :pattern ESCAPE '!' "
                    + "OR LOWER(c.taxCode) LIKE :pattern ESCAPE '!'")
    Page<Company> searchByNameOrTaxCode(@Param("pattern") String pattern, Pageable pageable);

    @Query(
            "SELECT c FROM Company c "
                    + "WHERE c.status = :status "
                    + "AND (LOWER(c.name) LIKE :pattern ESCAPE '!' "
                    + "OR LOWER(c.taxCode) LIKE :pattern ESCAPE '!')")
    Page<Company> searchByNameOrTaxCodeAndStatus(
            @Param("pattern") String pattern,
            @Param("status") CompanyStatus status,
            Pageable pageable);
}
