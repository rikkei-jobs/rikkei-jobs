package com.rikkei.jobs.common.security;

import static org.hamcrest.Matchers.notNullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.head;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.identity.MutableClock;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "app.public-api.rate-limit.enabled=true",
            "app.public-api.rate-limit.window-seconds=60",
            "app.public-api.rate-limit.max-requests-per-ip=3",
            "app.public-api.rate-limit.trust-proxy-headers=true",
            "app.public-api.rate-limit.trusted-proxies=172.28.0.0/16,127.0.0.1",
            "app.security.rate-limit.trust-proxy-headers=true",
            "app.security.rate-limit.trusted-proxies=127.0.0.1"
        })
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("Public Rate Limiting MockMvc Integration Tests (HTTP 429 + Proxy Isolation)")
class PublicRateLimitIntegrationTest {

    private static final Instant BASE_INSTANT = Instant.parse("2026-12-01T10:00:00Z");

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
    @Autowired private Clock clock;
    @Autowired private PublicRateLimitProperties properties;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        ((MutableClock) clock).setInstant(BASE_INSTANT);
    }

    @Test
    @DisplayName(
            "Trusted proxy honors distinct X-Real-IP buckets, blocks forged X-Forwarded-For bypass with 429 + Retry-After, and resets via Clock")
    void enforcesPerRealIpBucketBehindTrustedProxyAndResetsWithClock() throws Exception {
        assertEquals(120, new PublicRateLimitProperties().getMaxRequestsPerIp());
        assertEquals(60, new PublicRateLimitProperties().getWindowSeconds());

        String clientA = "203.0.113.10";
        for (int i = 1; i <= 3; i++) {
            mockMvc.perform(
                            get("/api/v1/public/jobs")
                                    .with(
                                            req -> {
                                                req.setRemoteAddr("172.28.0.5");
                                                return req;
                                            })
                                    .header("X-Real-IP", clientA)
                                    .header("X-Forwarded-For", "198.51.100." + i))
                    .andExpect(status().isOk());
        }

        // Request #4 for clientA with forged X-Forwarded-For MUST return 429 RATE_LIMITED +
        // Retry-After
        mockMvc.perform(
                        get("/api/v1/public/jobs/facets")
                                .with(
                                        req -> {
                                            req.setRemoteAddr("172.28.0.5");
                                            return req;
                                        })
                                .header("X-Real-IP", clientA)
                                .header("X-Forwarded-For", "198.51.100.99"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", notNullValue()))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(jsonPath("$.message").isNotEmpty());

        // Distinct clientB X-Real-IP is counted separately and succeeds
        mockMvc.perform(
                        get("/api/v1/public/jobs/1")
                                .with(
                                        req -> {
                                            req.setRemoteAddr("172.28.0.5");
                                            return req;
                                        })
                                .header("X-Real-IP", "203.0.113.20"))
                .andExpect(status().isOk());

        // Auth login rate limit remains completely independent (clientA can still hit /auth/login)
        for (int i = 1; i <= 4; i++) {
            mockMvc.perform(
                            post("/api/v1/auth/login")
                                    .with(
                                            req -> {
                                                req.setRemoteAddr("127.0.0.1");
                                                return req;
                                            })
                                    .header("X-Real-IP", clientA)
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"email\":\"rl_check@rikkeijobs.test\",\"password\":\"WrongPass\"}"))
                    .andExpect(status().isUnauthorized());
        }

        // Fast-forward past 60s window -> clientA is allowed again
        ((MutableClock) clock).fastForward(Duration.ofSeconds(61));
        mockMvc.perform(
                        get("/api/v1/public/jobs")
                                .with(
                                        req -> {
                                            req.setRemoteAddr("172.28.0.5");
                                            return req;
                                        })
                                .header("X-Real-IP", clientA))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Untrusted peer 10.0.0.5 cannot bypass public rate limit by rotating X-Real-IP")
    void untrustedPeerCannotSpoofXRealIp() throws Exception {
        for (int i = 1; i <= 3; i++) {
            mockMvc.perform(
                            get("/api/v1/public/jobs")
                                    .with(
                                            req -> {
                                                req.setRemoteAddr("10.0.0.5");
                                                return req;
                                            })
                                    .header("X-Real-IP", "198.51.100." + (10 + i)))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(
                        get("/api/v1/public/jobs")
                                .with(
                                        req -> {
                                            req.setRemoteAddr("10.0.0.5");
                                            return req;
                                        })
                                .header("X-Real-IP", "198.51.100.99"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", notNullValue()))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));

        assertEquals(3, properties.getMaxRequestsPerIp());
    }

    @Test
    @DisplayName(
            "HEAD requests consume the same per-IP bucket as GET and return 429 RATE_LIMITED + Retry-After when exceeded")
    void headRequestsShareIpBucketWithGetAndEnforce429RateLimit() throws Exception {
        String clientHead = "203.0.113.30";

        // 2 HEAD + 1 GET consume all 3 tokens of clientHead's bucket
        for (int i = 1; i <= 2; i++) {
            mockMvc.perform(
                            head("/api/v1/public/jobs")
                                    .with(
                                            req -> {
                                                req.setRemoteAddr("172.28.0.5");
                                                return req;
                                            })
                                    .header("X-Real-IP", clientHead))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(
                        get("/api/v1/public/jobs")
                                .with(
                                        req -> {
                                            req.setRemoteAddr("172.28.0.5");
                                            return req;
                                        })
                                .header("X-Real-IP", clientHead))
                .andExpect(status().isOk());

        // 4th request (HEAD) exceeds the shared bucket -> 429 RATE_LIMITED + Retry-After
        mockMvc.perform(
                        head("/api/v1/public/jobs")
                                .with(
                                        req -> {
                                            req.setRemoteAddr("172.28.0.5");
                                            return req;
                                        })
                                .header("X-Real-IP", clientHead))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", notNullValue()))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));

        // Subsequent GET for the same client IP is also blocked -> 429 RATE_LIMITED + Retry-After
        mockMvc.perform(
                        get("/api/v1/public/jobs")
                                .with(
                                        req -> {
                                            req.setRemoteAddr("172.28.0.5");
                                            return req;
                                        })
                                .header("X-Real-IP", clientHead))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", notNullValue()))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
    }
}
