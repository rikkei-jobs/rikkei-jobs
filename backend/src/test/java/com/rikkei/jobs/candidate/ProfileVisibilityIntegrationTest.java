package com.rikkei.jobs.candidate;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.candidate.dto.PortfolioProjectRequest;
import com.rikkei.jobs.candidate.model.ProfileReview;
import com.rikkei.jobs.candidate.model.ProfileReviewAction;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.ProfileReviewRepository;
import com.rikkei.jobs.candidate.service.CandidateFileService;
import com.rikkei.jobs.candidate.service.CandidateFileValidator.ValidatedFile;
import com.rikkei.jobs.candidate.service.PortfolioService;
import com.rikkei.jobs.candidate.service.ProfileVisibilityService;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Real PostgreSQL/JWT regression coverage for the HS-05 consent and approval boundary. */
@SpringBootTest
@Testcontainers
@ActiveProfiles("dev")
class ProfileVisibilityIntegrationTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired private WebApplicationContext context;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private DataSource dataSource;
    @Autowired private UserRepository users;
    @Autowired private JwtService jwt;
    @Autowired private ProfileVisibilityService visibility;
    @Autowired private CandidateProfileRepository profiles;
    @Autowired private ProfileReviewRepository reviews;
    @Autowired private CandidateFileService fileService;
    @Autowired private PortfolioService portfolioService;
    @Autowired private PlatformTransactionManager transactionManager;
    private MockMvc mvc;
    private Long candidate1Id;
    private Long candidate2Id;
    private Long candidate3Id;
    private Long staff1Id;

    @BeforeEach
    void reset() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        candidate1Id = userId("candidate1");
        candidate2Id = userId("candidate2");
        candidate3Id = userId("candidate3");
        staff1Id = userId("staff1");

        jdbc.update(
                "DELETE FROM profile_reviews WHERE user_id IN (?, ?, ?)",
                candidate1Id,
                candidate2Id,
                candidate3Id);
        jdbc.update(
                "UPDATE candidate_profiles SET visibility = 'PRIVATE', is_public = FALSE,"
                        + " consent_at = NULL, consent_withdrawn_at = NULL, version = 0"
                        + " WHERE user_id = ?",
                candidate1Id);
        jdbc.update(
                "UPDATE candidate_profiles SET visibility = 'PUBLIC', is_public = TRUE,"
                        + " consent_at = NOW() - INTERVAL '11 days', consent_withdrawn_at = NULL,"
                        + " version = 0 WHERE user_id = ?",
                candidate2Id);
        jdbc.update(
                "UPDATE candidate_profiles SET visibility = 'REJECTED', is_public = TRUE,"
                        + " consent_at = NOW() - INTERVAL '6 days', consent_withdrawn_at = NULL,"
                        + " version = 0 WHERE user_id = ?",
                candidate3Id);
        jdbc.update(
                "INSERT INTO profile_reviews (user_id, action, reason, actor_id, created_at)"
                        + " VALUES (?, 'SUBMIT', NULL, ?, NOW() - INTERVAL '11 days'),"
                        + " (?, 'APPROVE', NULL, ?, NOW() - INTERVAL '10 days'),"
                        + " (?, 'SUBMIT', NULL, ?, NOW() - INTERVAL '6 days'),"
                        + " (?, 'REJECT', 'Mô tả dự án còn sơ sài, vui lòng bổ sung vai trò và kết"
                        + " quả cụ thể.', ?, NOW() - INTERVAL '5 days')",
                candidate2Id,
                candidate2Id,
                candidate2Id,
                staff1Id,
                candidate3Id,
                candidate3Id,
                candidate3Id,
                staff1Id);
    }

    private Long userId(String username) {
        return users.findByEmail(username + "@rikkeijobs.test").orElseThrow().getId();
    }

    private RequestPostProcessor bearer(String email) {
        String token =
                jwt.generateToken(users.findByEmail(email + "@rikkeijobs.test").orElseThrow());
        return request -> {
            request.addHeader("Authorization", "Bearer " + token);
            return request;
        };
    }

    @Test
    void consentApprovalWithdrawalAndCompleteAudit() throws Exception {
        for (String body : new String[] {"{}", "{\"consent\":false}", "{\"consent\":null}"}) {
            mvc.perform(
                            post("/api/v1/profiles/me/publish")
                                    .with(bearer("candidate1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(body))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(
                        post("/api/v1/staff/profiles/" + candidate1Id + "/approve")
                                .with(bearer("staff1")))
                .andExpect(status().isConflict());
        mvc.perform(
                        post("/api/v1/profiles/me/publish")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"consent\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visibility").value("PENDING"));
        mvc.perform(get("/api/v1/profiles/" + candidate1Id + "/skills").with(bearer("hr2")))
                .andExpect(status().isNotFound());
        mvc.perform(
                        post("/api/v1/staff/profiles/" + candidate1Id + "/approve")
                                .with(bearer("staff1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visibleToRecruiters").value(true));
        mvc.perform(get("/api/v1/profiles/" + candidate1Id + "/skills").with(bearer("hr2")))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/profiles/me/withdraw").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visibility").value("PRIVATE"))
                .andExpect(jsonPath("$.consentWithdrawnAt").isNotEmpty());
        mvc.perform(get("/api/v1/profiles/" + candidate1Id + "/skills").with(bearer("hr2")))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/profiles/me/review-history").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(3))
                .andExpect(jsonPath("$.items[0].action").value("WITHDRAW"))
                .andExpect(jsonPath("$.items[0].actorId").value(candidate1Id))
                .andExpect(jsonPath("$.items[1].action").value("APPROVE"))
                .andExpect(jsonPath("$.items[1].actorId").value(staff1Id))
                .andExpect(jsonPath("$.items[2].action").value("SUBMIT"))
                .andExpect(jsonPath("$.items[2].createdAt").isNotEmpty());
    }

    @Test
    void rejectionRequiresReasonAndAllowsResubmission() throws Exception {
        visibility.submit(candidate1Id, true);
        for (String body : new String[] {"{}", "{\"reason\":\"   \"}"}) {
            mvc.perform(
                            post("/api/v1/staff/profiles/" + candidate1Id + "/reject")
                                    .with(bearer("staff1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(body))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(
                        post("/api/v1/staff/profiles/" + candidate1Id + "/reject")
                                .with(bearer("staff1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"reason\":\"  Add project details  \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visibility").value("REJECTED"));
        mvc.perform(get("/api/v1/profiles/me/visibility").with(bearer("candidate1")))
                .andExpect(jsonPath("$.lastRejectionReason").value("Add project details"));
        visibility.submit(candidate1Id, true);
        assertEquals("PENDING", visibility.currentState(candidate1Id).visibility());
        assertEquals(3, visibility.history(candidate1Id, 1, 20, "createdAt,desc").totalItems());
    }

    @Test
    void paginationIsBoundedAndDeterministic() throws Exception {
        visibility.submit(candidate1Id, true);
        visibility.withdraw(candidate1Id);
        visibility.submit(candidate1Id, true);
        mvc.perform(
                        get("/api/v1/profiles/me/review-history?page=2&size=1")
                                .with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].action").value("WITHDRAW"))
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.totalPages").value(3));
        mvc.perform(
                        get("/api/v1/staff/profile-reviews?status=PENDING&size=1")
                                .with(bearer("staff1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].userId").value(candidate1Id))
                .andExpect(jsonPath("$.items[0].submittedAt").isNotEmpty());
        for (String query : new String[] {"page=0", "size=101", "size=0", "sort=userId,desc"}) {
            mvc.perform(
                            get("/api/v1/profiles/me/review-history?" + query)
                                    .with(bearer("candidate1")))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(get("/api/v1/staff/profile-reviews?status=PUBLIC").with(bearer("staff1")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void ordinaryEditsCannotChangeConsentOrUndoWithdrawal() throws Exception {
        visibility.submit(candidate1Id, true);
        mvc.perform(
                        put("/api/v1/profiles/me")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"fullName\":\"Updated Candidate\",\"publicProfile\":false}"))
                .andExpect(status().isOk());
        assertTrue(visibility.approve(staff1Id, candidate1Id).visibleToRecruiters());
        visibility.withdraw(candidate1Id);
        mvc.perform(
                        put("/api/v1/profiles/me")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"fullName\":\"Updated Candidate\",\"publicProfile\":true}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        assertEquals("PRIVATE", visibility.currentState(candidate1Id).visibility());
    }

    @Test
    void roleBoundariesAndOwnHistoryAreEnforced() throws Exception {
        mvc.perform(
                        post("/api/v1/profiles/me/publish")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"consent\":true}"))
                .andExpect(status().isUnauthorized());
        for (String actor : new String[] {"candidate2", "hr2", "mentor1", "admin1"}) {
            mvc.perform(
                            post("/api/v1/staff/profiles/" + candidate1Id + "/approve")
                                    .with(bearer(actor)))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/staff/profile-reviews").with(bearer(actor)))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(post("/api/v1/profiles/me/withdraw").with(bearer("staff1")))
                .andExpect(status().isForbidden());
        visibility.submit(candidate1Id, true);
        mvc.perform(get("/api/v1/profiles/me/review-history").with(bearer("candidate2")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items[0].actorId").value(staff1Id));
    }

    @Test
    void hrVisibilityMatrixGatesAllCandidateEndpointsAndWithdrawsImmediately() throws Exception {
        byte[] pngBytes = new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
        var orphanFile =
                fileService.store(
                        candidate1Id,
                        "orphan-cert.png",
                        new ValidatedFile(pngBytes, "image/png", "PNG", "png"));
        var project =
                portfolioService.create(
                        candidate1Id,
                        new PortfolioProjectRequest(
                                "HS-05 Visibility Regression Project",
                                "Backend",
                                "Visibility test project",
                                "Java",
                                null,
                                null,
                                null,
                                null,
                                true));
        var withMedia =
                portfolioService.addImage(
                        candidate1Id,
                        project.id(),
                        "cover.png",
                        new ValidatedFile(pngBytes, "image/png", "PNG", "png"),
                        "Cover");
        String visibleFileUrl = withMedia.media().get(0).url();
        String orphanFileUrl = orphanFile.url();

        try {
            // PRIVATE -> 404 across every HR candidate endpoint and file route
            assertHrCandidateAccess(candidate1Id, visibleFileUrl, orphanFileUrl, false);

            // PENDING -> still 404 for HR even though is_public = true
            visibility.submit(candidate1Id, true);
            assertHrCandidateAccess(candidate1Id, visibleFileUrl, orphanFileUrl, false);

            // REJECTED -> still 404 for HR (both candidate1 after reject and seeded candidate3)
            visibility.reject(staff1Id, candidate1Id, "Cần bổ sung mô tả");
            assertHrCandidateAccess(candidate1Id, visibleFileUrl, orphanFileUrl, false);
            for (String path : hrProfilePaths(candidate3Id)) {
                mvc.perform(get(path).with(bearer("hr2"))).andExpect(status().isNotFound());
            }

            // Resubmit -> approve -> PUBLIC -> 200 on profile routes and visible project file only
            visibility.submit(candidate1Id, true);
            visibility.approve(staff1Id, candidate1Id);
            assertHrCandidateAccess(candidate1Id, visibleFileUrl, orphanFileUrl, true);

            // Withdraw -> immediately 404 across all endpoints and files
            mvc.perform(post("/api/v1/profiles/me/withdraw").with(bearer("candidate1")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.visibleToRecruiters").value(false));
            assertHrCandidateAccess(candidate1Id, visibleFileUrl, orphanFileUrl, false);
        } finally {
            portfolioService.delete(candidate1Id, project.id());
            fileService.deleteOwned(candidate1Id, List.of(orphanFile.id()));
        }
    }

    @Test
    void hrCanStillAccessCvSnapshotForLegitimateApplicationsWhenProfileIsPrivate()
            throws Exception {
        assertEquals("PRIVATE", visibility.currentState(candidate1Id).visibility());

        for (String path : hrProfilePaths(candidate1Id)) {
            mvc.perform(get(path).with(bearer("hr2"))).andExpect(status().isNotFound());
        }

        // Application 1 belongs to candidate1 on job 2 (owned by hr2's company 2 in V22 seed).
        mvc.perform(get("/api/v1/hr/jobs/2/applications/1/cv-snapshot").with(bearer("hr2")))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PDF));
        mvc.perform(get("/api/v1/applications/1/cv-snapshot").with(bearer("hr2")))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PDF));
    }

    @Test
    void hrCandidateProfileEndpointsNeverExposeCandidateEmailOrPhone() throws Exception {
        visibility.submit(candidate1Id, true);
        visibility.approve(staff1Id, candidate1Id);

        assertNoCandidatePiiExposed(candidate1Id, "candidate1@rikkeijobs.test", "0901234567");
        assertNoCandidatePiiExposed(candidate2Id, "candidate2@rikkeijobs.test", "0912345678");
    }

    private void assertHrCandidateAccess(
            Long targetUserId, String visibleFileUrl, String orphanFileUrl, boolean expectPublic)
            throws Exception {
        for (String path : hrProfilePaths(targetUserId)) {
            mvc.perform(get(path).with(bearer("hr2")))
                    .andExpect(expectPublic ? status().isOk() : status().isNotFound());
        }
        mvc.perform(get(visibleFileUrl).with(bearer("hr2")))
                .andExpect(expectPublic ? status().isOk() : status().isNotFound());
        // Orphaned files (not attached to any visible portfolio project) stay hidden even when
        // PUBLIC.
        mvc.perform(get(orphanFileUrl).with(bearer("hr2"))).andExpect(status().isNotFound());
    }

    private List<String> hrProfilePaths(Long targetUserId) {
        return List.of(
                "/api/v1/profiles/" + targetUserId + "/skills",
                "/api/v1/profiles/" + targetUserId + "/evaluations",
                "/api/v1/profiles/" + targetUserId + "/portfolio",
                "/api/v1/profiles/" + targetUserId + "/internships");
    }

    private void assertNoCandidatePiiExposed(Long targetUserId, String email, String phone)
            throws Exception {
        for (String path : hrProfilePaths(targetUserId)) {
            String body =
                    mvc.perform(get(path).with(bearer("hr2")))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            assertFalse(body.contains(email), "Candidate email leaked on HR endpoint " + path);
            assertFalse(body.contains(phone), "Candidate phone leaked on HR endpoint " + path);
            assertFalse(
                    body.contains("\"email\""), "Unexpected email JSON key on HR endpoint " + path);
            assertFalse(
                    body.contains("\"phone\""), "Unexpected phone JSON key on HR endpoint " + path);
        }
    }

    @Test
    void staleApprovalCannotRestoreWithdrawnProfileOrPersistAudit() throws Exception {
        visibility.submit(candidate1Id, true);
        CountDownLatch loaded = new CountDownLatch(1);
        CountDownLatch withdrawn = new CountDownLatch(1);
        try (var executor = Executors.newSingleThreadExecutor()) {
            var staleApproval =
                    executor.submit(
                            () -> {
                                try {
                                    new TransactionTemplate(transactionManager)
                                            .executeWithoutResult(
                                                    tx -> {
                                                        var profile =
                                                                profiles.findById(candidate1Id)
                                                                        .orElseThrow();
                                                        loaded.countDown();
                                                        try {
                                                            if (!withdrawn.await(
                                                                    10, TimeUnit.SECONDS))
                                                                throw new IllegalStateException(
                                                                        "Withdrawal timed out");
                                                        } catch (InterruptedException ex) {
                                                            Thread.currentThread().interrupt();
                                                            throw new IllegalStateException(ex);
                                                        }
                                                        profile.approve(OffsetDateTime.now());
                                                        reviews.save(
                                                                new ProfileReview(
                                                                        candidate1Id,
                                                                        ProfileReviewAction.APPROVE,
                                                                        null,
                                                                        staff1Id,
                                                                        OffsetDateTime.now()));
                                                        profiles.flush();
                                                    });
                                    return null;
                                } catch (RuntimeException ex) {
                                    return ex;
                                }
                            });
            try {
                assertTrue(loaded.await(10, TimeUnit.SECONDS));
                visibility.withdraw(candidate1Id);
            } finally {
                withdrawn.countDown();
            }
            assertInstanceOf(
                    OptimisticLockingFailureException.class,
                    staleApproval.get(15, TimeUnit.SECONDS));
        }
        assertEquals("PRIVATE", visibility.currentState(candidate1Id).visibility());
        assertEquals(2, visibility.history(candidate1Id, 1, 20, "createdAt,desc").totalItems());
    }

    @Test
    void migrationDoesNotGrandfatherLegacyPublicProfiles() {
        String schema = "hs05_upgrade";
        try {
            Flyway.configure()
                    .dataSource(dataSource)
                    .schemas(schema)
                    .defaultSchema(schema)
                    .locations("classpath:db/migration")
                    .target(MigrationVersion.fromVersion("25"))
                    .load()
                    .migrate();
            jdbc.update(
                    "INSERT INTO hs05_upgrade.candidate_profiles (user_id, is_public) VALUES (999, TRUE)");
            Flyway.configure()
                    .dataSource(dataSource)
                    .schemas(schema)
                    .defaultSchema(schema)
                    .locations("classpath:db/migration")
                    .load()
                    .migrate();
            assertEquals(
                    "PRIVATE",
                    jdbc.queryForObject(
                            "SELECT visibility FROM hs05_upgrade.candidate_profiles WHERE user_id = 999",
                            String.class));
            assertEquals(
                    false,
                    jdbc.queryForObject(
                            "SELECT is_public FROM hs05_upgrade.candidate_profiles WHERE user_id = 999",
                            Boolean.class));
            assertEquals(
                    0,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM hs05_upgrade.profile_reviews", Integer.class));
            assertTrue(
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "SELECT EXISTS(SELECT 1 FROM pg_indexes WHERE schemaname = 'hs05_upgrade'"
                                            + " AND tablename = 'candidate_profiles'"
                                            + " AND indexname = 'idx_candidate_profiles_visibility_updated_at')",
                                    Boolean.class)),
                    "V49 must create idx_candidate_profiles_visibility_updated_at for HS-06");
        } finally {
            jdbc.execute("DROP SCHEMA IF EXISTS hs05_upgrade CASCADE");
        }
    }

    @Test
    void upgradeFromDevelopBaselineAppliesV49AndV50InOrder() {
        String prodSchema = "hs05_develop_prod_upgrade";
        String devSchema = "hs05_develop_dev_upgrade";
        try {
            // Prod upgrade: origin/develop (V1..V33, V47) -> V49 with outOfOrder=false
            Flyway prodBaseline =
                    Flyway.configure()
                            .dataSource(dataSource)
                            .schemas(prodSchema)
                            .defaultSchema(prodSchema)
                            .locations("classpath:db/migration")
                            .outOfOrder(false)
                            .target(MigrationVersion.fromVersion("47"))
                            .load();
            assertEquals(17, prodBaseline.migrate().migrationsExecuted);
            assertEquals(
                    List.of(
                            "1", "3", "5", "7", "9", "11", "13", "15", "17", "19", "21", "23", "25",
                            "27", "31", "33", "47"),
                    jdbc.queryForList(
                            "SELECT version FROM "
                                    + prodSchema
                                    + ".flyway_schema_history WHERE success = true AND version IS NOT NULL ORDER BY installed_rank",
                            String.class));

            Flyway prodUpgrade =
                    Flyway.configure()
                            .dataSource(dataSource)
                            .schemas(prodSchema)
                            .defaultSchema(prodSchema)
                            .locations("classpath:db/migration")
                            .outOfOrder(false)
                            .target("49")
                            .load();
            assertEquals(1, prodUpgrade.migrate().migrationsExecuted);
            prodUpgrade.validate();
            assertEquals(
                    List.of(
                            "1", "3", "5", "7", "9", "11", "13", "15", "17", "19", "21", "23", "25",
                            "27", "31", "33", "47", "49"),
                    jdbc.queryForList(
                            "SELECT version FROM "
                                    + prodSchema
                                    + ".flyway_schema_history WHERE success = true AND version IS NOT NULL ORDER BY installed_rank",
                            String.class));
            assertEquals(
                    0,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM " + prodSchema + ".profile_reviews",
                            Integer.class));

            // Dev upgrade: origin/develop (V1..V34, V47, V48) -> V49, V50 with outOfOrder=false
            Flyway devBaseline =
                    Flyway.configure()
                            .dataSource(dataSource)
                            .schemas(devSchema)
                            .defaultSchema(devSchema)
                            .locations("classpath:db/migration", "classpath:db/migration-dev")
                            .outOfOrder(false)
                            .target(MigrationVersion.fromVersion("48"))
                            .load();
            assertEquals(30, devBaseline.migrate().migrationsExecuted);
            assertEquals(
                    List.of(
                            "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13",
                            "14", "15", "17", "19", "21", "22", "23", "24", "25", "26", "27", "31",
                            "32", "33", "34", "47", "48"),
                    jdbc.queryForList(
                            "SELECT version FROM "
                                    + devSchema
                                    + ".flyway_schema_history WHERE success = true AND version IS NOT NULL ORDER BY installed_rank",
                            String.class));

            Flyway devUpgrade =
                    Flyway.configure()
                            .dataSource(dataSource)
                            .schemas(devSchema)
                            .defaultSchema(devSchema)
                            .locations("classpath:db/migration", "classpath:db/migration-dev")
                            .outOfOrder(false)
                            .target("50")
                            .load();
            assertEquals(2, devUpgrade.migrate().migrationsExecuted);
            devUpgrade.validate();
            assertEquals(
                    List.of(
                            "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13",
                            "14", "15", "17", "19", "21", "22", "23", "24", "25", "26", "27", "31",
                            "32", "33", "34", "47", "48", "49", "50"),
                    jdbc.queryForList(
                            "SELECT version FROM "
                                    + devSchema
                                    + ".flyway_schema_history WHERE success = true AND version IS NOT NULL ORDER BY installed_rank",
                            String.class));
            assertEquals(
                    "PUBLIC",
                    jdbc.queryForObject(
                            "SELECT visibility FROM "
                                    + devSchema
                                    + ".candidate_profiles WHERE user_id = 2",
                            String.class));
            assertEquals(
                    "REJECTED",
                    jdbc.queryForObject(
                            "SELECT visibility FROM "
                                    + devSchema
                                    + ".candidate_profiles WHERE user_id = 3",
                            String.class));
            assertEquals(
                    4,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM " + devSchema + ".profile_reviews",
                            Integer.class));
        } finally {
            jdbc.execute("DROP SCHEMA IF EXISTS " + prodSchema + " CASCADE");
            jdbc.execute("DROP SCHEMA IF EXISTS " + devSchema + " CASCADE");
        }
    }
}
