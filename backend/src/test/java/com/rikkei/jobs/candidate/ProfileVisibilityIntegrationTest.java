package com.rikkei.jobs.candidate;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.candidate.model.ProfileReview;
import com.rikkei.jobs.candidate.model.ProfileReviewAction;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.ProfileReviewRepository;
import com.rikkei.jobs.candidate.service.ProfileVisibilityService;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.time.OffsetDateTime;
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
    @Autowired private PlatformTransactionManager transactionManager;
    private MockMvc mvc;

    @BeforeEach
    void reset() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        jdbc.update("DELETE FROM profile_reviews WHERE user_id = 1");
        jdbc.update(
                "UPDATE candidate_profiles SET visibility = 'PRIVATE', is_public = FALSE, consent_at = NULL, consent_withdrawn_at = NULL, version = 0 WHERE user_id = 1");
        // V44 seeds user 3 as PENDING for HS-06; park it so the queue assertion sees only user 1.
        jdbc.update(
                "UPDATE candidate_profiles SET visibility = 'PRIVATE', is_public = FALSE,"
                        + " consent_at = NULL, consent_withdrawn_at = NULL, version = 0,"
                        + " class_code = 'KS25-CNTT1' WHERE user_id = 3");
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
        mvc.perform(post("/api/v1/staff/profiles/1/approve").with(bearer("staff1")))
                .andExpect(status().isConflict());
        mvc.perform(
                        post("/api/v1/profiles/me/publish")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"consent\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visibility").value("PENDING"));
        mvc.perform(get("/api/v1/profiles/1/skills").with(bearer("hr2")))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/staff/profiles/1/approve").with(bearer("staff1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visibleToRecruiters").value(true));
        mvc.perform(get("/api/v1/profiles/1/skills").with(bearer("hr2")))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/profiles/me/withdraw").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visibility").value("PRIVATE"))
                .andExpect(jsonPath("$.consentWithdrawnAt").isNotEmpty());
        mvc.perform(get("/api/v1/profiles/1/skills").with(bearer("hr2")))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/profiles/me/review-history").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(3))
                .andExpect(jsonPath("$.items[0].action").value("WITHDRAW"))
                .andExpect(jsonPath("$.items[0].actorId").value(1))
                .andExpect(jsonPath("$.items[1].action").value("APPROVE"))
                .andExpect(jsonPath("$.items[1].actorId").value(7))
                .andExpect(jsonPath("$.items[2].action").value("SUBMIT"))
                .andExpect(jsonPath("$.items[2].createdAt").isNotEmpty());
    }

    @Test
    void rejectionRequiresReasonAndAllowsResubmission() throws Exception {
        visibility.submit(1L, true);
        for (String body : new String[] {"{}", "{\"reason\":\"   \"}"}) {
            mvc.perform(
                            post("/api/v1/staff/profiles/1/reject")
                                    .with(bearer("staff1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(body))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(
                        post("/api/v1/staff/profiles/1/reject")
                                .with(bearer("staff1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"reason\":\"  Add project details  \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visibility").value("REJECTED"));
        mvc.perform(get("/api/v1/profiles/me/visibility").with(bearer("candidate1")))
                .andExpect(jsonPath("$.lastRejectionReason").value("Add project details"));
        visibility.submit(1L, true);
        assertEquals("PENDING", visibility.currentState(1L).visibility());
        assertEquals(3, visibility.history(1L, 1, 20, "createdAt,desc").totalItems());
    }

    @Test
    void paginationIsBoundedAndDeterministic() throws Exception {
        visibility.submit(1L, true);
        visibility.withdraw(1L);
        visibility.submit(1L, true);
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
                .andExpect(jsonPath("$.items[0].userId").value(1))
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
        visibility.submit(1L, true);
        mvc.perform(
                        put("/api/v1/profiles/me")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"fullName\":\"Updated Candidate\",\"publicProfile\":false}"))
                .andExpect(status().isOk());
        assertTrue(visibility.approve(7L, 1L).visibleToRecruiters());
        visibility.withdraw(1L);
        mvc.perform(
                        put("/api/v1/profiles/me")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"fullName\":\"Updated Candidate\",\"publicProfile\":true}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        assertEquals("PRIVATE", visibility.currentState(1L).visibility());
    }

    @Test
    void roleBoundariesAndOwnHistoryAreEnforced() throws Exception {
        mvc.perform(
                        post("/api/v1/profiles/me/publish")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"consent\":true}"))
                .andExpect(status().isUnauthorized());
        for (String actor : new String[] {"candidate2", "hr2", "mentor1", "admin1"}) {
            mvc.perform(post("/api/v1/staff/profiles/1/approve").with(bearer(actor)))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/staff/profile-reviews").with(bearer(actor)))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(post("/api/v1/profiles/me/withdraw").with(bearer("staff1")))
                .andExpect(status().isForbidden());
        visibility.submit(1L, true);
        mvc.perform(get("/api/v1/profiles/me/review-history").with(bearer("candidate2")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items[0].actorId").value(7));
    }

    @Test
    void staleApprovalCannotRestoreWithdrawnProfileOrPersistAudit() throws Exception {
        visibility.submit(1L, true);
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
                                                                profiles.findById(1L).orElseThrow();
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
                                                                        1L,
                                                                        ProfileReviewAction.APPROVE,
                                                                        null,
                                                                        7L,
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
                visibility.withdraw(1L);
            } finally {
                withdrawn.countDown();
            }
            assertInstanceOf(
                    OptimisticLockingFailureException.class,
                    staleApproval.get(15, TimeUnit.SECONDS));
        }
        assertEquals("PRIVATE", visibility.currentState(1L).visibility());
        assertEquals(2, visibility.history(1L, 1, 20, "createdAt,desc").totalItems());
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
        } finally {
            jdbc.execute("DROP SCHEMA IF EXISTS hs05_upgrade CASCADE");
        }
    }
}
