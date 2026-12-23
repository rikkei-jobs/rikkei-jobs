package com.rikkei.jobs.candidate;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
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
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.EncodedResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Real PostgreSQL/JWT coverage for the HS-06 staff review queue, preview, self-declared edits,
 * server-side filtering, fallback naming, and Flyway V53/V54 migrations.
 */
class StaffProfileReviewIntegrationTest {

    private static final String POSTGRES_IMAGE = "postgres:18.6-alpine";

    @Nested
    @SpringBootTest
    @Testcontainers
    @ActiveProfiles("dev")
    @DisplayName("HS-06 Staff Review Queue, Preview, Self-Declared Edits & RBAC")
    class StaffReviewApiTests {

        @Container static PostgreSQLContainer postgres = new PostgreSQLContainer(POSTGRES_IMAGE);

        @DynamicPropertySource
        static void properties(DynamicPropertyRegistry registry) {
            registry.add("spring.datasource.url", postgres::getJdbcUrl);
            registry.add("spring.datasource.username", postgres::getUsername);
            registry.add("spring.datasource.password", postgres::getPassword);
        }

        @Autowired private WebApplicationContext context;
        @Autowired private JdbcTemplate jdbc;
        @Autowired private UserRepository users;
        @Autowired private JwtService jwt;
        @Autowired private ObjectMapper objectMapper;
        private MockMvc mvc;

        @BeforeEach
        void reset() {
            mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
            // Deterministic queue: user 1 is PENDING (submitted earliest), user 3 is PENDING
            // later.
            jdbc.update("DELETE FROM profile_edits WHERE user_id IN (1, 3)");
            jdbc.update("DELETE FROM profile_reviews WHERE user_id IN (1, 3)");
            jdbc.update(
                    "UPDATE candidate_profiles SET full_name = 'Nguyễn Văn An',"
                            + " headline = 'Lập trình viên Backend',"
                            + " summary = 'Sinh viên kỹ sư phần mềm, tập trung vào Java và Spring Boot.',"
                            + " class_code = 'KS25-CNTT1', course_name = 'K25',"
                            + " visibility = 'PENDING', is_public = TRUE,"
                            + " consent_at = NOW() - INTERVAL '2 days' WHERE user_id = 1");
            jdbc.update(
                    "UPDATE candidate_profiles SET full_name = 'Lê Minh Châu',"
                            + " headline = 'Lập trình viên Fullstack',"
                            + " summary = 'Sinh viên kỹ sư phần mềm, quan tâm đến phát triển sản phẩm.',"
                            + " class_code = 'KS25-CNTT2', course_name = 'K24',"
                            + " visibility = 'PENDING', is_public = TRUE,"
                            + " consent_at = NOW() - INTERVAL '1 day' WHERE user_id = 3");
            jdbc.update(
                    "INSERT INTO profile_reviews (user_id, action, reason, actor_id, created_at)"
                            + " VALUES (1, 'SUBMIT', NULL, 1, NOW() - INTERVAL '2 days'),"
                            + " (3, 'SUBMIT', NULL, 3, NOW() - INTERVAL '1 day')");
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
        void queueShowsPendingOldestFirstWithClassCourseSearchAndRejectionCount() throws Exception {
            jdbc.update(
                    "INSERT INTO profile_reviews (user_id, action, reason, actor_id, created_at)"
                            + " VALUES (3, 'REJECT', 'Thiếu mô tả dự án', 7, NOW() - INTERVAL '12 hours')");
            mvc.perform(get("/api/v1/staff/profile-reviews?status=PENDING").with(bearer("staff1")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalItems").value(2))
                    .andExpect(jsonPath("$.items[0].userId").value(1))
                    .andExpect(jsonPath("$.items[0].classCode").value("KS25-CNTT1"))
                    .andExpect(jsonPath("$.items[0].courseName").value("K25"))
                    .andExpect(jsonPath("$.items[0].rejectedTimes").value(0))
                    .andExpect(jsonPath("$.items[0].email").doesNotExist())
                    .andExpect(jsonPath("$.items[0].phone").doesNotExist())
                    .andExpect(jsonPath("$.items[1].userId").value(3))
                    .andExpect(jsonPath("$.items[1].rejectedTimes").value(1));

            // Server-side filters: q (name only), classCode, courseName.
            mvc.perform(
                            get("/api/v1/staff/profile-reviews?classCode=ks25-cntt1")
                                    .with(bearer("staff1")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalItems").value(1))
                    .andExpect(jsonPath("$.items[0].userId").value(1));
            mvc.perform(get("/api/v1/staff/profile-reviews?courseName=k24").with(bearer("staff1")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalItems").value(1))
                    .andExpect(jsonPath("$.items[0].userId").value(3));
            mvc.perform(get("/api/v1/staff/profile-reviews?q=Minh Châu").with(bearer("staff1")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalItems").value(1))
                    .andExpect(jsonPath("$.items[0].userId").value(3));
            mvc.perform(
                            get("/api/v1/staff/profile-reviews?q=An&classCode=KS25-CNTT1&courseName=K25")
                                    .with(bearer("staff1")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalItems").value(1))
                    .andExpect(jsonPath("$.items[0].userId").value(1));

            // Wildcards %, _, ! must be escaped and email/phone must NEVER match q (no PII oracle).
            for (String probe :
                    new String[] {
                        "%", "_", "!", "candidate1@rikkeijobs.test", "0901234567", "KHONG-TON-TAI"
                    }) {
                mvc.perform(
                                get("/api/v1/staff/profile-reviews")
                                        .param("q", probe)
                                        .with(bearer("staff1")))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.totalItems").value(0));
            }
            mvc.perform(
                            get("/api/v1/staff/profile-reviews?classCode=KHONG-TON-TAI")
                                    .with(bearer("staff1")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalItems").value(0));
            mvc.perform(get("/api/v1/staff/profile-reviews?status=PUBLIC").with(bearer("staff1")))
                    .andExpect(status().isBadRequest());
        }

        @Test
        void previewAndQueueFallbackToCandidateIdWhenFullNameBlankWithoutReadingEmail()
                throws Exception {
            jdbc.update("UPDATE candidate_profiles SET full_name = '   ' WHERE user_id = 1");
            mvc.perform(get("/api/v1/staff/profile-reviews").with(bearer("staff1")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.items[0].userId").value(1))
                    .andExpect(jsonPath("$.items[0].fullName").value("Ứng viên #1"));
            mvc.perform(get("/api/v1/staff/profiles/1/preview").with(bearer("staff1")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.fullName").value("Ứng viên #1"));
        }

        @Test
        void previewMasksContactsAndNeverLeaksEmailOrPhone() throws Exception {
            String body =
                    mvc.perform(get("/api/v1/staff/profiles/1/preview").with(bearer("staff1")))
                            .andExpect(status().isOk())
                            .andExpect(jsonPath("$.userId").value(1))
                            .andExpect(jsonPath("$.visibility").value("PENDING"))
                            .andExpect(jsonPath("$.email").doesNotExist())
                            .andExpect(jsonPath("$.phone").doesNotExist())
                            .andExpect(jsonPath("$.address").doesNotExist())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            assertFalse(
                    body.contains("candidate1@rikkeijobs.test"), "preview leaked email: " + body);
            assertFalse(body.contains("0901234567"), "preview leaked phone: " + body);
            assertTrue(body.contains("classCode"), "preview missing classCode: " + body);
        }

        @Test
        void previewSkillsMatchHrSkillsIncludingSourceContributionsAndManuallyAdjusted()
                throws Exception {
            String hrSkillsBody =
                    mvc.perform(get("/api/v1/profiles/2/skills").with(bearer("hr2")))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            String previewBody2 =
                    mvc.perform(get("/api/v1/staff/profiles/2/preview").with(bearer("staff1")))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            JsonNode hrSkills = objectMapper.readTree(hrSkillsBody);
            JsonNode previewSkills2 = objectMapper.readTree(previewBody2).path("skills");
            assertEquals(hrSkills, previewSkills2, "Staff preview skills must match HR view");
            boolean hasPopulatedContributions = false;
            for (JsonNode item : previewSkills2) {
                if (!item.path("sourceContributions").isEmpty()) {
                    hasPopulatedContributions = true;
                    break;
                }
            }
            assertTrue(
                    hasPopulatedContributions,
                    "Preview skills must include populated sourceContributions");

            // Also verify manuallyAdjusted parity after an admin score override
            mvc.perform(
                            put("/api/v1/admin/users/1/skills/1/score")
                                    .with(bearer("admin1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"score\":88.00,\"reason\":\"HS06 parity check\"}"))
                    .andExpect(status().isNoContent());
            try {
                String candidateSkillsBody =
                        mvc.perform(get("/api/v1/profiles/1/skills").with(bearer("candidate1")))
                                .andExpect(status().isOk())
                                .andReturn()
                                .getResponse()
                                .getContentAsString();
                String previewBody1 =
                        mvc.perform(get("/api/v1/staff/profiles/1/preview").with(bearer("staff1")))
                                .andExpect(status().isOk())
                                .andExpect(
                                        jsonPath(
                                                        "$.skills[?(@.skill.code == 'JAVA')].manuallyAdjusted")
                                                .value(true))
                                .andReturn()
                                .getResponse()
                                .getContentAsString();
                assertEquals(
                        objectMapper.readTree(candidateSkillsBody),
                        objectMapper.readTree(previewBody1).path("skills"));
            } finally {
                mvc.perform(delete("/api/v1/admin/users/1/skills/1/score").with(bearer("admin1")))
                        .andExpect(status().isNoContent());
            }
        }

        @Test
        void approveAndRejectMoveQueueAndRequireReason() throws Exception {
            mvc.perform(
                            post("/api/v1/staff/profiles/1/reject")
                                    .with(bearer("staff1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"reason\":\"  \"}"))
                    .andExpect(status().isBadRequest());
            mvc.perform(
                            post("/api/v1/staff/profiles/1/reject")
                                    .with(bearer("staff1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"reason\":\"Bổ sung mô tả dự án\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.visibility").value("REJECTED"));
            mvc.perform(get("/api/v1/staff/profile-reviews").with(bearer("staff1")))
                    .andExpect(jsonPath("$.items", hasSize(1)))
                    .andExpect(jsonPath("$.items[0].userId").value(3));
            mvc.perform(post("/api/v1/staff/profiles/3/approve").with(bearer("staff1")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.visibility").value("PUBLIC"))
                    .andExpect(jsonPath("$.visibleToRecruiters").value(true));
            mvc.perform(get("/api/v1/staff/profile-reviews").with(bearer("staff1")))
                    .andExpect(jsonPath("$.totalItems").value(0));
        }

        @Test
        void selfDeclaredEditWritesAuditAndProtectsVerifiedScores() throws Exception {
            String oldSummary =
                    jdbc.queryForObject(
                            "SELECT summary FROM candidate_profiles WHERE user_id = 1",
                            String.class);
            // Missing or over-long reason -> 400, nothing written.
            mvc.perform(
                            put("/api/v1/staff/profiles/1/self-declared")
                                    .with(bearer("staff1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"field\":\"SUMMARY\",\"value\":\"Mới\"}"))
                    .andExpect(status().isBadRequest());
            mvc.perform(
                            put("/api/v1/staff/profiles/1/self-declared")
                                    .with(bearer("staff1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"field\":\"SUMMARY\",\"value\":\"Mới\",\"reason\":\""
                                                    + "a".repeat(501)
                                                    + "\"}"))
                    .andExpect(status().isBadRequest());
            // Verified-score and non-self-declared field attempts -> 400.
            for (String field :
                    new String[] {
                        "VERIFIED_SCORE", "verifiedScore", "EMAIL", "CLASS_CODE", "PROGRAM"
                    }) {
                mvc.perform(
                                put("/api/v1/staff/profiles/1/self-declared")
                                        .with(bearer("staff1"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"field\":\""
                                                        + field
                                                        + "\",\"value\":\"1\",\"reason\":\"kiểm tra\"}"))
                        .andExpect(status().isBadRequest());
            }
            // HEADLINE > 200 chars -> 400 (schema guard against VARCHAR(200) truncation/500).
            mvc.perform(
                            put("/api/v1/staff/profiles/1/self-declared")
                                    .with(bearer("staff1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"field\":\"HEADLINE\",\"value\":\""
                                                    + "h".repeat(201)
                                                    + "\",\"reason\":\"kiểm tra độ dài\"}"))
                    .andExpect(status().isBadRequest());
            // Valid HEADLINE edit -> 200.
            mvc.perform(
                            put("/api/v1/staff/profiles/1/self-declared")
                                    .with(bearer("staff1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"field\":\"HEADLINE\",\"value\":\"Java Backend Fresher\","
                                                    + "\"reason\":\"Chuẩn hoá tiêu đề\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.headline").value("Java Backend Fresher"))
                    .andExpect(jsonPath("$.edits[0].field").value("HEADLINE"))
                    .andExpect(jsonPath("$.edits[0].newValue").value("Java Backend Fresher"));

            // Valid SUMMARY edit -> 200.
            mvc.perform(
                            put("/api/v1/staff/profiles/1/self-declared")
                                    .with(bearer("staff1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"field\":\"SUMMARY\",\"value\":\"Đã sửa bởi cán bộ\","
                                                    + "\"reason\":\"Giới thiệu còn chung chung\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.summary").value("Đã sửa bởi cán bộ"))
                    .andExpect(jsonPath("$.edits[0].field").value("SUMMARY"))
                    .andExpect(jsonPath("$.edits[0].oldValue").value(oldSummary))
                    .andExpect(jsonPath("$.edits[0].newValue").value("Đã sửa bởi cán bộ"))
                    .andExpect(jsonPath("$.edits[0].reason").value("Giới thiệu còn chung chung"))
                    .andExpect(jsonPath("$.edits[0].staffId").value(7));

            // SELF_SKILL validation bounds and scale(2, HALF_UP) + verifiedScore preservation.
            Integer javaSkillId =
                    jdbc.queryForObject("SELECT id FROM skills WHERE code = 'JAVA'", Integer.class);
            BigDecimal verifiedBefore =
                    jdbc.queryForObject(
                            "SELECT verified_score FROM skill_scores WHERE user_id = 1 AND skill_id = ?",
                            BigDecimal.class,
                            javaSkillId);
            Integer verifiedEvidencesBefore =
                    jdbc.queryForObject(
                            "SELECT COUNT(*) FROM skill_evidences WHERE user_id = 1 AND skill_id = ? AND verified = TRUE",
                            Integer.class,
                            javaSkillId);
            BigDecimal originalSelfScore =
                    jdbc.queryForObject(
                            "SELECT self_score FROM skill_scores WHERE user_id = 1 AND skill_id = ?",
                            BigDecimal.class,
                            javaSkillId);
            try {
                for (String badScore : new String[] {"-0.01", "100.01", "abc", "  "}) {
                    mvc.perform(
                                    put("/api/v1/staff/profiles/1/self-declared")
                                            .with(bearer("staff1"))
                                            .contentType(MediaType.APPLICATION_JSON)
                                            .content(
                                                    "{\"field\":\"SELF_SKILL\",\"skillId\":"
                                                            + javaSkillId
                                                            + ",\"value\":\""
                                                            + badScore
                                                            + "\",\"reason\":\"kiểm tra\"}"))
                            .andExpect(status().isBadRequest());
                }
                mvc.perform(
                                put("/api/v1/staff/profiles/1/self-declared")
                                        .with(bearer("staff1"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"field\":\"SELF_SKILL\",\"skillId\":999999,\"value\":\"70\",\"reason\":\"kiểm tra\"}"))
                        .andExpect(status().isBadRequest());

                mvc.perform(
                                put("/api/v1/staff/profiles/1/self-declared")
                                        .with(bearer("staff1"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"field\":\"SELF_SKILL\",\"skillId\":"
                                                        + javaSkillId
                                                        + ",\"value\":\"85.5\",\"reason\":\"Điều chỉnh mức tự đánh giá\"}"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.edits[0].field").value("SELF_SKILL"))
                        .andExpect(jsonPath("$.edits[0].newValue").value("85.50"));

                assertEquals(
                        verifiedBefore,
                        jdbc.queryForObject(
                                "SELECT verified_score FROM skill_scores WHERE user_id = 1 AND skill_id = ?",
                                BigDecimal.class,
                                javaSkillId));
                assertEquals(
                        verifiedEvidencesBefore,
                        jdbc.queryForObject(
                                "SELECT COUNT(*) FROM skill_evidences WHERE user_id = 1 AND skill_id = ? AND verified = TRUE",
                                Integer.class,
                                javaSkillId));
                assertEquals(
                        new BigDecimal("85.50"),
                        jdbc.queryForObject(
                                "SELECT self_score FROM skill_scores WHERE user_id = 1 AND skill_id = ?",
                                BigDecimal.class,
                                javaSkillId));
            } finally {
                if (originalSelfScore != null) {
                    jdbc.update(
                            "UPDATE skill_evidences SET score = ? WHERE user_id = 1 AND skill_id = ? AND source = 'SELF'",
                            originalSelfScore,
                            javaSkillId);
                    jdbc.update(
                            "UPDATE skill_scores SET self_score = ? WHERE user_id = 1 AND skill_id = ?",
                            originalSelfScore,
                            javaSkillId);
                }
            }

            Integer edits =
                    jdbc.queryForObject(
                            "SELECT COUNT(*) FROM profile_edits WHERE user_id = 1", Integer.class);
            assertEquals(3, edits);
        }

        @Test
        void roleBoundariesForbidOtherRolesAndHr1MustChangePassword() throws Exception {
            for (String actor : new String[] {"candidate1", "hr1", "hr2", "mentor1", "admin1"}) {
                mvc.perform(get("/api/v1/staff/profile-reviews").with(bearer(actor)))
                        .andExpect(status().isForbidden());
                mvc.perform(get("/api/v1/staff/profiles/1/preview").with(bearer(actor)))
                        .andExpect(status().isForbidden());
                mvc.perform(
                                put("/api/v1/staff/profiles/1/self-declared")
                                        .with(bearer(actor))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"field\":\"SUMMARY\",\"value\":\"x\","
                                                        + "\"reason\":\"y\"}"))
                        .andExpect(status().isForbidden());
            }
            mvc.perform(get("/api/v1/staff/profile-reviews")).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/v1/staff/profiles/1/preview"))
                    .andExpect(status().isUnauthorized());
            mvc.perform(
                            MockMvcRequestBuilders.get("/api/v1/staff/profiles/999999/preview")
                                    .with(bearer("staff1")))
                    .andExpect(status().isNotFound());
        }
    }

    @Nested
    @DisplayName("Flyway V53 & V54 Migration, Baseline Upgrade (V51/V52 -> V53/V54) & Constraints")
    class MigrationLifecycleAndConstraintsTests {

        private DataSource createDataSource(PostgreSQLContainer db) {
            return new DriverManagerDataSource(db.getJdbcUrl(), db.getUsername(), db.getPassword());
        }

        private void executeMigrationScriptDirectly(DataSource dataSource, String classpath)
                throws SQLException {
            EncodedResource resource =
                    new EncodedResource(new ClassPathResource(classpath), StandardCharsets.UTF_8);
            try (Connection connection = dataSource.getConnection()) {
                ScriptUtils.executeSqlScript(
                        connection,
                        resource,
                        false,
                        false,
                        ScriptUtils.DEFAULT_COMMENT_PREFIX,
                        ScriptUtils.EOF_STATEMENT_SEPARATOR,
                        ScriptUtils.DEFAULT_BLOCK_COMMENT_START_DELIMITER,
                        ScriptUtils.DEFAULT_BLOCK_COMMENT_END_DELIMITER);
            }
        }

        @Test
        @DisplayName(
                "Prod clean DB applies 24 migrations including V53 and V55 with 0 profile_edits rows")
        void testProdCleanDbAppliesV53WithZeroRows() {
            try (PostgreSQLContainer db = new PostgreSQLContainer(POSTGRES_IMAGE)) {
                db.start();
                DataSource dataSource = createDataSource(db);
                Flyway flyway =
                        Flyway.configure()
                                .dataSource(dataSource)
                                .locations("classpath:db/migration")
                                .outOfOrder(false)
                                .validateOnMigrate(true)
                                .load();
                assertEquals(41, flyway.migrate().migrationsExecuted);

                JdbcTemplate jdbc = new JdbcTemplate(dataSource);
                assertEquals(
                        0,
                        jdbc.queryForObject("SELECT count(*) FROM profile_edits", Integer.class));
                assertFalse(
                        Boolean.TRUE.equals(
                                jdbc.queryForObject(
                                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '54')",
                                        Boolean.class)));
            }
        }

        @Test
        @DisplayName(
                "Dev clean DB applies 44 migrations, preserves V50 visibility and 9 users, and seeds 1 edit")
        void testDevCleanDbAppliesV53AndV54PreservingV50Visibility() {
            try (PostgreSQLContainer db = new PostgreSQLContainer(POSTGRES_IMAGE)) {
                db.start();
                DataSource dataSource = createDataSource(db);
                Flyway flyway =
                        Flyway.configure()
                                .dataSource(dataSource)
                                .locations("classpath:db/migration", "classpath:db/migration-dev")
                                .outOfOrder(false)
                                .validateOnMigrate(true)
                                .load();
                assertEquals(73, flyway.migrate().migrationsExecuted);

                JdbcTemplate jdbc = new JdbcTemplate(dataSource);
                assertEquals(9, jdbc.queryForObject("SELECT count(*) FROM users", Integer.class));
                assertEquals(
                        1,
                        jdbc.queryForObject("SELECT count(*) FROM profile_edits", Integer.class));
                assertEquals(
                        "PRIVATE",
                        jdbc.queryForObject(
                                "SELECT visibility FROM candidate_profiles WHERE user_id = 1",
                                String.class));
                assertEquals(
                        "PUBLIC",
                        jdbc.queryForObject(
                                "SELECT visibility FROM candidate_profiles WHERE user_id = 2",
                                String.class));
                assertEquals(
                        "REJECTED",
                        jdbc.queryForObject(
                                "SELECT visibility FROM candidate_profiles WHERE user_id = 3",
                                String.class));

                Long nextId =
                        jdbc.queryForObject(
                                "INSERT INTO profile_edits (user_id, field, old_value, new_value, reason, staff_id)"
                                        + " VALUES (1, 'HEADLINE', 'A', 'B', 'Kiểm tra sequence', 7) RETURNING id",
                                Long.class);
                assertNotNull(nextId);
                assertTrue(nextId >= 2L, "profile_edits_id_seq must advance past 1");

                // Zero cross-module foreign keys and expected CHECK constraints/indexes.
                List<Map<String, Object>> fks =
                        jdbc.queryForList(
                                "SELECT constraint_name FROM information_schema.table_constraints"
                                        + " WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public'"
                                        + " AND table_name = 'profile_edits'");
                assertTrue(fks.isEmpty(), "profile_edits must have zero cross-module FKs");

                assertThrows(
                        DataIntegrityViolationException.class,
                        () ->
                                jdbc.update(
                                        "INSERT INTO profile_edits (user_id, field, old_value, new_value, reason, staff_id)"
                                                + " VALUES (1, 'VERIFIED_SCORE', '80', '90', 'Cấm', 7)"));
                assertThrows(
                        DataIntegrityViolationException.class,
                        () ->
                                jdbc.update(
                                        "INSERT INTO profile_edits (user_id, field, old_value, new_value, reason, staff_id)"
                                                + " VALUES (1, 'HEADLINE', 'A', 'B', '   ', 7)"));

                List<String> editIndexes =
                        jdbc.queryForList(
                                "SELECT indexname FROM pg_indexes WHERE tablename = 'profile_edits'",
                                String.class);
                assertTrue(editIndexes.contains("idx_profile_edits_user_id_created_at"));

                List<String> profileIndexes =
                        jdbc.queryForList(
                                "SELECT indexname FROM pg_indexes WHERE tablename = 'candidate_profiles'",
                                String.class);
                assertTrue(profileIndexes.contains("idx_candidate_profiles_class_code"));
                assertTrue(profileIndexes.contains("idx_candidate_profiles_course_name"));
            }
        }

        @Test
        @DisplayName(
                "Upgrades sequentially from V51/V52 baseline to V53/V54 with outOfOrder=false and idempotent direct SQL rerun")
        void testSequentialUpgradeFromV51V52AndDirectSqlIdempotency() throws SQLException {
            try (PostgreSQLContainer prodDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
                prodDb.start();
                DataSource prodDataSource = createDataSource(prodDb);
                Flyway.configure()
                        .dataSource(prodDataSource)
                        .locations("classpath:db/migration")
                        .outOfOrder(false)
                        .target("51")
                        .validateOnMigrate(true)
                        .load()
                        .migrate();
                Flyway prodUpgrade =
                        Flyway.configure()
                                .dataSource(prodDataSource)
                                .locations("classpath:db/migration")
                                .outOfOrder(false)
                                .validateOnMigrate(true)
                                .load();
                assertEquals(22, prodUpgrade.migrate().migrationsExecuted);
                prodUpgrade.validate();
            }

            try (PostgreSQLContainer devDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
                devDb.start();
                DataSource devDataSource = createDataSource(devDb);
                Flyway.configure()
                        .dataSource(devDataSource)
                        .locations("classpath:db/migration", "classpath:db/migration-dev")
                        .outOfOrder(false)
                        .target("52")
                        .validateOnMigrate(true)
                        .load()
                        .migrate();
                Flyway devUpgrade =
                        Flyway.configure()
                                .dataSource(devDataSource)
                                .locations("classpath:db/migration", "classpath:db/migration-dev")
                                .outOfOrder(false)
                                .validateOnMigrate(true)
                                .load();
                assertEquals(39, devUpgrade.migrate().migrationsExecuted);
                devUpgrade.validate();

                JdbcTemplate jdbc = new JdbcTemplate(devDataSource);
                executeMigrationScriptDirectly(
                        devDataSource, "db/migration/V53__staff_profile_edits_hs06.sql");
                executeMigrationScriptDirectly(
                        devDataSource, "db/migration-dev/V54__dev_staff_profile_review_seed.sql");

                devUpgrade.validate();
                assertEquals(0, devUpgrade.migrate().migrationsExecuted);
                assertEquals(
                        1,
                        jdbc.queryForObject("SELECT count(*) FROM profile_edits", Integer.class));
                Long nextId =
                        jdbc.queryForObject(
                                "INSERT INTO profile_edits (user_id, field, old_value, new_value, reason, staff_id)"
                                        + " VALUES (1, 'SUMMARY', 'A', 'B', 'Sau chạy lại', 7) RETURNING id",
                                Long.class);
                assertEquals(Long.valueOf(2L), nextId);
            }
        }
    }
}
