package com.rikkei.jobs.admin;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.candidate.service.SkillRecomputeService;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * NT-12: ADMIN governance (skills, score weights, evaluation templates, audit logs, data reports).
 * Each test creates its own rows with NT12 markers and cleans them up so the shared dev-seed
 * database stays deterministic regardless of method order.
 */
@SpringBootTest(properties = {"app.sync.on-open-enabled=false", "app.sync.nightly-cron=-"})
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("Admin governance NT-12 integration tests")
class AdminGovernanceIntegrationTest {

    private static final long CANDIDATE_ONE = 1L;
    private static final long CANDIDATE_TWO = 2L;
    private static final long HR_USER = 5L;
    private static final long STAFF_USER = 7L;
    private static final long ADMIN_USER = 8L;
    private static final String NEW_SKILL_CODE = "NT12_NEW";

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private SkillRecomputeService skillRecomputeService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        // Deterministic score-weight baseline (DG-03 seed values) for every test.
        jdbcTemplate.update(
                "UPDATE score_weights SET weight = CASE source "
                        + "WHEN 'LMS' THEN 30 WHEN 'EXAM' THEN 20 "
                        + "WHEN 'INTERNSHIP' THEN 25 WHEN 'MENTOR' THEN 25 END");
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.update("DELETE FROM change_logs WHERE reason LIKE 'NT12-%'");
        jdbcTemplate.update("DELETE FROM data_reports WHERE content LIKE 'NT12-%'");
        jdbcTemplate.update("DELETE FROM evaluation_templates WHERE name LIKE 'NT12-%'");
        Integer newSkillId =
                jdbcTemplate
                        .queryForList(
                                "SELECT id FROM skills WHERE code = ?",
                                Integer.class,
                                NEW_SKILL_CODE)
                        .stream()
                        .findFirst()
                        .orElse(null);
        if (newSkillId != null) {
            jdbcTemplate.update("DELETE FROM skill_evidences WHERE skill_id = ?", newSkillId);
            jdbcTemplate.update("DELETE FROM skill_scores WHERE skill_id = ?", newSkillId);
            jdbcTemplate.update("DELETE FROM skills WHERE id = ?", newSkillId);
        }
        jdbcTemplate.update("UPDATE skills SET active = true WHERE code = 'JAVA'");
        jdbcTemplate.update(
                "UPDATE candidate_profiles SET headline = 'Lập trình viên Backend' WHERE user_id = 1");
    }

    private String bearer(long userId) {
        User user = userRepository.findById(userId).orElseThrow();
        return "Bearer " + jwtService.generateToken(user);
    }

    private int skillIdByCode(String code) {
        return jdbcTemplate.queryForObject(
                "SELECT id FROM skills WHERE code = ?", Integer.class, code);
    }

    private long firstEvidenceIdOf(long userId) {
        return jdbcTemplate.queryForObject(
                "SELECT id FROM skill_evidences WHERE user_id = ? ORDER BY id LIMIT 1",
                Long.class,
                userId);
    }

    private String skillPayload(String code) {
        return """
                {"code":"%s","nameVi":"Kỹ năng NT12","nameEn":"NT12 Skill","skillGroup":"GENERAL","scale":"0-100","description":"mẫu NT12"}
                """
                .formatted(code)
                .trim();
    }

    @Test
    @DisplayName(
            "NT-12 ADMIN creates a skill that appears in the public catalogue; duplicate code 409")
    void adminCreatesSkillVisibleInCatalogue() throws Exception {
        mockMvc.perform(
                        post("/api/v1/admin/skills")
                                .header("Authorization", bearer(ADMIN_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(skillPayload(NEW_SKILL_CODE)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value(NEW_SKILL_CODE))
                .andExpect(jsonPath("$.active").value(true));

        mockMvc.perform(get("/api/v1/skills").header("Authorization", bearer(ADMIN_USER)))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$[?(@.code == '" + NEW_SKILL_CODE + "')].name")
                                .value("Kỹ năng NT12"));

        mockMvc.perform(
                        post("/api/v1/admin/skills")
                                .header("Authorization", bearer(ADMIN_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(skillPayload(NEW_SKILL_CODE)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    @Test
    @DisplayName(
            "NT-12 evidenced skill cannot be hard-deleted, only deactivated; old data stays intact")
    void evidencedSkillDeactivateOnly() throws Exception {
        int javaId = skillIdByCode("JAVA");
        Integer evidencesBefore =
                jdbcTemplate.queryForObject(
                        "SELECT count(*) FROM skill_evidences WHERE skill_id = ?",
                        Integer.class,
                        javaId);
        assertTrue(evidencesBefore != null && evidencesBefore > 0, "JAVA seed must have evidences");

        mockMvc.perform(
                        delete("/api/v1/admin/skills/" + javaId)
                                .header("Authorization", bearer(ADMIN_USER)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SKILL_IN_USE"));

        mockMvc.perform(
                        patch("/api/v1/admin/skills/" + javaId + "/active")
                                .header("Authorization", bearer(ADMIN_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"active\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        // Public catalogue hides the inactive skill, internal data is untouched.
        mockMvc.perform(get("/api/v1/skills").header("Authorization", bearer(ADMIN_USER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.code == 'JAVA')]").isEmpty());
        assertEquals(
                evidencesBefore,
                jdbcTemplate.queryForObject(
                        "SELECT count(*) FROM skill_evidences WHERE skill_id = ?",
                        Integer.class,
                        javaId));
    }

    @Test
    @DisplayName("NT-12 unused skill can be hard-deleted")
    void unusedSkillHardDelete() throws Exception {
        String result =
                mockMvc.perform(
                                post("/api/v1/admin/skills")
                                        .header("Authorization", bearer(ADMIN_USER))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(skillPayload(NEW_SKILL_CODE)))
                        .andExpect(status().isCreated())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        long skillId = ((Number) com.jayway.jsonpath.JsonPath.read(result, "$.id")).longValue();

        mockMvc.perform(
                        delete("/api/v1/admin/skills/" + skillId)
                                .header("Authorization", bearer(ADMIN_USER)))
                .andExpect(status().isNoContent());
        assertEquals(
                0,
                jdbcTemplate
                        .queryForObject(
                                "SELECT count(*) FROM skills WHERE code = ?",
                                Integer.class,
                                NEW_SKILL_CODE)
                        .intValue());
    }

    @Test
    @DisplayName("NT-12 score weights must total 100")
    void scoreWeightsTotalMustBe100() throws Exception {
        mockMvc.perform(
                        get("/api/v1/admin/score-weights")
                                .header("Authorization", bearer(ADMIN_USER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(4))
                .andExpect(jsonPath("$[0].source").value("LMS"));

        mockMvc.perform(
                        put("/api/v1/admin/score-weights")
                                .header("Authorization", bearer(ADMIN_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"weights\":[{\"source\":\"LMS\",\"weight\":30},"
                                                + "{\"source\":\"EXAM\",\"weight\":20},"
                                                + "{\"source\":\"INTERNSHIP\",\"weight\":25},"
                                                + "{\"source\":\"MENTOR\",\"weight\":24}]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        put("/api/v1/admin/score-weights")
                                .header("Authorization", bearer(ADMIN_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"weights\":[{\"source\":\"LMS\",\"weight\":40},"
                                                + "{\"source\":\"EXAM\",\"weight\":10},"
                                                + "{\"source\":\"INTERNSHIP\",\"weight\":25},"
                                                + "{\"source\":\"MENTOR\",\"weight\":25}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].weight").value(40));
    }

    @Test
    @DisplayName("NT-12 ADMIN CRUD evaluation templates with criteria")
    void adminTemplateCrud() throws Exception {
        int javaId = skillIdByCode("JAVA");
        String created =
                mockMvc.perform(
                                post("/api/v1/admin/evaluation-templates")
                                        .header("Authorization", bearer(ADMIN_USER))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"name\":\"NT12-template\",\"position\":\"JAVA_BACKEND_FRESHER\","
                                                        + "\"context\":\"INTERNSHIP\",\"active\":true,"
                                                        + "\"criteria\":[{\"skillId\":"
                                                        + javaId
                                                        + ",\"description\":\"Đánh giá Java NT12\",\"weight\":40}]}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.name").value("NT12-template"))
                        .andExpect(jsonPath("$.criteria.length()").value(1))
                        .andExpect(jsonPath("$.criteria[0].skillId").value((long) javaId))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        long templateId = ((Number) com.jayway.jsonpath.JsonPath.read(created, "$.id")).longValue();

        mockMvc.perform(
                        put("/api/v1/admin/evaluation-templates/" + templateId)
                                .header("Authorization", bearer(ADMIN_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"name\":\"NT12-template-v2\",\"position\":\"JAVA_BACKEND_FRESHER\","
                                                + "\"context\":\"INTERNSHIP\",\"active\":true,"
                                                + "\"criteria\":[{\"skillId\":"
                                                + javaId
                                                + ",\"description\":\"Đánh giá Java v2\",\"weight\":55}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("NT12-template-v2"))
                .andExpect(jsonPath("$.criteria[0].weight").value(55));

        mockMvc.perform(
                        delete("/api/v1/admin/evaluation-templates/" + templateId)
                                .header("Authorization", bearer(ADMIN_USER)))
                .andExpect(status().isNoContent());
        assertEquals(
                0,
                jdbcTemplate
                        .queryForObject(
                                "SELECT count(*) FROM evaluation_templates WHERE id = ?",
                                Integer.class,
                                templateId)
                        .intValue());
    }

    @Test
    @DisplayName(
            "NT-12 evidence/profile edits require reason and write change_logs with old/new values")
    void adminEditsRequireReasonAndLog() throws Exception {
        long evidenceId = firstEvidenceIdOf(CANDIDATE_ONE);
        java.math.BigDecimal originalScore =
                jdbcTemplate.queryForObject(
                        "SELECT score FROM skill_evidences WHERE id = ?",
                        java.math.BigDecimal.class,
                        evidenceId);
        try {
            mockMvc.perform(
                            put("/api/v1/admin/evidences/" + evidenceId)
                                    .header("Authorization", bearer(ADMIN_USER))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"score\":99}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

            mockMvc.perform(
                            put("/api/v1/admin/profiles/1")
                                    .header("Authorization", bearer(ADMIN_USER))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"headline\":\"Headline NT12\"}"))
                    .andExpect(status().isBadRequest());

            mockMvc.perform(
                            put("/api/v1/admin/evidences/" + evidenceId)
                                    .header("Authorization", bearer(ADMIN_USER))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"score\":99,\"reason\":\"NT12-sửa điểm kiểm chứng\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.score").value(99));

            assertEquals(
                    1,
                    jdbcTemplate
                            .queryForObject(
                                    "SELECT count(*) FROM change_logs WHERE entity = 'EVIDENCE' AND entity_id = ?"
                                            + " AND field = 'score' AND new_value LIKE '%99%' AND reason LIKE 'NT12-%'",
                                    Integer.class, evidenceId)
                            .intValue());

            mockMvc.perform(
                            put("/api/v1/admin/profiles/1")
                                    .header("Authorization", bearer(ADMIN_USER))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"headline\":\"Headline NT12\",\"reason\":\"NT12-cập nhật headline\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.headline").value("Headline NT12"));

            mockMvc.perform(
                            get("/api/v1/admin/change-logs?entity=PROFILE")
                                    .header("Authorization", bearer(ADMIN_USER)))
                    .andExpect(status().isOk())
                    .andExpect(
                            jsonPath("$.totalItems")
                                    .value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));
        } finally {
            jdbcTemplate.update(
                    "UPDATE skill_evidences SET score = ? WHERE id = ?", originalScore, evidenceId);
        }
    }

    @Test
    @DisplayName(
            "NT-12 candidate reports wrong evidence; admin resolves; candidate sees the result")
    void dataReportLifecycle() throws Exception {
        long ownEvidence = firstEvidenceIdOf(CANDIDATE_ONE);
        long foreignEvidence = firstEvidenceIdOf(CANDIDATE_TWO);

        mockMvc.perform(
                        post("/api/v1/me/data-reports")
                                .header("Authorization", bearer(CANDIDATE_ONE))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"evidenceId\":"
                                                + foreignEvidence
                                                + ",\"content\":\"NT12-báo bằng chứng người khác\"}"))
                .andExpect(status().isNotFound());

        String created =
                mockMvc.perform(
                                post("/api/v1/me/data-reports")
                                        .header("Authorization", bearer(CANDIDATE_ONE))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"evidenceId\":"
                                                        + ownEvidence
                                                        + ",\"content\":\"NT12-điểm không đúng\"}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.status").value("OPEN"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        long reportId = ((Number) com.jayway.jsonpath.JsonPath.read(created, "$.id")).longValue();

        mockMvc.perform(
                        get("/api/v1/admin/data-reports?status=OPEN")
                                .header("Authorization", bearer(ADMIN_USER)))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.items[?(@.id == " + reportId + ")].content")
                                .value("NT12-điểm không đúng"));

        mockMvc.perform(
                        put("/api/v1/admin/data-reports/" + reportId)
                                .header("Authorization", bearer(ADMIN_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"status\":\"RESOLVED\",\"resolution\":\"NT12-đã xác minh và sửa\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RESOLVED"))
                .andExpect(jsonPath("$.resolution").value("NT12-đã xác minh và sửa"))
                .andExpect(jsonPath("$.resolvedBy").value(ADMIN_USER));

        mockMvc.perform(
                        put("/api/v1/admin/data-reports/" + reportId)
                                .header("Authorization", bearer(ADMIN_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"status\":\"REJECTED\",\"resolution\":\"NT12-xử lý lại\"}"))
                .andExpect(status().isConflict());

        mockMvc.perform(
                        get("/api/v1/me/data-reports")
                                .header("Authorization", bearer(CANDIDATE_ONE)))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.items[?(@.id == " + reportId + ")].status").value("RESOLVED"))
                .andExpect(
                        jsonPath("$.items[?(@.id == " + reportId + ")].resolution")
                                .value("NT12-đã xác minh và sửa"));
    }

    @Test
    @DisplayName("NT-12 non-ADMIN tokens get 403 on /admin/*, anonymous gets 401")
    void adminEndpointsRbac() throws Exception {
        for (long userId : new long[] {CANDIDATE_ONE, HR_USER, STAFF_USER}) {
            mockMvc.perform(get("/api/v1/admin/skills").header("Authorization", bearer(userId)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(
                            get("/api/v1/admin/score-weights")
                                    .header("Authorization", bearer(userId)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(
                            get("/api/v1/admin/data-reports")
                                    .header("Authorization", bearer(userId)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(
                            get("/api/v1/admin/change-logs")
                                    .header("Authorization", bearer(userId)))
                    .andExpect(status().isForbidden());
            mockMvc.perform(
                            get("/api/v1/admin/evaluation-templates")
                                    .header("Authorization", bearer(userId)))
                    .andExpect(status().isForbidden());
        }
        mockMvc.perform(get("/api/v1/admin/skills")).andExpect(status().isUnauthorized());
        mockMvc.perform(
                        post("/api/v1/me/data-reports")
                                .header("Authorization", bearer(STAFF_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"evidenceId\":1,\"content\":\"x\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("NT-12 an ADMIN-corrected external evidence survives recompute without duplicates")
    void adminEvidenceCorrectionSurvivesRecompute() throws Exception {
        long userId = 990012L;
        mockMvc.perform(
                        post("/api/v1/admin/skills")
                                .header("Authorization", bearer(ADMIN_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(skillPayload(NEW_SKILL_CODE)))
                .andExpect(status().isCreated());
        int skillId = skillIdByCode(NEW_SKILL_CODE);
        try {
            jdbcTemplate.update(
                    "INSERT INTO external_records (user_id, source, source_code, title, score,"
                            + " recorded_at, source_key, payload, synced_at) VALUES (?, 'LMS',"
                            + " 'NT12-SRC', 'NT12 record', 50, NOW(), 'NT12-KEY', '{}'::jsonb, NOW())",
                    userId);
            jdbcTemplate.update(
                    "INSERT INTO skill_mappings (source, source_code, skill_id, weight)"
                            + " VALUES ('LMS', 'NT12-SRC', ?, 0.500)",
                    skillId);

            // A referenced skill cannot be hard-deleted even before any evidence exists.
            mockMvc.perform(
                            delete("/api/v1/admin/skills/" + skillId)
                                    .header("Authorization", bearer(ADMIN_USER)))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("SKILL_IN_USE"));

            skillRecomputeService.recomputeSkills(userId);
            long evidenceId = firstEvidenceIdOf(userId);
            // Recompute keeps the id, so data reports keep pointing at the same evidence.
            skillRecomputeService.recomputeSkills(userId);
            assertEquals(evidenceId, firstEvidenceIdOf(userId));

            mockMvc.perform(
                            put("/api/v1/admin/evidences/" + evidenceId)
                                    .header("Authorization", bearer(ADMIN_USER))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"title\":\"  \",\"reason\":\"NT12-blank\"}"))
                    .andExpect(status().isBadRequest());
            mockMvc.perform(
                            put("/api/v1/admin/evidences/" + evidenceId)
                                    .header("Authorization", bearer(ADMIN_USER))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"score\":91,\"reason\":\"NT12-fix\"}"))
                    .andExpect(status().isOk());
            skillRecomputeService.recomputeSkills(userId);
            assertEvidence(userId, evidenceId, "91.00", true);

            mockMvc.perform(
                            put("/api/v1/admin/evidences/" + evidenceId)
                                    .header("Authorization", bearer(ADMIN_USER))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"verified\":false,\"reason\":\"NT12-reject-proof\"}"))
                    .andExpect(status().isOk());
            skillRecomputeService.recomputeSkills(userId);
            assertEvidence(userId, evidenceId, "91.00", false);
        } finally {
            jdbcTemplate.update("DELETE FROM skill_evidences WHERE user_id = ?", userId);
            jdbcTemplate.update("DELETE FROM skill_scores WHERE user_id = ?", userId);
            jdbcTemplate.update("DELETE FROM external_records WHERE user_id = ?", userId);
            jdbcTemplate.update("DELETE FROM skill_mappings WHERE source_code = 'NT12-SRC'");
        }
    }

    private void assertEvidence(long userId, long id, String score, boolean verified) {
        var rows =
                jdbcTemplate.queryForList(
                        "SELECT id, score, verified FROM skill_evidences WHERE user_id = ?",
                        userId);
        assertEquals(1, rows.size());
        assertEquals(id, ((Number) rows.get(0).get("id")).longValue());
        assertEquals(score, rows.get(0).get("score").toString());
        assertEquals(verified, rows.get(0).get("verified"));
    }

    @Test
    @DisplayName("NT-12 a used template can be renamed or deactivated but not re-scored or deleted")
    void usedTemplateKeepsCriteria() throws Exception {
        long templateId =
                jdbcTemplate.queryForObject("SELECT min(template_id) FROM evaluations", Long.class);
        String url = "/api/v1/admin/evaluation-templates/" + templateId;
        String original =
                mockMvc.perform(get(url).header("Authorization", bearer(ADMIN_USER)))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        com.jayway.jsonpath.DocumentContext body = com.jayway.jsonpath.JsonPath.parse(original);
        body.set("$.active", false);
        String unchangedCriteria = body.jsonString();

        mockMvc.perform(
                        put(url).header("Authorization", bearer(ADMIN_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(unchangedCriteria))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        body.set("$.criteria[0].description", "NT12-changed");
        mockMvc.perform(
                        put(url).header("Authorization", bearer(ADMIN_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body.jsonString()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TEMPLATE_IN_USE"));
        mockMvc.perform(delete(url).header("Authorization", bearer(ADMIN_USER)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TEMPLATE_IN_USE"));

        body = com.jayway.jsonpath.JsonPath.parse(original);
        mockMvc.perform(
                        put(url).header("Authorization", bearer(ADMIN_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body.jsonString()))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("NT-12 a resolution longer than the audit reason column is rejected with 400")
    void tooLongResolutionIsRejected() throws Exception {
        mockMvc.perform(
                        put("/api/v1/admin/data-reports/1")
                                .header("Authorization", bearer(ADMIN_USER))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"status\":\"RESOLVED\",\"resolution\":\""
                                                + "x".repeat(501)
                                                + "\"}"))
                .andExpect(status().isBadRequest());
    }
}
