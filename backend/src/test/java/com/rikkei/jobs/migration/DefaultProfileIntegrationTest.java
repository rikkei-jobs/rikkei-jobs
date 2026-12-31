package com.rikkei.jobs.migration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.rikkei.jobs.identity.repository.UserRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Verifies that the default profile (no active profiles specified) executes ONLY prod schema
 * migrations (V1, V3, V5, V7, V9, V11, V13, V15, V17, V19, V21, V23, V25, V27, V31, V33, V47, V49,
 * V51, V53, V55, V57, V59, V61, V63, V65 and V67) and does NOT seed any sample users or dev data.
 */
@SpringBootTest
@Testcontainers
public class DefaultProfileIntegrationTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("jwt.secret", () -> "default-profile-test-secret-min-32-chars-long!");
    }

    @Autowired private UserRepository userRepository;

    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    @DisplayName("Default profile (no active profiles) must have exactly 0 seeded users")
    void testDefaultProfileHasZeroUsers() {
        long userCount = userRepository.count();
        assertEquals(
                0L,
                userCount,
                "Default profile must have exactly 0 users because seed data is prohibited outside dev");
    }

    @Test
    @DisplayName("Default profile must apply only V1..V79 odd schema migrations, not dev seeds")
    void testDefaultProfileAppliesOnlyV1Schema() {
        Integer migrationCount =
                jdbcTemplate.queryForObject(
                        "SELECT count(*) FROM flyway_schema_history WHERE success = true",
                        Integer.class);
        assertEquals(
                44,
                migrationCount,
                "Default profile must only apply schema migrations V1, V3, V5, V7, V9, V11, V13,"
                        + " V15, V17, V19, V21, V23, V25, V27, V31, V33, V47, V49, V51, V53, V55,"
                        + " V57, V59, V61, V63, V65, V67, V69, V71, V73, V75, V77, V79, V80,"
                        + " V82, V84, V86, V88, V90, V92, V94, V96, V97 and V99, count must be 44");

        Boolean hasV2 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '2')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV2),
                "V2 seed migration must NOT be applied in default profile");

        Boolean hasV3 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '3')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV3),
                "V3 schema migration must be applied in default profile");

        Boolean hasV4 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '4')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV4),
                "V4 dev seed migration must NOT be applied in default profile");

        Boolean hasV7 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '7')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV7),
                "V7 schema migration must be applied in default profile");

        Boolean hasV8 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '8')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV8),
                "V8 dev seed migration must NOT be applied in default profile");

        Boolean hasV9 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '9')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV9),
                "V9 schema migration must be applied in default profile");

        Boolean hasV10 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '10')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV10),
                "V10 dev seed migration must NOT be applied in default profile");

        Boolean hasV11 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '11')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV11),
                "V11 schema migration must be applied in default profile");

        Boolean hasV12 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '12')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV12),
                "V12 dev seed migration must NOT be applied in default profile");

        Boolean hasV13 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '13')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV13),
                "V13 schema migration must be applied in default profile");

        Boolean hasV14 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '14')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV14),
                "V14 dev seed migration must NOT be applied in default profile");

        Boolean hasV15 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '15')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV15),
                "V15 schema migration must be applied in default profile");

        Boolean hasV17 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '17')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV17),
                "V17 schema migration must be applied in default profile");

        Boolean hasV19 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '19')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV19),
                "V19 schema migration must be applied in default profile");

        Boolean hasV21 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '21')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV21),
                "V21 schema migration must be applied in default profile");

        Boolean hasV22 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '22')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV22),
                "V22 dev seed migration must NOT be applied in default profile");

        Boolean hasV23 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '23')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV23),
                "V23 schema migration must be applied in default profile");

        Boolean hasV24 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '24')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV24),
                "V24 dev seed migration must NOT be applied in default profile");

        Boolean hasV27 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '27')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV27),
                "V27 schema migration must be applied in default profile");

        Boolean hasV31 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '31')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV31),
                "V31 schema migration must be applied in default profile");

        Boolean hasV32 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '32')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV32),
                "V32 dev seed migration must NOT be applied in default profile");

        Boolean hasV33 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '33')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV33),
                "V33 schema migration must be applied in default profile");

        Boolean hasV34 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '34')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV34),
                "V34 dev seed migration must NOT be applied in default profile");

        Boolean hasV47 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '47')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV47),
                "V47 schema migration must be applied in default profile");

        Boolean hasV48 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '48')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV48),
                "V48 dev seed migration must NOT be applied in default profile");

        Boolean hasV49 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '49')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV49),
                "V49 schema migration must be applied in default profile");

        Boolean hasV50 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '50')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV50),
                "V50 dev seed migration must NOT be applied in default profile");

        Boolean hasV51 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '51')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV51),
                "V51 schema migration must be applied in default profile");

        Boolean hasV52 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '52')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV52),
                "V52 dev seed migration must NOT be applied in default profile");

        Boolean hasV53 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '53')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV53),
                "V53 schema migration must be applied in default profile");

        Boolean hasV54 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '54')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV54),
                "V54 dev seed migration must NOT be applied in default profile");

        Boolean hasV55 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '55')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV55),
                "V55 schema migration must be applied in default profile");

        Boolean hasV56 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '56')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV56),
                "V56 dev seed migration must NOT be applied in default profile");

        Boolean hasV57 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '57')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV57),
                "V57 schema migration must be applied in default profile");

        Boolean hasV58 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '58')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV58),
                "V58 dev seed migration must NOT be applied in default profile");

        Boolean hasV59 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '59')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV59),
                "V59 schema migration must be applied in default profile");

        Boolean hasV60 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '60')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV60),
                "V60 dev seed migration must NOT be applied in default profile");

        Boolean hasV63 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '63')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV63),
                "V63 schema migration must be applied in default profile");

        Boolean hasV64 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '64')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV64),
                "V64 dev seed migration must NOT be applied in default profile");

        Boolean hasV65 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '65')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV65),
                "V65 schema migration must be applied in default profile");

        Boolean hasV66 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '66')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV66),
                "V66 dev seed migration must NOT be applied in default profile");

        Boolean hasV67 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '67')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV67),
                "V67 schema migration must be applied in default profile");

        Boolean hasV68 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '68')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV68),
                "V68 dev seed migration must NOT be applied in default profile");

        Boolean hasV69 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '69')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV69),
                "V69 schema migration must be applied in default profile");

        Boolean hasV70 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '70')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV70),
                "V70 dev seed migration must NOT be applied in default profile");

        Boolean hasV71 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '71')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV71),
                "V71 schema migration must be applied in default profile");

        Boolean hasV72 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '72')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV72),
                "V72 dev seed migration must NOT be applied in default profile");

        Boolean hasV73 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '73')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV73),
                "V73 schema migration must be applied in default profile");

        Boolean hasV74 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '74')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV74),
                "V74 dev seed migration must NOT be applied in default profile");

        Boolean hasV97 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '97')",
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasV97),
                "V97 schema migration must be applied in default profile");

        Boolean hasV98 =
                jdbcTemplate.queryForObject(
                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '98')",
                        Boolean.class);
        assertFalse(
                Boolean.TRUE.equals(hasV98),
                "V98 dev seed migration must NOT be applied in default profile");
    }

    @Test
    @DisplayName(
            "Negative/Mutation proof: Default profile assertion would fail if seed data was present")
    void testMutationNegativeProofDefaultMustNotHaveSeedUsers() {
        // When checking user count in default profile, it must be strictly 0, not >= 8
        long userCount = userRepository.count();
        assertEquals(0L, userCount);
        assertTrue(userCount < 8L, "Default profile must strictly isolate dev seed users");
    }
}
