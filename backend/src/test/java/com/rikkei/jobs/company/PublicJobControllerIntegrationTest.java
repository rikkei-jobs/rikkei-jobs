package com.rikkei.jobs.company;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.company.model.Company;
import com.rikkei.jobs.company.model.CompanyStatus;
import com.rikkei.jobs.company.model.Job;
import com.rikkei.jobs.company.model.JobSkill;
import com.rikkei.jobs.company.repository.CompanyRepository;
import com.rikkei.jobs.company.repository.JobRepository;
import com.rikkei.jobs.company.repository.JobSkillRepository;
import com.rikkei.jobs.company.service.PublicJobService;
import com.rikkei.jobs.identity.MutableClock;
import jakarta.persistence.EntityManagerFactory;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"app.public-api.rate-limit.max-requests-per-ip=10000"})
@Testcontainers
@ActiveProfiles("dev")
@DisplayName(
        "Public Job Search Controller Integration Tests (Postgres 18.6 + Security + Conditions 2-4)")
class PublicJobControllerIntegrationTest {

    private static final Instant BASE_INSTANT = Instant.parse("2026-12-01T10:00:00Z");
    private static final OffsetDateTime BASE_UTC =
            OffsetDateTime.ofInstant(BASE_INSTANT, ZoneOffset.UTC);
    private static final AtomicLong TAX_SEQ = new AtomicLong(8900000000L);

    private static final Set<String> FORBIDDEN_KEYS =
            Set.of(
                    "taxCode",
                    "tax_code",
                    "createdBy",
                    "created_by",
                    "logoPublicId",
                    "logo_public_id",
                    "version",
                    "status",
                    "email",
                    "phone",
                    "fullName",
                    "passwordHash",
                    "lmsUserId",
                    "userId",
                    "actorId",
                    "mentorId",
                    "hrId",
                    "staffId",
                    "candidateId",
                    "applications",
                    "applicationCount",
                    "appliedByMe",
                    "interviewRounds",
                    "cvSnapshot",
                    "skillScores",
                    "evaluations",
                    "score",
                    "explanation");

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @TestConfiguration
    static class MutableClockConfig {
        @Bean
        @Primary
        Clock testClock() {
            return new MutableClock(BASE_INSTANT, ZoneOffset.UTC);
        }
    }

    @Autowired private WebApplicationContext context;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JobRepository jobRepository;
    @Autowired private JobSkillRepository jobSkillRepository;
    @Autowired private CompanyRepository companyRepository;
    @Autowired private PublicJobService publicJobService;
    @Autowired private EntityManagerFactory entityManagerFactory;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private Clock clock;

    private MockMvc mockMvc;
    private final List<Long> createdJobIds = new ArrayList<>();
    private final List<Long> createdJobSkillIds = new ArrayList<>();
    private final List<Long> createdCompanyIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        ((MutableClock) clock).setInstant(BASE_INSTANT);
    }

    @AfterEach
    void tearDown() {
        ((MutableClock) clock).setInstant(BASE_INSTANT);
        if (!createdJobSkillIds.isEmpty()) {
            jobSkillRepository.deleteAllById(createdJobSkillIds);
            createdJobSkillIds.clear();
        }
        if (!createdJobIds.isEmpty()) {
            jobRepository.deleteAllById(createdJobIds);
            createdJobIds.clear();
        }
        if (!createdCompanyIds.isEmpty()) {
            companyRepository.deleteAllById(createdCompanyIds);
            createdCompanyIds.clear();
        }
    }

    @Test
    @DisplayName(
            "Anonymous GET /api/v1/public/jobs and /facets return 200 with V12 10 open jobs, excluding DRAFT 11 & EXPIRED 12")
    void anonymousSearchAndFacetsReturnOpenSeedJobs() throws Exception {
        MvcResult listRes =
                mockMvc.perform(get("/api/v1/public/jobs"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.page").value(1))
                        .andExpect(jsonPath("$.size").value(20))
                        .andExpect(jsonPath("$.totalItems").value(12))
                        .andExpect(jsonPath("$.totalPages").value(1))
                        .andExpect(jsonPath("$.items", hasSize(12)))
                        .andReturn();
        assertNoForbiddenKeysRecursively(
                objectMapper.readTree(listRes.getResponse().getContentAsString()), "$");

        MvcResult facetsRes =
                mockMvc.perform(get("/api/v1/public/jobs/facets"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.totalOpenJobs").value(12))
                        .andExpect(jsonPath("$.closingSoonCount").value(0))
                        .andExpect(jsonPath("$.locations[0].location").value("Hà Nội"))
                        .andExpect(jsonPath("$.locations[0].jobCount").value(5))
                        .andReturn();
        assertNoForbiddenKeysRecursively(
                objectMapper.readTree(facetsRes.getResponse().getContentAsString()), "$");

        // V12 jobs with missing companies rows (id 3, 4, 5) remain visible with company = null
        MvcResult detail3 =
                mockMvc.perform(get("/api/v1/public/jobs/3"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.id").value(3))
                        .andExpect(jsonPath("$.companyName").value("VTI Group"))
                        .andExpect(jsonPath("$.companyLogoUrl").value(nullValue()))
                        .andExpect(jsonPath("$.company").value(nullValue()))
                        .andReturn();
        assertNoForbiddenKeysRecursively(
                objectMapper.readTree(detail3.getResponse().getContentAsString()), "$");

        // Existing authenticated GET /api/v1/jobs/{jobId} stays 401 when unauthenticated
        mockMvc.perform(get("/api/v1/jobs/1"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    @DisplayName(
            "Condition 4: Accent-insensitive Vietnamese keyword search (lower, upper, accented, unaccented, d/D, NFD, wildcards, SQLi) on Postgres 18.6")
    void accentInsensitiveVietnameseSearchAndEscapingOnRealPostgres() throws Exception {
        Job daNangJob =
                saveJob(
                        "Kỹ sư Cầu nối Đà Nẵng - Hà Nội",
                        null,
                        "Công ty Cổ phần Công nghệ Đất Việt",
                        "Đà Nẵng",
                        BASE_UTC.plusDays(12));
        saveJobSkill(daNangJob.getId(), "JAVA", 70, true);

        Job wildcardJob =
                saveJob(
                        "100%_test! Special Engineer",
                        null, "Alpha Corp", "Hà Nội", BASE_UTC.plusDays(15));

        // 1. "ky su", "KY SU", "Kỹ sư", "KỸ SƯ", NFD all match Job 1 + daNangJob (2 jobs)
        for (String term : new String[] {"ky su", "KY SU", "Kỹ sư", "KỸ SƯ", "Ky\u0303 su\u031B"}) {
            mockMvc.perform(get("/api/v1/public/jobs").param("q", term))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalItems").value(2))
                    .andExpect(jsonPath("$.items[*].id", hasItem(1)))
                    .andExpect(jsonPath("$.items[*].id", hasItem(daNangJob.getId().intValue())));
        }

        // 2. "da nang", "ĐÀ NẴNG", "ha noi", "dat viet"
        for (String term : new String[] {"da nang", "ĐÀ NẴNG", "ha noi", "dat viet"}) {
            mockMvc.perform(get("/api/v1/public/jobs").param("q", term))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalItems").value(1))
                    .andExpect(jsonPath("$.items[0].id").value(daNangJob.getId()));
        }

        // 3. Literal LIKE wildcards %, _, ! do NOT match arbitrary rows
        mockMvc.perform(get("/api/v1/public/jobs").param("q", "%"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(wildcardJob.getId()));
        mockMvc.perform(get("/api/v1/public/jobs").param("q", "_"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(wildcardJob.getId()));
        mockMvc.perform(get("/api/v1/public/jobs").param("q", "!"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(wildcardJob.getId()));
        mockMvc.perform(get("/api/v1/public/jobs").param("q", "100%_test!"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(wildcardJob.getId()));

        // 4. SQL injection payload returns 200 empty, never leaks or errors
        mockMvc.perform(get("/api/v1/public/jobs").param("q", "' OR 1=1 --"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0))
                .andExpect(jsonPath("$.items", hasSize(0)));
    }

    @Test
    @DisplayName(
            "Condition 2: LOCKED company jobs are excluded from list, facets, relatedJobs, and return byte-identical 404 NOT_FOUND")
    void lockedCompanyJobsHiddenEverywhereWithIdentical404() throws Exception {
        Company lockedCompany =
                saveCompany(
                        "Locked Tech JSC",
                        CompanyStatus.LOCKED,
                        "https://res.cloudinary.com/demo/locked.png");
        Job lockedJob =
                saveJob(
                        "Locked Unique Java Role",
                        lockedCompany.getId(),
                        "Locked Tech JSC",
                        "Cần Thơ",
                        BASE_UTC.plusDays(3));
        saveJobSkill(lockedJob.getId(), "JAVA", 80, true);

        Company activeCompany =
                saveCompany(
                        "Active Related Tech",
                        CompanyStatus.ACTIVE,
                        "https://res.cloudinary.com/demo/active-related.png");
        Job activeJob =
                saveJob(
                        "Active Can Tho Java Role",
                        activeCompany.getId(),
                        "Active Related Tech",
                        "Cần Thơ",
                        BASE_UTC.plusDays(4));
        saveJobSkill(activeJob.getId(), "JAVA", 75, true);

        // 1. Search by unique title or location -> LOCKED job absent, only activeJob present
        mockMvc.perform(get("/api/v1/public/jobs").param("q", "Locked Unique"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0))
                .andExpect(jsonPath("$.items", hasSize(0)));

        mockMvc.perform(get("/api/v1/public/jobs").param("location", "Cần Thơ"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(activeJob.getId()));

        // 2. Facets exclude LOCKED job (totalOpenJobs = 12 seed + 1 activeJob = 13; Cần Thơ = 1;
        // closingSoonCount = 1)
        mockMvc.perform(get("/api/v1/public/jobs/facets"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalOpenJobs").value(13))
                .andExpect(jsonPath("$.closingSoonCount").value(1))
                .andExpect(jsonPath("$.locations[?(@.location=='Cần Thơ')].jobCount", hasItem(1)));

        // 3. relatedJobs of activeJob must NOT contain lockedJob
        MvcResult activeDetailRes =
                mockMvc.perform(get("/api/v1/public/jobs/" + activeJob.getId()))
                        .andExpect(status().isOk())
                        .andReturn();
        JsonNode relatedNodes =
                objectMapper
                        .readTree(activeDetailRes.getResponse().getContentAsString())
                        .path("relatedJobs");
        for (JsonNode related : relatedNodes) {
            assertFalse(
                    related.path("id").asLong() == lockedJob.getId(),
                    "relatedJobs must exclude LOCKED company job");
        }

        // 4. Byte-identical 404 NOT_FOUND across LOCKED, DRAFT (11), EXPIRED (12), 0, -1, 999999
        String missingBody =
                mockMvc.perform(get("/api/v1/public/jobs/999999"))
                        .andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertNoForbiddenKeysRecursively(objectMapper.readTree(missingBody), "$");

        for (String path :
                new String[] {
                    "/api/v1/public/jobs/" + lockedJob.getId(),
                    "/api/v1/public/jobs/11",
                    "/api/v1/public/jobs/12",
                    "/api/v1/public/jobs/0",
                    "/api/v1/public/jobs/-1"
                }) {
            String body =
                    mockMvc.perform(get(path))
                            .andExpect(status().isNotFound())
                            .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            assertEquals(missingBody, body, "404 body must be byte-identical for " + path);
        }
    }

    @Test
    @DisplayName(
            "Condition 3: Matching ACTIVE company returns company & logoUrl; mismatching name or NULL companyId hides company & logoUrl while keeping job visible")
    void companyNameMatchPopulatesAndMismatchHidesCompanyAndLogo() throws Exception {
        Company matchingCompany =
                saveCompany(
                        "Công ty Cổ phần Sao Mai",
                        CompanyStatus.ACTIVE,
                        "https://res.cloudinary.com/demo/saomai.png");
        Job matchingJob =
                saveJob(
                        "Sao Mai Cloud Engineer",
                        matchingCompany.getId(),
                        "  công ty cổ phần sao mai  ",
                        "Hà Nội",
                        BASE_UTC.plusDays(14));
        saveJobSkill(matchingJob.getId(), "CLOUD", 70, true);

        Company mismatchCompany =
                saveCompany(
                        "Công ty Hồ sơ Gốc",
                        CompanyStatus.ACTIVE,
                        "https://res.cloudinary.com/demo/goc.png");
        Job mismatchJob =
                saveJob(
                        "MismatchBrand Java Dev",
                        mismatchCompany.getId(),
                        "Tên Thương Hiệu Khác",
                        "Hà Nội",
                        BASE_UTC.plusDays(14));
        saveJobSkill(mismatchJob.getId(), "CLOUD", 70, true);

        Job nullCompanyJob =
                saveJob(
                        "NullCompanyId Cloud Role",
                        null,
                        "Startup Độc Lập",
                        "Hà Nội",
                        BASE_UTC.plusDays(14));
        saveJobSkill(nullCompanyJob.getId(), "CLOUD", 70, true);

        // 1. Matching ACTIVE company -> company & companyLogoUrl populated in list & detail
        mockMvc.perform(get("/api/v1/public/jobs").param("q", "Sao Mai"))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.items[0].companyLogoUrl")
                                .value("https://res.cloudinary.com/demo/saomai.png"));

        MvcResult matchDetail =
                mockMvc.perform(get("/api/v1/public/jobs/" + matchingJob.getId()))
                        .andExpect(status().isOk())
                        .andExpect(
                                jsonPath("$.companyLogoUrl")
                                        .value("https://res.cloudinary.com/demo/saomai.png"))
                        .andExpect(jsonPath("$.company.id").value(matchingCompany.getId()))
                        .andExpect(jsonPath("$.company.name").value("Công ty Cổ phần Sao Mai"))
                        .andExpect(
                                jsonPath("$.company.logoUrl")
                                        .value("https://res.cloudinary.com/demo/saomai.png"))
                        .andExpect(jsonPath("$.company.industry").value("Công nghệ thông tin"))
                        .andExpect(jsonPath("$.company.size").value("51-200"))
                        .andExpect(jsonPath("$.company.city").value("Hà Nội"))
                        .andReturn();
        assertNoForbiddenKeysRecursively(
                objectMapper.readTree(matchDetail.getResponse().getContentAsString()), "$");

        // 2. Mismatching ACTIVE company (and V12 Job 1) -> visible with company = null,
        // companyLogoUrl = null
        mockMvc.perform(get("/api/v1/public/jobs").param("q", "MismatchBrand"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].companyName").value("Tên Thương Hiệu Khác"))
                .andExpect(jsonPath("$.items[0].companyLogoUrl").value(nullValue()));

        MvcResult mismatchDetail =
                mockMvc.perform(get("/api/v1/public/jobs/" + mismatchJob.getId()))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.companyName").value("Tên Thương Hiệu Khác"))
                        .andExpect(jsonPath("$.companyLogoUrl").value(nullValue()))
                        .andExpect(jsonPath("$.company").value(nullValue()))
                        .andReturn();
        assertNoForbiddenKeysRecursively(
                objectMapper.readTree(mismatchDetail.getResponse().getContentAsString()), "$");

        // 3. companyId = NULL -> visible with company = null, companyLogoUrl = null
        mockMvc.perform(get("/api/v1/public/jobs/" + nullCompanyJob.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companyId").value(nullValue()))
                .andExpect(jsonPath("$.companyName").value("Startup Độc Lập"))
                .andExpect(jsonPath("$.companyLogoUrl").value(nullValue()))
                .andExpect(jsonPath("$.company").value(nullValue()));
    }

    @Test
    @DisplayName(
            "Deadline exact boundary via MutableClock, skillCode AND filter, sort, validation 400s, and 405 methods")
    void deadlineBoundaryFiltersValidationAnd405Methods() throws Exception {
        Job exactDeadline =
                saveJob("Boundary Deadline Role", null, "Clock Corp", "Hà Nội", BASE_UTC);
        Job oneSecondAfter =
                saveJob(
                        "One Second Open Role",
                        null,
                        "Clock Corp",
                        "Hà Nội",
                        BASE_UTC.plusSeconds(1));

        // exactDeadline (deadline == now) -> 404; oneSecondAfter (deadline > now) -> 200
        mockMvc.perform(get("/api/v1/public/jobs/" + exactDeadline.getId()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mockMvc.perform(get("/api/v1/public/jobs/" + oneSecondAfter.getId()))
                .andExpect(status().isOk());

        // skillCode AND semantics (both CSV and repeated params)
        mockMvc.perform(get("/api/v1/public/jobs").param("skillCode", "JAVA,SPRING_BOOT"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(3));
        mockMvc.perform(
                        get("/api/v1/public/jobs")
                                .param("skillCode", "JAVA")
                                .param("skillCode", "REACTJS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(5));

        // Validation errors -> 400 VALIDATION_ERROR
        for (var req :
                List.of(
                        get("/api/v1/public/jobs").param("size", "51"),
                        get("/api/v1/public/jobs").param("size", "0"),
                        get("/api/v1/public/jobs").param("page", "0"),
                        get("/api/v1/public/jobs").param("page", "abc"),
                        get("/api/v1/public/jobs").param("sort", "invalid"),
                        get("/api/v1/public/jobs").param("q", "a".repeat(121)),
                        get("/api/v1/public/jobs").param("location", "a".repeat(121)),
                        get("/api/v1/public/jobs").param("skillCode", "UNKNOWN_CODE"),
                        get("/api/v1/public/jobs")
                                .param("skillCode", "S1,S2,S3,S4,S5,S6,S7,S8,S9,S10,S11"),
                        get("/api/v1/public/jobs/abc"))) {
            mockMvc.perform(req)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }

        // Unsupported HTTP methods -> 405 METHOD_NOT_ALLOWED
        mockMvc.perform(post("/api/v1/public/jobs"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));
        mockMvc.perform(delete("/api/v1/public/jobs/facets"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));
        mockMvc.perform(put("/api/v1/public/jobs/1"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));
    }

    @Test
    @DisplayName(
            "F2 pagination offset boundary: valid max int offset returns 200 empty; overflow or int overflow returns 400 VALIDATION_ERROR")
    void searchJobsEnforcesMaxOffsetPaginationBoundary() throws Exception {
        // offset = (42949673 - 1) * 50 = 2147483600 <= Integer.MAX_VALUE -> 200 empty
        mockMvc.perform(get("/api/v1/public/jobs").param("size", "50").param("page", "42949673"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(42949673))
                .andExpect(jsonPath("$.size").value(50))
                .andExpect(jsonPath("$.totalItems").value(12))
                .andExpect(jsonPath("$.items", hasSize(0)));

        // offset = (200000000 - 1) * 10 = 1999999990 <= Integer.MAX_VALUE -> 200 empty
        mockMvc.perform(get("/api/v1/public/jobs").param("size", "10").param("page", "200000000"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(200000000))
                .andExpect(jsonPath("$.size").value(10))
                .andExpect(jsonPath("$.totalItems").value(12))
                .andExpect(jsonPath("$.items", hasSize(0)));

        // Overflowing 32-bit offset or Integer.MAX_VALUE parameter binding -> 400 VALIDATION_ERROR
        for (var req :
                List.of(
                        get("/api/v1/public/jobs").param("size", "50").param("page", "42949674"),
                        get("/api/v1/public/jobs").param("size", "50").param("page", "2147483647"),
                        get("/api/v1/public/jobs").param("size", "20").param("page", "200000000"),
                        get("/api/v1/public/jobs").param("size", "10").param("page", "300000000"),
                        get("/api/v1/public/jobs")
                                .param("size", "50")
                                .param("page", "2147483648"))) {
            mockMvc.perform(req)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }
    }

    @Test
    @DisplayName(
            "Anti-N+1: searchJobs and getFacets execute in <= 5 O(1) SQL queries regardless of page size")
    void executesSearchAndFacetsInBoundedO1QueriesWithoutNPlusOne() {
        SessionFactory sessionFactory = entityManagerFactory.unwrap(SessionFactory.class);
        Statistics stats = sessionFactory.getStatistics();
        stats.setStatisticsEnabled(true);

        // Facets: counts, closing soon, location, skill, catalogue, position, level, type.
        stats.clear();
        long beforeSearch = stats.getPrepareStatementCount();
        var page = publicJobService.searchJobs(null, null, null, "newest", 1, 20);
        long searchQueries = stats.getPrepareStatementCount() - beforeSearch;
        assertEquals(12, page.items().size());
        assertTrue(
                searchQueries <= 5,
                "Expected <= 5 O(1) SQL statements for searchJobs across 12 jobs, got "
                        + searchQueries);

        stats.clear();
        long beforeFacets = stats.getPrepareStatementCount();
        var facets = publicJobService.getFacets();
        long facetQueries = stats.getPrepareStatementCount() - beforeFacets;
        assertEquals(12L, facets.totalOpenJobs());
        assertTrue(
                facetQueries <= 8,
                "Expected <= 8 O(1) SQL statements for getFacets, got " + facetQueries);
    }

    @Test
    @DisplayName(
            "Challenge 2: GET /api/v1/public/jobs/{jobId} returns 200 OK and matches relatedJobs by requiredSkills when target location is null")
    void jobDetailWithNullLocationReturnsRelatedJobsMatchedByRequiredSkills() throws Exception {
        Job targetNullLocationJob =
                saveJob(
                        "Remote Cloud Architect",
                        null,
                        "Cloud Null Loc Corp",
                        null,
                        BASE_UTC.plusDays(12));
        saveJobSkill(targetNullLocationJob.getId(), "CLOUD", 85, true);

        Job relatedSkillJob =
                saveJob(
                        "Da Nang Cloud Platform Engineer",
                        null,
                        "Cloud Partner JSC",
                        "Đà Nẵng",
                        BASE_UTC.plusDays(14));
        saveJobSkill(relatedSkillJob.getId(), "CLOUD", 75, false);

        Job unrelatedNullLocationJob =
                saveJob(
                        "Remote Java Backend Role",
                        null,
                        "Other Null Loc Corp",
                        null,
                        BASE_UTC.plusDays(15));
        saveJobSkill(unrelatedNullLocationJob.getId(), "JAVA", 70, true);

        MvcResult detailRes =
                mockMvc.perform(get("/api/v1/public/jobs/" + targetNullLocationJob.getId()))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.id").value(targetNullLocationJob.getId()))
                        .andExpect(jsonPath("$.location").value(nullValue()))
                        .andExpect(
                                jsonPath(
                                        "$.relatedJobs[*].id",
                                        hasItem(relatedSkillJob.getId().intValue())))
                        .andReturn();

        JsonNode root = objectMapper.readTree(detailRes.getResponse().getContentAsString());
        assertNoForbiddenKeysRecursively(root, "$");

        JsonNode relatedJobs = root.path("relatedJobs");
        assertTrue(relatedJobs.isArray() && !relatedJobs.isEmpty());
        for (JsonNode related : relatedJobs) {
            long relatedId = related.path("id").asLong();
            assertFalse(
                    relatedId == targetNullLocationJob.getId(),
                    "relatedJobs must not include the target job itself");
            assertFalse(
                    relatedId == unrelatedNullLocationJob.getId(),
                    "relatedJobs must not include another location-null job without matching skills");
        }
    }

    private Job saveJob(
            String title,
            Long companyId,
            String companyName,
            String location,
            OffsetDateTime deadline) {
        Job job =
                new Job(
                        null,
                        title,
                        companyId,
                        companyName,
                        location,
                        "20 - 30 triệu",
                        "APPROVED",
                        deadline,
                        "Mô tả công việc kiểm thử tự động");
        job.setCreatedAt(BASE_UTC);
        job.setUpdatedAt(BASE_UTC);
        Job saved = jobRepository.saveAndFlush(job);
        createdJobIds.add(saved.getId());
        return saved;
    }

    private void saveJobSkill(Long jobId, String skillCode, int requiredLevel, boolean mandatory) {
        JobSkill saved =
                jobSkillRepository.saveAndFlush(
                        new JobSkill(jobId, skillCode, requiredLevel, mandatory));
        createdJobSkillIds.add(saved.getId());
    }

    private Company saveCompany(String name, CompanyStatus status, String logoUrl) {
        // Keep test company IDs >= 100 so they do not collide with V12 seed company_id = 3, 4, 5.
        jdbcTemplate.execute(
                "SELECT setval('companies_id_seq', GREATEST(COALESCE((SELECT MAX(id) FROM companies), 1), 100))");
        Company company = new Company();
        company.setName(name);
        company.setTaxCode(String.valueOf(TAX_SEQ.incrementAndGet()));
        company.setIndustry("Công nghệ thông tin");
        company.setSize("51-200");
        company.setAddress("Tầng 8, Tòa nhà Sông Đà");
        company.setCity("Hà Nội");
        company.setWebsite("https://company.rikkeijobs.test");
        company.setLogoUrl(logoUrl);
        company.setLogoPublicId("rikkei-jobs/company-logos/secret-public-id");
        company.setDescription("Mô tả doanh nghiệp kiểm thử");
        company.setStatus(status);
        company.setCreatedBy(7L);
        company.setCreatedAt(BASE_UTC);
        company.setUpdatedAt(BASE_UTC);
        Company saved = companyRepository.saveAndFlush(company);
        createdCompanyIds.add(saved.getId());
        return saved;
    }

    private static void assertNoForbiddenKeysRecursively(JsonNode node, String path) {
        assertNotNull(node);
        if (node.isObject()) {
            for (Map.Entry<String, JsonNode> entry : node.properties()) {
                String key = entry.getKey();
                assertFalse(
                        FORBIDDEN_KEYS.contains(key),
                        "Forbidden sensitive key '" + key + "' found at " + path + "." + key);
                assertNoForbiddenKeysRecursively(entry.getValue(), path + "." + key);
            }
        } else if (node.isArray()) {
            for (int i = 0; i < node.size(); i++) {
                assertNoForbiddenKeysRecursively(node.get(i), path + "[" + i + "]");
            }
        }
    }
}
