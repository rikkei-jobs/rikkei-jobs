package com.rikkei.jobs.candidate;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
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

/** Real PostgreSQL/JWT coverage for the HS-06 staff review queue, preview and corrections. */
@SpringBootTest
@Testcontainers
@ActiveProfiles("dev")
class StaffProfileReviewIntegrationTest {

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
    @Autowired private UserRepository users;
    @Autowired private JwtService jwt;
    private MockMvc mvc;

    @BeforeEach
    void reset() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        // Deterministic queue: user 1 is PENDING (submitted earliest), user 3 is PENDING later.
        jdbc.update("DELETE FROM profile_edits WHERE user_id IN (1, 3)");
        jdbc.update("DELETE FROM profile_reviews WHERE user_id IN (1, 3)");
        jdbc.update(
                "UPDATE candidate_profiles SET visibility = 'PENDING', is_public = TRUE,"
                        + " consent_at = NOW() - INTERVAL '2 days' WHERE user_id = 1");
        jdbc.update(
                "UPDATE candidate_profiles SET visibility = 'PENDING', is_public = TRUE,"
                        + " consent_at = NOW() - INTERVAL '1 day' WHERE user_id = 3");
        // candidate3 keeps the distinct class so the queue filter assertion is unambiguous.
        jdbc.update("UPDATE candidate_profiles SET class_code = 'KS25-CNTT2' WHERE user_id = 3");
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
    void queueShowsPendingOldestFirstWithClassAndRejectionCount() throws Exception {
        jdbc.update(
                "INSERT INTO profile_reviews (user_id, action, reason, actor_id, created_at)"
                        + " VALUES (3, 'REJECT', 'Thiếu mô tả dự án', 7, NOW() - INTERVAL '12 hours')");
        mvc.perform(get("/api/v1/staff/profile-reviews?status=PENDING").with(bearer("staff1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items[0].userId").value(1))
                .andExpect(jsonPath("$.items[0].classCode").exists())
                .andExpect(jsonPath("$.items[1].userId").value(3))
                .andExpect(jsonPath("$.items[1].rejectedTimes").value(1))
                .andExpect(jsonPath("$.items[0].rejectedTimes").value(0));
        // Class filter narrows the queue; unknown class yields an empty page.
        mvc.perform(
                        get("/api/v1/staff/profile-reviews?classCode=KS25-CNTT1")
                                .with(bearer("staff1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));
        mvc.perform(
                        get("/api/v1/staff/profile-reviews?classCode=KHONG-TON-TAI")
                                .with(bearer("staff1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));
        mvc.perform(get("/api/v1/staff/profile-reviews?status=PUBLIC").with(bearer("staff1")))
                .andExpect(status().isBadRequest());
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
        assertTrue(!body.contains("candidate1@rikkeijobs.test"), "preview leaked email: " + body);
        assertTrue(!body.contains("0901234567"), "preview leaked phone: " + body);
        assertTrue(body.contains("classCode"), "preview missing classCode: " + body);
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
                        "SELECT summary FROM candidate_profiles WHERE user_id = 1", String.class);
        // Missing reason -> 400, nothing written.
        mvc.perform(
                        put("/api/v1/staff/profiles/1/self-declared")
                                .with(bearer("staff1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"field\":\"SUMMARY\",\"value\":\"Mới\"}"))
                .andExpect(status().isBadRequest());
        // Verified-score field attempts -> 400.
        for (String field :
                new String[] {"VERIFIED_SCORE", "verifiedScore", "EMAIL", "CLASS_CODE"}) {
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
        Integer edits =
                jdbc.queryForObject(
                        "SELECT COUNT(*) FROM profile_edits WHERE user_id = 1", Integer.class);
        assertEquals(1, edits);
    }

    @Test
    void roleBoundariesForbidHrAndCandidate() throws Exception {
        for (String actor : new String[] {"candidate1", "hr2", "mentor1", "admin1"}) {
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
        mvc.perform(
                        MockMvcRequestBuilders.get("/api/v1/staff/profiles/999999/preview")
                                .with(bearer("staff1")))
                .andExpect(status().isNotFound());
    }
}
