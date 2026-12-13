package com.rikkei.jobs.candidate;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.exception.ExternalUnavailableException;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * HS-02 profile rows created without LMS data (PUT before the first GET, LMS down at bootstrap)
 * must pick the LMS-owned fields up on a later read, without overwriting the candidate's edits.
 */
@SpringBootTest(properties = {"app.sync.on-open-enabled=false", "app.sync.nightly-cron=-"})
@Testcontainers
@ActiveProfiles("dev")
class CandidateProfileLmsRefetchIntegrationTest {

    private static final String LMS_BODY =
            "{\"fullName\":\"Nguyễn Văn An\",\"email\":\"candidate1@rikkeijobs.test\","
                    + "\"program\":\"Kỹ sư phần mềm\",\"classCode\":\"KS25-CNTT1\","
                    + "\"courseName\":\"K25\"}";

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @MockitoBean private ExternalApiClient externalApiClient;

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository users;
    @Autowired private JwtService jwt;
    @Autowired private JdbcTemplate jdbc;

    private MockMvc mvc;
    private Long userId;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        userId = users.findByEmail("candidate1@rikkeijobs.test").orElseThrow().getId();
        jdbc.update(
                "UPDATE candidate_profiles SET program = NULL, class_code = NULL,"
                        + " course_name = NULL, full_name = 'Tên tự sửa', email = NULL"
                        + " WHERE user_id = ?",
                userId);
        clearInvocations(externalApiClient);
    }

    private RequestPostProcessor candidate() {
        String token =
                jwt.generateToken(users.findByEmail("candidate1@rikkeijobs.test").orElseThrow());
        return request -> {
            request.addHeader("Authorization", "Bearer " + token);
            return request;
        };
    }

    @Test
    @DisplayName("Read refills empty program/class/course from the LMS and keeps the edited name")
    void readRefillsMissingLmsFieldsOnce() throws Exception {
        when(externalApiClient.getStudentProfile(anyString())).thenReturn(LMS_BODY);

        mvc.perform(get("/api/v1/profiles/me").with(candidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.program").value("Kỹ sư phần mềm"))
                .andExpect(jsonPath("$.classCode").value("KS25-CNTT1"))
                .andExpect(jsonPath("$.courseName").value("K25"))
                .andExpect(jsonPath("$.fullName").value("Tên tự sửa"))
                .andExpect(jsonPath("$.email").value("candidate1@rikkeijobs.test"));

        mvc.perform(get("/api/v1/profiles/me").with(candidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.program").value("Kỹ sư phần mềm"));

        verify(externalApiClient, times(1)).getStudentProfile(anyString());
    }

    @Test
    @DisplayName("Read still answers 200 with empty LMS fields while the LMS is unreachable")
    void readSurvivesUnreachableLms() throws Exception {
        when(externalApiClient.getStudentProfile(anyString()))
                .thenThrow(new ExternalUnavailableException("down"));

        mvc.perform(get("/api/v1/profiles/me").with(candidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.program").value(nullValue()))
                .andExpect(jsonPath("$.fullName").value("Tên tự sửa"));

        verify(externalApiClient, times(1)).getStudentProfile(anyString());
    }

    @Test
    @DisplayName("A complete profile never calls the LMS on read")
    void completeProfileDoesNotCallLms() throws Exception {
        jdbc.update(
                "UPDATE candidate_profiles SET program = 'P', class_code = 'C', course_name = 'K'"
                        + " WHERE user_id = ?",
                userId);

        mvc.perform(get("/api/v1/profiles/me").with(candidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.program").value("P"));

        verify(externalApiClient, never()).getStudentProfile(anyString());
    }
}
