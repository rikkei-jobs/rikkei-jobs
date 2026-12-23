package com.rikkei.jobs.company.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.JobSkillRequirementDto;
import com.rikkei.jobs.company.dto.PublicCompanySummaryDto;
import com.rikkei.jobs.company.dto.PublicJobDetailDto;
import com.rikkei.jobs.company.dto.PublicJobFacetsDto;
import com.rikkei.jobs.company.dto.PublicJobFilter;
import com.rikkei.jobs.company.dto.PublicJobSummaryDto;
import com.rikkei.jobs.company.model.Company;
import com.rikkei.jobs.company.model.CompanyStatus;
import com.rikkei.jobs.company.model.Job;
import com.rikkei.jobs.company.model.JobSkill;
import com.rikkei.jobs.company.repository.CompanyRepository;
import com.rikkei.jobs.company.repository.JobRepository;
import com.rikkei.jobs.company.repository.JobSkillRepository;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.core.PropertyPath;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Read-only service powering unauthenticated public job search, facets, and job detail views.
 * Enforces Clock-driven open visibility, LOCKED company exclusion, company-name mismatch hiding,
 * batch O(1) enrichment (zero N+1), and Rule 14 module boundaries.
 */
@Service
@Transactional(readOnly = true)
public class PublicJobService {

    private static final String APPROVED = "APPROVED";
    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy JD đang tuyển dụng";
    private static final int MIN_PAGE = 1;
    private static final int MIN_SIZE = 1;
    private static final int MAX_SIZE = 50;
    private static final int RELATED_LIMIT = 4;
    private static final int CLOSING_SOON_DAYS = 7;

    private static final Sort SORT_NEWEST =
            Sort.by(
                    Sort.Direction.DESC,
                    PropertyPath.of((Job job) -> job.getCreatedAt()),
                    PropertyPath.of((Job job) -> job.getId()));
    private static final Sort SORT_DEADLINE_ASC =
            Sort.by(
                    Sort.Direction.ASC,
                    PropertyPath.of((Job job) -> job.getDeadline()),
                    PropertyPath.of((Job job) -> job.getId()));

    private final JobRepository jobRepository;
    private final JobSkillRepository jobSkillRepository;
    private final CompanyRepository companyRepository;
    private final SkillCatalogService skillCatalogService;
    private final Clock clock;

    public PublicJobService(
            JobRepository jobRepository,
            JobSkillRepository jobSkillRepository,
            CompanyRepository companyRepository,
            SkillCatalogService skillCatalogService,
            Clock clock) {
        this.jobRepository = jobRepository;
        this.jobSkillRepository = jobSkillRepository;
        this.companyRepository = companyRepository;
        this.skillCatalogService = skillCatalogService;
        this.clock = clock;
    }

    public PageResponse<PublicJobSummaryDto> searchJobs(
            String q, String location, List<String> skillCodes, String sort, int page, int size) {
        return searchJobs(
                new PublicJobFilter(q, location, skillCodes, null, null, null, null),
                sort,
                page,
                size);
    }

    public PageResponse<PublicJobSummaryDto> searchJobs(
            PublicJobFilter filter, String sort, int page, int size) {
        if (page < MIN_PAGE
                || size < MIN_SIZE
                || size > MAX_SIZE
                || (long) (page - 1) * size > Integer.MAX_VALUE) {
            throw new ValidationException("Tham số tìm kiếm hoặc phân trang không hợp lệ");
        }
        String normalizedSort = PublicJobSearchNormalizer.normalizeSort(sort);

        OffsetDateTime now = OffsetDateTime.now(clock);
        Sort sortSpec =
                PublicJobSearchNormalizer.SORT_DEADLINE_ASC.equals(normalizedSort)
                        ? SORT_DEADLINE_ASC
                        : SORT_NEWEST;

        Specification<Job> spec = toSpec(filter, now);

        Page<Job> jobPage = jobRepository.findAll(spec, PageRequest.of(page - 1, size, sortSpec));
        List<PublicJobSummaryDto> items = toPublicSummaries(jobPage.getContent());
        return new PageResponse<>(
                items, page, size, jobPage.getTotalElements(), jobPage.getTotalPages());
    }

    /** Ids of every open job matching the filter, newest first; input of the match sort. */
    public List<Long> findOpenJobIds(PublicJobFilter filter) {
        return jobRepository
                .findAll(toSpec(filter, OffsetDateTime.now(clock)), SORT_NEWEST)
                .stream()
                .map(job -> job.getId())
                .toList();
    }

    /** Summaries in the order of the given ids. */
    public List<PublicJobSummaryDto> findSummaries(List<Long> jobIds) {
        Map<Long, Job> byId =
                jobRepository.findAllById(jobIds).stream()
                        .collect(Collectors.toMap(job -> job.getId(), Function.identity()));
        return toPublicSummaries(
                jobIds.stream().map(id -> byId.get(id)).filter(Objects::nonNull).toList());
    }

    private Specification<Job> toSpec(PublicJobFilter filter, OffsetDateTime now) {
        List<String> codes = new ArrayList<>();
        if (filter.skillCodes() != null) {
            codes.addAll(filter.skillCodes());
        }
        codes.addAll(toSkillCodes(filter.skillIds()));
        return buildSearchSpec(
                now,
                PublicJobSearchNormalizer.normalizeSearchPattern(filter.q()),
                PublicJobSearchNormalizer.normalizeLocation(filter.location()),
                PublicJobSearchNormalizer.normalizeAndValidateSkillCodes(
                        codes, skillCatalogService),
                PublicJobSearchNormalizer.normalizePosition(filter.position()),
                PublicJobSearchNormalizer.normalizeLevel(filter.level()),
                PublicJobSearchNormalizer.normalizeType(filter.type()));
    }

    private List<String> toSkillCodes(List<Integer> skillIds) {
        if (skillIds == null || skillIds.isEmpty()) {
            return List.of();
        }
        List<Integer> ids = skillIds.stream().filter(Objects::nonNull).distinct().toList();
        if (ids.size() > PublicJobSearchNormalizer.MAX_SKILL_CODES) {
            throw new ValidationException("Chỉ lọc tối đa 10 kỹ năng");
        }
        Map<Integer, SkillDto> found = skillCatalogService.findByIds(ids);
        if (found.size() != ids.size()) {
            throw new ValidationException("Kỹ năng không tồn tại");
        }
        return ids.stream().map(id -> found.get(id).code()).toList();
    }

    public PublicJobFacetsDto getFacets() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        OffsetDateTime soonCutoff = now.plusDays(CLOSING_SOON_DAYS);

        long totalOpenJobs = jobRepository.countOpenPublicJobs(now);
        long closingSoonCount = jobRepository.countClosingSoonPublicJobs(now, soonCutoff);

        List<PublicJobFacetsDto.LocationFacetDto> locations =
                jobRepository.findPublicLocationFacets(now).stream()
                        .map(
                                row ->
                                        new PublicJobFacetsDto.LocationFacetDto(
                                                (String) row[0], ((Number) row[1]).longValue()))
                        .toList();

        List<Object[]> rawSkillRows = jobRepository.findPublicSkillFacets(now);
        List<String> skillCodes =
                rawSkillRows.stream().map(row -> (String) row[0]).distinct().toList();
        Map<String, SkillDto> catalogue =
                skillCodes.isEmpty() ? Map.of() : skillCatalogService.findByCodes(skillCodes);

        List<PublicJobFacetsDto.SkillFacetDto> skills =
                rawSkillRows.stream()
                        .map(
                                row -> {
                                    String code = (String) row[0];
                                    long count = ((Number) row[1]).longValue();
                                    SkillDto meta = catalogue.get(code);
                                    String name = meta != null ? meta.name() : code;
                                    String group = meta != null ? meta.group() : null;
                                    return new PublicJobFacetsDto.SkillFacetDto(
                                            code, name, group, count);
                                })
                        .toList();

        return new PublicJobFacetsDto(
                totalOpenJobs,
                closingSoonCount,
                locations,
                skills,
                toValueFacets(jobRepository.findPublicPositionFacets(now)),
                toValueFacets(jobRepository.findPublicLevelFacets(now)),
                toValueFacets(jobRepository.findPublicTypeFacets(now)));
    }

    private static List<PublicJobFacetsDto.ValueFacetDto> toValueFacets(List<Object[]> rows) {
        return rows.stream()
                .map(
                        row ->
                                new PublicJobFacetsDto.ValueFacetDto(
                                        (String) row[0], ((Number) row[1]).longValue()))
                .toList();
    }

    public PublicJobDetailDto getJobDetail(Long jobId) {
        if (jobId == null || jobId <= 0) {
            throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        Job job =
                jobRepository
                        .findOpenPublicJobById(jobId, now)
                        .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND_MESSAGE));

        List<JobSkill> primarySkills = jobSkillRepository.findByJobId(job.getId());
        List<String> primarySkillCodes =
                primarySkills.stream().map(skill -> skill.getSkillCode()).distinct().toList();
        String trimmedLocation =
                job.getLocation() != null && !job.getLocation().trim().isEmpty()
                        ? job.getLocation().trim()
                        : null;

        List<Job> relatedEntities =
                (trimmedLocation == null && primarySkillCodes.isEmpty())
                        ? List.of()
                        : jobRepository.findRelatedPublicJobs(
                                job.getId(),
                                now,
                                trimmedLocation != null,
                                trimmedLocation,
                                !primarySkillCodes.isEmpty(),
                                primarySkillCodes.isEmpty()
                                        ? List.of("__NONE__")
                                        : primarySkillCodes,
                                PageRequest.of(0, RELATED_LIMIT));

        Set<Long> companyIds = new LinkedHashSet<>();
        if (job.getCompanyId() != null) {
            companyIds.add(job.getCompanyId());
        }
        for (Job related : relatedEntities) {
            if (related.getCompanyId() != null) {
                companyIds.add(related.getCompanyId());
            }
        }
        Map<Long, Company> companiesById =
                companyIds.isEmpty()
                        ? Map.of()
                        : companyRepository.findAllById(companyIds).stream()
                                .collect(
                                        Collectors.toMap(
                                                company -> company.getId(), Function.identity()));

        List<Long> relatedIds = relatedEntities.stream().map(rel -> rel.getId()).toList();
        Map<Long, List<JobSkill>> relatedSkillsByJobId =
                relatedIds.isEmpty()
                        ? Map.of()
                        : jobSkillRepository.findByJobIdIn(relatedIds).stream()
                                .collect(Collectors.groupingBy(skill -> skill.getJobId()));

        Set<String> allSkillCodes = new LinkedHashSet<>(primarySkillCodes);
        relatedSkillsByJobId.values().stream()
                .flatMap(list -> list.stream())
                .map(skill -> skill.getSkillCode())
                .forEach(allSkillCodes::add);
        Map<String, SkillDto> catalogue =
                allSkillCodes.isEmpty() ? Map.of() : skillCatalogService.findByCodes(allSkillCodes);

        Company primaryCompany = resolveMatchingActiveCompany(job, companiesById);
        String primaryLogoUrl = primaryCompany != null ? primaryCompany.getLogoUrl() : null;
        PublicCompanySummaryDto companyDto = toPublicCompanySummary(primaryCompany);

        List<PublicJobSummaryDto> relatedDtos =
                relatedEntities.stream()
                        .map(
                                related ->
                                        toPublicSummary(
                                                related,
                                                companiesById,
                                                relatedSkillsByJobId.getOrDefault(
                                                        related.getId(), List.of()),
                                                catalogue))
                        .toList();

        return new PublicJobDetailDto(
                job.getId(),
                job.getTitle(),
                job.getCompanyId(),
                job.getCompanyName(),
                primaryLogoUrl,
                job.getLocation(),
                job.getSalaryRange(),
                job.getDeadline(),
                job.getCreatedAt(),
                job.getDescription(),
                toRequirements(primarySkills, catalogue),
                companyDto,
                relatedDtos,
                null);
    }

    private List<PublicJobSummaryDto> toPublicSummaries(List<Job> jobs) {
        if (jobs.isEmpty()) {
            return List.of();
        }
        List<Long> jobIds = jobs.stream().map(job -> job.getId()).toList();
        Set<Long> companyIds =
                jobs.stream()
                        .map(job -> job.getCompanyId())
                        .filter(Objects::nonNull)
                        .collect(Collectors.toSet());

        Map<Long, Company> companiesById =
                companyIds.isEmpty()
                        ? Map.of()
                        : companyRepository.findAllById(companyIds).stream()
                                .collect(
                                        Collectors.toMap(
                                                company -> company.getId(), Function.identity()));

        Map<Long, List<JobSkill>> skillsByJobId =
                jobSkillRepository.findByJobIdIn(jobIds).stream()
                        .collect(Collectors.groupingBy(skill -> skill.getJobId()));

        Set<String> skillCodes =
                skillsByJobId.values().stream()
                        .flatMap(list -> list.stream())
                        .map(skill -> skill.getSkillCode())
                        .collect(Collectors.toSet());
        Map<String, SkillDto> catalogue =
                skillCodes.isEmpty() ? Map.of() : skillCatalogService.findByCodes(skillCodes);

        return jobs.stream()
                .map(
                        job ->
                                toPublicSummary(
                                        job,
                                        companiesById,
                                        skillsByJobId.getOrDefault(job.getId(), List.of()),
                                        catalogue))
                .toList();
    }

    private static PublicJobSummaryDto toPublicSummary(
            Job job,
            Map<Long, Company> companiesById,
            List<JobSkill> jobSkills,
            Map<String, SkillDto> catalogue) {
        Company matchingCompany = resolveMatchingActiveCompany(job, companiesById);
        String logoUrl = matchingCompany != null ? matchingCompany.getLogoUrl() : null;
        return new PublicJobSummaryDto(
                job.getId(),
                job.getTitle(),
                job.getCompanyId(),
                job.getCompanyName(),
                logoUrl,
                job.getLocation(),
                job.getSalaryRange(),
                job.getDeadline(),
                job.getCreatedAt(),
                toRequirements(jobSkills, catalogue),
                job.getPosition(),
                job.getLevel(),
                job.getType(),
                job.getCity(),
                null);
    }

    private static Company resolveMatchingActiveCompany(Job job, Map<Long, Company> companiesById) {
        if (job.getCompanyId() == null) {
            return null;
        }
        Company company = companiesById.get(job.getCompanyId());
        if (company == null || company.getStatus() == CompanyStatus.LOCKED) {
            return null;
        }
        return PublicJobSearchNormalizer.isMatchingCompanyName(
                        company.getName(), job.getCompanyName())
                ? company
                : null;
    }

    private static PublicCompanySummaryDto toPublicCompanySummary(Company company) {
        if (company == null) {
            return null;
        }
        return new PublicCompanySummaryDto(
                company.getId(),
                company.getName(),
                company.getLogoUrl(),
                company.getIndustry(),
                company.getSize(),
                company.getCity(),
                company.getAddress(),
                company.getWebsite(),
                company.getDescription());
    }

    private static List<JobSkillRequirementDto> toRequirements(
            List<JobSkill> jobSkills, Map<String, SkillDto> catalogue) {
        return jobSkills.stream()
                .map(
                        jobSkill -> {
                            SkillDto skill = catalogue.get(jobSkill.getSkillCode());
                            String skillName =
                                    skill != null ? skill.name() : jobSkill.getSkillCode();
                            return new JobSkillRequirementDto(
                                    jobSkill.getSkillCode(),
                                    skillName,
                                    jobSkill.getRequiredLevel(),
                                    Boolean.TRUE.equals(jobSkill.getMandatory()));
                        })
                .toList();
    }

    private static Specification<Job> buildSearchSpec(
            OffsetDateTime now,
            String normalizedPattern,
            String normalizedLocation,
            List<String> normalizedSkillCodes,
            String position,
            String level,
            String type) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(isOpenAndNotLockedCompany(root, query, cb, now));

            if (normalizedPattern != null) {
                Expression<String> normalizedTitle =
                        cb.function(
                                "translate",
                                String.class,
                                cb.lower(root.get("title")),
                                cb.literal(PublicJobSearchNormalizer.PG_TRANSLATE_FROM),
                                cb.literal(PublicJobSearchNormalizer.PG_TRANSLATE_TO));
                Expression<String> normalizedCompanyName =
                        cb.function(
                                "translate",
                                String.class,
                                cb.lower(root.get("companyName")),
                                cb.literal(PublicJobSearchNormalizer.PG_TRANSLATE_FROM),
                                cb.literal(PublicJobSearchNormalizer.PG_TRANSLATE_TO));
                predicates.add(
                        cb.or(
                                cb.like(normalizedTitle, normalizedPattern, '!'),
                                cb.like(normalizedCompanyName, normalizedPattern, '!')));
            }

            if (normalizedLocation != null) {
                // A city filter matches the DN-02 city and falls back to the free-text location.
                String wanted = normalizedLocation.toLowerCase(Locale.ROOT);
                predicates.add(
                        cb.or(
                                cb.equal(cb.lower(cb.trim(root.<String>get("city"))), wanted),
                                cb.equal(cb.lower(cb.trim(root.<String>get("location"))), wanted)));
            }

            if (position != null) {
                predicates.add(
                        cb.equal(
                                cb.lower(cb.trim(root.<String>get("position"))),
                                position.toLowerCase(Locale.ROOT)));
            }
            if (level != null) {
                predicates.add(cb.equal(root.get("level"), level));
            }
            if (type != null) {
                predicates.add(cb.equal(root.get("type"), type));
            }

            for (String skillCode : normalizedSkillCodes) {
                Subquery<Long> skillSubquery = query.subquery(Long.class);
                Root<JobSkill> skillRoot = skillSubquery.from(JobSkill.class);
                skillSubquery
                        .select(cb.literal(1L))
                        .where(
                                cb.equal(skillRoot.get("jobId"), root.get("id")),
                                cb.equal(skillRoot.get("skillCode"), skillCode));
                predicates.add(cb.exists(skillSubquery));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static Predicate isOpenAndNotLockedCompany(
            Root<Job> root, CriteriaQuery<?> query, CriteriaBuilder cb, OffsetDateTime now) {
        Predicate approved = cb.equal(root.get("status"), APPROVED);
        Predicate notExpired = cb.greaterThan(root.get("deadline"), now);

        Subquery<Long> lockedCompanySubquery = query.subquery(Long.class);
        Root<Company> companyRoot = lockedCompanySubquery.from(Company.class);
        lockedCompanySubquery
                .select(cb.literal(1L))
                .where(
                        cb.equal(companyRoot.get("id"), root.get("companyId")),
                        cb.equal(companyRoot.get("status"), CompanyStatus.LOCKED));

        Predicate notLockedCompany =
                cb.or(cb.isNull(root.get("companyId")), cb.not(cb.exists(lockedCompanySubquery)));

        return cb.and(approved, notExpired, notLockedCompany);
    }
}
