package com.rikkei.jobs.migration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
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
 * Validates strict separation between prod and dev profiles. - Prod profile: ONLY schema migrations
 * V1..V67 odd migrations applied, exactly 0 users seeded, /api/v1/test/** blocked. - Dev profile:
 * all 50 migrations (V1..V15, V17, V19, V21..V27, V31..V34, V47..V68) applied, exactly 9 users
 * seeded. - Mutation/negative test: verifies that seed data isolation holds and fails if inverted.
 */
public class ProfileSeparationIntegrationTest {

    @Nested
    @SpringBootTest(
            properties = {
                "CORS_ALLOWED_ORIGINS=http://localhost:3000",
                "EXTERNAL_BASE_URL=https://mock.example.com",
                "EXTERNAL_SERVICE_KEY=prod-secret-service-key-999",
                "JWT_SECRET=super-secure-production-jwt-secret-key-32-bytes-minimum!",
                "CLOUDINARY_CLOUD_NAME=prod-rikkei-cloud",
                "CLOUDINARY_API_KEY=prod-cloudinary-key-123",
                "CLOUDINARY_API_SECRET=prod-cloudinary-secret-xyz-987",
                "CLOUDINARY_API_BASE_URL=https://api.cloudinary.com/v1_1",
                "CLOUDINARY_DELIVERY_BASE_URL=https://res.cloudinary.com/prod-rikkei-cloud/image/upload",
                "APP_FRONTEND_URL=https://rikkeijobs.com",
                "APP_MAIL_FROM=no-reply@rikkeijobs.com",
                "APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true",
                "APP_SECURITY_RATE_LIMIT_TRUSTED_PROXIES=127.0.0.1"
            })
    @Testcontainers
    @ActiveProfiles("prod")
    @DisplayName("Prod Profile Verification (Seed Isolation & Security)")
    class ProdProfileTests {

        @Container
        static PostgreSQLContainer prodDb = new PostgreSQLContainer("postgres:18.6-alpine");

        @DynamicPropertySource
        static void configureProperties(DynamicPropertyRegistry registry) {
            registry.add("SPRING_DATASOURCE_URL", prodDb::getJdbcUrl);
            registry.add("SPRING_DATASOURCE_USERNAME", prodDb::getUsername);
            registry.add("SPRING_DATASOURCE_PASSWORD", prodDb::getPassword);
            registry.add("spring.datasource.url", prodDb::getJdbcUrl);
            registry.add("spring.datasource.username", prodDb::getUsername);
            registry.add("spring.datasource.password", prodDb::getPassword);
        }

        @Autowired private UserRepository userRepository;
        @Autowired private JdbcTemplate jdbcTemplate;
        @Autowired private WebApplicationContext context;

        @Test
        @DisplayName("Prod profile must apply only V1 schema and have 0 seeded users")
        void testProdProfileHasZeroUsers() {
            long userCount = userRepository.count();
            assertEquals(
                    0L,
                    userCount,
                    "Prod environment must have exactly 0 users (seed data prohibited)");
        }

        @Test
        @DisplayName("Prod profile schema must contain V3 evolved tables and columns")
        void testProdProfileV3SchemaEvolution() {
            Integer usedSsoTicketsCount =
                    jdbcTemplate.queryForObject(
                            "SELECT count(*) FROM used_sso_tickets", Integer.class);
            assertEquals(
                    0,
                    usedSsoTicketsCount,
                    "used_sso_tickets table must exist in prod and be empty");

            Integer passwordResetTokensCount =
                    jdbcTemplate.queryForObject(
                            "SELECT count(*) FROM password_reset_tokens", Integer.class);
            assertEquals(
                    0,
                    passwordResetTokensCount,
                    "password_reset_tokens table must exist in prod and be empty");

            Boolean hasCompanyId =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'company_id')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasCompanyId),
                    "users table must have company_id column in prod");
        }

        @Test
        @DisplayName(
                "Prod profile must apply only V1..V79 odd prod migrations in flyway_schema_history")
        void testProdProfileAppliesOnlyV1Schema() {
            Integer migrationCount =
                    jdbcTemplate.queryForObject(
                            "SELECT count(*) FROM flyway_schema_history WHERE success = true",
                            Integer.class);
            assertEquals(
                    44,
                    migrationCount,
                    "Prod environment must only execute schema migrations V1, V3, V5, V7, V9, V11,"
                            + " V13, V15, V17, V19, V21, V23, V25, V27, V31, V33, V47, V49, V51,"
                            + " V53, V55, V57, V59, V61, V63, V65, V67, V69, V71, V73, V75, V77,"
                            + " V79, V80, V82, V84, V86, V88, V90, V92, V94, V96, V97 and V99, count"
                            + " must be 43");

            Boolean hasV2 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '2')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV2),
                    "V2 seed migration must NOT be applied in prod profile");

            Boolean hasV3 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '3')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV3),
                    "V3 schema migration must be applied in prod profile");

            Boolean hasV4 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '4')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV4),
                    "V4 dev seed migration must NOT be applied in prod profile");

            Boolean hasV7 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '7')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV7),
                    "V7 schema migration must be applied in prod profile");

            Boolean hasV8 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '8')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV8),
                    "V8 dev seed migration must NOT be applied in prod profile");

            Boolean hasV9 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '9')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV9),
                    "V9 schema migration must be applied in prod profile");

            Boolean hasV10 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '10')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV10),
                    "V10 dev seed migration must NOT be applied in prod profile");

            Boolean hasV11 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '11')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV11),
                    "V11 schema migration must be applied in prod profile");

            Boolean hasV12 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '12')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV12),
                    "V12 dev seed migration must NOT be applied in prod profile");

            Boolean hasV13 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '13')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV13),
                    "V13 schema migration must be applied in prod profile");

            Boolean hasV14 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '14')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV14),
                    "V14 dev seed migration must NOT be applied in prod profile");

            Boolean hasV15 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '15')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV15),
                    "V15 schema migration must be applied in prod profile");

            Boolean hasV17 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '17')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV17),
                    "V17 schema migration must be applied in prod profile");

            Boolean hasV19 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '19')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV19),
                    "V19 schema migration must be applied in prod profile");

            Boolean hasV21 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '21')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV21),
                    "V21 schema migration must be applied in prod profile");

            Boolean hasV22 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '22')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV22),
                    "V22 dev seed migration must NOT be applied in prod profile");

            Boolean hasV23 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '23')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV23),
                    "V23 schema migration must be applied in prod profile");

            Boolean hasV24 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '24')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV24),
                    "V24 dev seed migration must NOT be applied in prod profile");

            Boolean hasV47 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '47')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV47),
                    "V47 schema migration must be applied in prod profile");

            Boolean hasV48 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '48')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV48),
                    "V48 dev seed migration must NOT be applied in prod profile");

            Boolean hasV49 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '49')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV49),
                    "V49 schema migration must be applied in prod profile");

            Boolean hasV50 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '50')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV50),
                    "V50 dev seed migration must NOT be applied in prod profile");

            Boolean hasV51 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '51')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV51),
                    "V51 schema migration must be applied in prod profile");

            Boolean hasV52 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '52')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV52),
                    "V52 dev seed migration must NOT be applied in prod profile");

            Boolean hasV53 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '53')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV53),
                    "V53 schema migration must be applied in prod profile");

            Boolean hasV54 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '54')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV54),
                    "V54 dev seed migration must NOT be applied in prod profile");

            Boolean hasV55 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '55')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV55),
                    "V55 schema migration must be applied in prod profile");

            Boolean hasV56 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '56')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV56),
                    "V56 dev seed migration must NOT be applied in prod profile");

            Boolean hasV57 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '57')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV57),
                    "V57 schema migration must be applied in prod profile");

            Boolean hasV58 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '58')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV58),
                    "V58 dev seed migration must NOT be applied in prod profile");

            Boolean hasV63 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '63')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV63),
                    "V63 schema migration must be applied in prod profile");

            Boolean hasV64 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '64')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV64),
                    "V64 dev seed migration must NOT be applied in prod profile");

            Boolean hasV65 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '65')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV65),
                    "V65 schema migration must be applied in prod profile");

            Boolean hasV66 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '66')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV66),
                    "V66 dev seed migration must NOT be applied in prod profile");

            Boolean hasV67 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '67')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV67),
                    "V67 schema migration must be applied in prod profile");

            Boolean hasV68 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '68')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV68),
                    "V68 dev seed migration must NOT be applied in prod profile");

            Boolean hasV69 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '69')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV69),
                    "V69 schema migration must be applied in prod profile");

            Boolean hasV70 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '70')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV70),
                    "V70 dev seed migration must NOT be applied in prod profile");

            Boolean hasV71 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '71')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV71),
                    "V71 schema migration must be applied in prod profile");

            Boolean hasV72 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '72')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV72),
                    "V72 dev seed migration must NOT be applied in prod profile");

            Boolean hasV73 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '73')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV73),
                    "V73 schema migration must be applied in prod profile");

            Boolean hasV74 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '74')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV74),
                    "V74 dev seed migration must NOT be applied in prod profile");
            Boolean hasV75 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '75')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV75),
                    "V75 schema migration must be applied in prod profile");

            Boolean hasV84 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '84')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV84),
                    "V84 schema migration must be applied in prod profile");

            Boolean hasV85 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '85')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV85),
                    "V85 dev seed migration must NOT be applied in prod profile");

            Boolean hasV97 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '97')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV97),
                    "V97 schema migration must be applied in prod profile");

            Boolean hasV98 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '98')",
                            Boolean.class);
            assertFalse(
                    Boolean.TRUE.equals(hasV98),
                    "V98 dev seed migration must NOT be applied in prod profile");
        }

        @Test
        @DisplayName("Prod profile must block /api/v1/test/** endpoints with 401 Unauthorized")
        void testProdProfileBlocksTestErrorEndpoints() throws Exception {
            MockMvc mockMvc =
                    MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
            mockMvc.perform(get("/api/v1/test/external/courses"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                    .andExpect(jsonPath("$.message").value("Yêu cầu xác thực tài khoản"));
        }

        @Test
        @DisplayName(
                "Mutation/Negative proof: Prod profile fails assertion if inverted to dev seed expectation")
        void testMutationProofProdProfileIsNotDev() {
            long userCount = userRepository.count();
            // In prod, count must never be >= 8 (which is dev count)
            assertFalse(
                    userCount >= 8L,
                    "Mutation detection: prod profile must not contain dev seed accounts");
            assertEquals(0L, userCount, "Prod profile must strictly have 0 users");
        }
    }

    @Nested
    @SpringBootTest
    @Testcontainers
    @ActiveProfiles("dev")
    @DisplayName("Dev Profile Verification (Seed Inclusion)")
    class DevProfileTests {

        @Container
        static PostgreSQLContainer devDb = new PostgreSQLContainer("postgres:18.6-alpine");

        @DynamicPropertySource
        static void configureProperties(DynamicPropertyRegistry registry) {
            registry.add("spring.datasource.url", devDb::getJdbcUrl);
            registry.add("spring.datasource.username", devDb::getUsername);
            registry.add("spring.datasource.password", devDb::getPassword);
        }

        @Autowired private UserRepository userRepository;
        @Autowired private JdbcTemplate jdbcTemplate;

        @Test
        @DisplayName("Portfolio dev projects do not fabricate uploaded image references")
        void portfolioSeedDoesNotFabricateMedia() {
            assertTrue(
                    jdbcTemplate.queryForObject(
                                    "SELECT count(*) FROM portfolio_projects", Integer.class)
                            > 0);
            assertEquals(
                    0,
                    jdbcTemplate.queryForObject(
                            "SELECT count(*) FROM portfolio_media", Integer.class));
            assertEquals(
                    0,
                    jdbcTemplate.queryForObject(
                            "SELECT count(*) FROM candidate_files", Integer.class));
        }

        @Test
        @DisplayName(
                "Dev profile must apply V1..V15, V17, V19, V21..V27, V31..V34, V47..V60, resulting in exactly 9 seeded users with V6, V8, V10, V12, V14, V22, V24, V32, V34, V48, V50, V52, V54, V56, V58 and V60 seed adjustments")
        void testDevProfileHasNineUsers() {
            long userCount = userRepository.count();
            assertEquals(
                    9L,
                    userCount,
                    "Dev environment must have exactly 9 sample users seeded from V2 and V8");

            User hr1 = userRepository.findByEmail("hr1@rikkeijobs.test").orElseThrow();
            assertTrue(
                    hr1.isMustChangePassword(),
                    "hr1 must have must_change_password = true from V4 dev seed");
            assertEquals(1L, hr1.getCompanyId(), "hr1 must have company_id = 1 from V4 dev seed");

            User hr2 = userRepository.findByEmail("hr2@rikkeijobs.test").orElseThrow();
            assertFalse(
                    hr2.isMustChangePassword(),
                    "hr2 must have must_change_password = false by default");
            assertEquals(2L, hr2.getCompanyId(), "hr2 must have company_id = 2 from V4 dev seed");
        }

        @Test
        @DisplayName(
                "Dev profile must apply 60 migrations (V1..V15, V17, V19, V21..V27, V31..V34, V47..V80) in flyway_schema_history")
        void testDevProfileAppliesV1AndV2() {
            Integer migrationCount =
                    jdbcTemplate.queryForObject(
                            "SELECT count(*) FROM flyway_schema_history WHERE success = true",
                            Integer.class);
            assertEquals(
                    77,
                    migrationCount,
                    "Dev environment must execute 77 migrations (V1..V15, V17, V19, V21..V27,"
                            + " V31..V34, V47..V75, V77, V79, V80, V81, V82, V83, V84, V85, V86, V87, V88, V89, V90, V91, V92, V94, V96, V97, V98), migration count"
                            + " must be 77");

            Boolean hasV2 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '2')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV2), "V2 seed migration must be applied in dev profile");

            Boolean hasV3 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '3')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV3),
                    "V3 schema migration must be applied in dev profile");

            Boolean hasV4 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '4')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV4),
                    "V4 dev seed migration must be applied in dev profile");

            Boolean hasV7 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '7')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV7),
                    "V7 schema migration must be applied in dev profile");

            Boolean hasV8 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '8')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV8),
                    "V8 dev seed migration must be applied in dev profile");

            Boolean hasV9 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '9')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV9),
                    "V9 schema migration must be applied in dev profile");

            Boolean hasV10 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '10')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV10),
                    "V10 dev seed migration must be applied in dev profile");

            Boolean hasV11 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '11')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV11),
                    "V11 schema migration must be applied in dev profile");

            Boolean hasV12 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '12')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV12),
                    "V12 dev seed migration must be applied in dev profile");

            Boolean hasV13 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '13')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV13),
                    "V13 schema migration must be applied in dev profile");

            Boolean hasV14 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '14')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV14),
                    "V14 dev seed migration must be applied in dev profile");

            Boolean hasV15 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '15')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV15),
                    "V15 schema migration must be applied in dev profile");

            Boolean hasV17 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '17')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV17),
                    "V17 schema migration must be applied in dev profile");

            Boolean hasV19 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '19')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV19),
                    "V19 schema migration must be applied in dev profile");

            Boolean hasV21 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '21')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV21),
                    "V21 schema migration must be applied in dev profile");

            Boolean hasV22 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '22')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV22),
                    "V22 dev seed migration must be applied in dev profile");

            Boolean hasV23 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '23')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV23),
                    "V23 schema migration must be applied in dev profile");

            Boolean hasV24 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '24')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV24),
                    "V24 dev seed migration must be applied in dev profile");

            Boolean hasV47 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '47')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV47),
                    "V47 schema migration must be applied in dev profile");

            Boolean hasV48 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '48')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV48),
                    "V48 dev seed migration must be applied in dev profile");

            Boolean hasV49 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '49')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV49),
                    "V49 schema migration must be applied in dev profile");

            Boolean hasV50 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '50')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV50),
                    "V50 dev seed migration must be applied in dev profile");

            Boolean hasV51 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '51')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV51),
                    "V51 schema migration must be applied in dev profile");

            Boolean hasV52 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '52')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV52),
                    "V52 dev seed migration must be applied in dev profile");

            Boolean hasV53 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '53')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV53),
                    "V53 schema migration must be applied in dev profile");

            Boolean hasV54 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '54')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV54),
                    "V54 dev seed migration must be applied in dev profile");

            Boolean hasV55 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '55')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV55),
                    "V55 schema migration must be applied in dev profile");

            Boolean hasV56 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '56')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV56),
                    "V56 dev seed migration must be applied in dev profile");

            Boolean hasV57 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '57')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV57),
                    "V57 schema migration must be applied in dev profile");

            Boolean hasV58 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '58')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV58),
                    "V58 dev seed migration must be applied in dev profile");

            Boolean hasV63 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '63')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV63),
                    "V63 schema migration must be applied in dev profile");

            Boolean hasV64 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '64')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV64),
                    "V64 dev seed migration must be applied in dev profile");

            Boolean hasV65 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '65')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV65),
                    "V65 schema migration must be applied in dev profile");

            Boolean hasV66 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '66')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV66),
                    "V66 dev seed migration must be applied in dev profile");

            Boolean hasV67 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '67')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV67),
                    "V67 schema migration must be applied in dev profile");

            Boolean hasV68 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '68')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV68),
                    "V68 dev seed migration must be applied in dev profile");

            Boolean hasV69 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '69')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV69),
                    "V69 schema migration must be applied in dev profile");

            Boolean hasV70 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '70')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV70),
                    "V70 dev seed migration must be applied in dev profile");

            Boolean hasV71 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '71')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV71),
                    "V71 schema migration must be applied in dev profile");

            Boolean hasV72 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '72')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV72),
                    "V72 dev seed migration must be applied in dev profile");

            Boolean hasV73 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '73')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV73),
                    "V73 schema migration must be applied in dev profile");

            Boolean hasV74 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '74')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV74),
                    "V74 dev seed migration must be applied in dev profile");
            Boolean hasV75 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '75')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV75),
                    "V75 schema migration must be applied in dev profile");

            Boolean hasV82 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '82')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV82),
                    "V82 schema migration must be applied in dev profile");

            Boolean hasV83 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '83')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV83),
                    "V83 dev seed migration must be applied in dev profile");

            Boolean hasV84 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '84')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV84),
                    "V84 schema migration must be applied in dev profile");

            Boolean hasV85 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '85')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV85),
                    "V85 dev seed migration must be applied in dev profile");

            Boolean hasV97 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '97')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV97),
                    "V97 schema migration must be applied in dev profile");

            Boolean hasV98 =
                    jdbcTemplate.queryForObject(
                            "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '98')",
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasV98),
                    "V98 dev seed migration must be applied in dev profile");
        }
    }
}
