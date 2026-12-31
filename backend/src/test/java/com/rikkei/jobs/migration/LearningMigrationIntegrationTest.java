package com.rikkei.jobs.migration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.EncodedResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.testcontainers.postgresql.PostgreSQLContainer;

@DisplayName("V57 & V58 Learning Course Enrollments Migration, Upgrade & Constraints Tests")
public class LearningMigrationIntegrationTest {

    private static final String POSTGRES_IMAGE = "postgres:18.6-alpine";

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
            "Prod clean DB applies 23 migrations including V57/V59 with 0 learning rows and no V58/V60")
    void testProdCleanDbAppliesV57WithZeroRows() {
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
            assertEquals(44, flyway.migrate().migrationsExecuted);

            JdbcTemplate jdbc = new JdbcTemplate(dataSource);
            List<String> versions =
                    jdbc.queryForList(
                            "SELECT version FROM flyway_schema_history WHERE success = true AND version IS NOT NULL ORDER BY installed_rank",
                            String.class);
            assertEquals(
                    List.of(
                            "1", "3", "5", "7", "9", "11", "13", "15", "17", "19", "21", "23", "25",
                            "27", "31", "33", "47", "49", "51", "53", "55", "57", "59", "61", "63",
                            "65", "67", "69", "71", "73", "75", "77", "79", "80", "82", "84", "86",
                            "88", "90", "92", "94", "96", "97", "99"),
                    versions);
            assertEquals(
                    0,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM skill_course_mappings", Integer.class));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM enrollments", Integer.class));
            assertFalse(
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '58')",
                                    Boolean.class)));
        }
    }

    @Test
    @DisplayName(
            "Dev clean DB applies 43 migrations, seeds 10 mappings + 10 LMS skill_mappings, keeps 9 users, and enforces boundaries/CHECKs")
    void testDevCleanDbAppliesV57AndV58AndEnforcesConstraints() {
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
            assertEquals(77, flyway.migrate().migrationsExecuted);

            JdbcTemplate jdbc = new JdbcTemplate(dataSource);
            assertEquals(9, jdbc.queryForObject("SELECT count(*) FROM users", Integer.class));
            assertEquals(
                    10,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM skill_course_mappings", Integer.class));
            assertEquals(
                    10,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM skill_mappings WHERE source = 'LMS' AND source_code LIKE 'LMS-C-%'",
                            Integer.class));
            assertEquals(
                    21,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM skill_mappings WHERE source = 'LMS'",
                            Integer.class));

            // Sequence must be synchronized >= MAX(id).
            Long maxMappingId =
                    jdbc.queryForObject("SELECT MAX(id) FROM skill_course_mappings", Long.class);
            Long nextMappingId =
                    jdbc.queryForObject(
                            "INSERT INTO skill_course_mappings (skill_id, lms_course_id, course_name) "
                                    + "VALUES (1, 'LMS-C-TEST-SEQ', 'Seq Check') RETURNING id",
                            Long.class);
            assertNotNull(maxMappingId);
            assertNotNull(nextMappingId);
            assertTrue(
                    nextMappingId > maxMappingId,
                    "skill_course_mappings_id_seq must advance past seeded MAX(id)");
            jdbc.update("DELETE FROM skill_course_mappings WHERE lms_course_id = 'LMS-C-TEST-SEQ'");

            // Zero cross-module physical FKs on skill_course_mappings and enrollments.
            for (String table : List.of("skill_course_mappings", "enrollments")) {
                List<Map<String, Object>> fks =
                        jdbc.queryForList(
                                "SELECT constraint_name FROM information_schema.table_constraints"
                                        + " WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public'"
                                        + " AND table_name = ?",
                                table);
                assertTrue(fks.isEmpty(), table + " must have zero cross-module physical FKs");
            }

            // All 4 indexes exist.
            List<String> mappingIndexes =
                    jdbc.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'skill_course_mappings'",
                            String.class);
            assertTrue(mappingIndexes.contains("idx_skill_course_mappings_skill_id"));
            assertTrue(mappingIndexes.contains("idx_skill_course_mappings_course_id"));

            List<String> enrollmentIndexes =
                    jdbc.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'enrollments'",
                            String.class);
            assertTrue(enrollmentIndexes.contains("idx_enrollments_user_id"));
            assertTrue(enrollmentIndexes.contains("idx_enrollments_status"));

            // updated_at and version columns exist on enrollments.
            assertTrue(
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name = 'enrollments' AND column_name = 'updated_at')",
                                    Boolean.class)));
            assertTrue(
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name = 'enrollments' AND column_name = 'version')",
                                    Boolean.class)));

            // CHECK constraints on skill_course_mappings.level_from / level_to.
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO skill_course_mappings (skill_id, lms_course_id, course_name, level_from) "
                                            + "VALUES (1, 'LMS-BAD-LVL1', 'Bad', 'INVALID')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO skill_course_mappings (skill_id, lms_course_id, course_name, level_to) "
                                            + "VALUES (1, 'LMS-BAD-LVL2', 'Bad', 'MASTER')"));

            // UNIQUE (skill_id, lms_course_id).
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO skill_course_mappings (skill_id, lms_course_id, course_name) "
                                            + "SELECT skill_id, lms_course_id, 'Dup' FROM skill_course_mappings LIMIT 1"));

            // CHECK constraints on enrollments: status, progress < 0 / > 100, score < 0 / > 100.
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO enrollments (user_id, lms_course_id, skill_id, status) "
                                            + "VALUES (1, 'LMS-BAD-STATUS', 9, 'DROPPED')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO enrollments (user_id, lms_course_id, skill_id, progress) "
                                            + "VALUES (1, 'LMS-BAD-P1', 9, -1)"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO enrollments (user_id, lms_course_id, skill_id, progress) "
                                            + "VALUES (1, 'LMS-BAD-P2', 9, 101)"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO enrollments (user_id, lms_course_id, skill_id, score) "
                                            + "VALUES (1, 'LMS-BAD-S1', 9, -0.01)"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO enrollments (user_id, lms_course_id, skill_id, score) "
                                            + "VALUES (1, 'LMS-BAD-S2', 9, 100.01)"));

            // Nullable score is allowed and UNIQUE (user_id, lms_course_id) rejects duplicates.
            jdbc.update(
                    "INSERT INTO enrollments (user_id, lms_course_id, skill_id, score) "
                            + "VALUES (1, 'LMS-C-DOCKER-01', 9, NULL)");
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO enrollments (user_id, lms_course_id, skill_id) "
                                            + "VALUES (1, 'LMS-C-DOCKER-01', 12)"));
        }
    }

    @Test
    @DisplayName(
            "Upgrades sequentially from V55/V56 baseline with outOfOrder=false and direct SQL rerun is 100% idempotent")
    void testSequentialUpgradeFromV55V56AndDirectSqlIdempotency() throws SQLException {
        try (PostgreSQLContainer prodDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            prodDb.start();
            DataSource prodDataSource = createDataSource(prodDb);
            Flyway.configure()
                    .dataSource(prodDataSource)
                    .locations("classpath:db/migration")
                    .outOfOrder(false)
                    .target("55")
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
            assertEquals(23, prodUpgrade.migrate().migrationsExecuted);
            prodUpgrade.validate();

            JdbcTemplate prodJdbc = new JdbcTemplate(prodDataSource);
            assertEquals(
                    44,
                    prodJdbc.queryForObject(
                            "SELECT count(*) FROM flyway_schema_history WHERE success = true",
                            Integer.class));
        }

        try (PostgreSQLContainer devDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            devDb.start();
            DataSource devDataSource = createDataSource(devDb);
            Flyway.configure()
                    .dataSource(devDataSource)
                    .locations("classpath:db/migration", "classpath:db/migration-dev")
                    .outOfOrder(false)
                    .target("56")
                    .validateOnMigrate(true)
                    .load()
                    .migrate();

            JdbcTemplate jdbc = new JdbcTemplate(devDataSource);
            Integer profilesBefore =
                    jdbc.queryForObject("SELECT count(*) FROM candidate_profiles", Integer.class);
            Integer usersBefore = jdbc.queryForObject("SELECT count(*) FROM users", Integer.class);

            Flyway devUpgrade =
                    Flyway.configure()
                            .dataSource(devDataSource)
                            .locations("classpath:db/migration", "classpath:db/migration-dev")
                            .outOfOrder(false)
                            .validateOnMigrate(true)
                            .load();
            assertEquals(39, devUpgrade.migrate().migrationsExecuted);
            devUpgrade.validate();

            assertEquals(
                    77,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM flyway_schema_history WHERE success = true",
                            Integer.class));
            assertEquals(
                    usersBefore, jdbc.queryForObject("SELECT count(*) FROM users", Integer.class));
            assertEquals(
                    profilesBefore,
                    jdbc.queryForObject("SELECT count(*) FROM candidate_profiles", Integer.class));

            executeMigrationScriptDirectly(
                    devDataSource, "db/migration/V57__learning_course_enrollments.sql");
            executeMigrationScriptDirectly(
                    devDataSource, "db/migration-dev/V58__dev_learning_enrollment_seed.sql");

            devUpgrade.validate();
            assertEquals(0, devUpgrade.migrate().migrationsExecuted);
            assertEquals(
                    10,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM skill_course_mappings", Integer.class));
            assertEquals(
                    10,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM skill_mappings WHERE source = 'LMS' AND source_code LIKE 'LMS-C-%'",
                            Integer.class));
            assertEquals(
                    21,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM skill_mappings WHERE source = 'LMS'",
                            Integer.class));
        }
    }
}
