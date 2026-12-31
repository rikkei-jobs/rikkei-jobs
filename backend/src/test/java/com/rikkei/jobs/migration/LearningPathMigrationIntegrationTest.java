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

@DisplayName("V59 & V60 Learning Paths Migration, Upgrade & Constraints Tests")
public class LearningPathMigrationIntegrationTest {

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
            "Prod clean DB applies 23 migrations including V59 with 0 learning_path rows and no V60")
    void testProdCleanDbAppliesV59WithZeroRows() {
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
                    0, jdbc.queryForObject("SELECT count(*) FROM learning_paths", Integer.class));
            assertEquals(
                    0,
                    jdbc.queryForObject("SELECT count(*) FROM learning_path_steps", Integer.class));
            assertFalse(
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '60')",
                                    Boolean.class)));
        }
    }

    @Test
    @DisplayName(
            "Dev clean DB applies 43 migrations, seeds candidate1/candidate2 paths safely, advances sequences >= 3, and enforces constraints")
    void testDevCleanDbAppliesV59AndV60AndEnforcesConstraints() {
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
                    3, jdbc.queryForObject("SELECT count(*) FROM learning_paths", Integer.class));
            assertEquals(
                    3,
                    jdbc.queryForObject("SELECT count(*) FROM learning_path_steps", Integer.class));

            // candidate1 keeps 0 enrollments & 0 LMS external_records (DT-02 isolation). DT-04
            // (V85) seeds its monitoring enrollments for candidate3/candidate2 instead.
            assertEquals(
                    0,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM enrollments WHERE user_id = 1", Integer.class));
            assertEquals(
                    0,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM external_records WHERE user_id = 1 AND source = 'LMS' AND source_code LIKE 'LMS-C-%'",
                            Integer.class));
            assertEquals(
                    1,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM learning_paths WHERE user_id = 1 AND status = 'ARCHIVED' AND target_type = 'POSITION' AND target_id = 2 AND readiness_at_start = 20",
                            Integer.class));
            assertEquals(
                    1,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM learning_paths WHERE user_id = 1 AND status = 'ACTIVE' AND target_type = 'POSITION' AND target_id = 1 AND readiness_at_start = 71",
                            Integer.class));

            // candidate2 has 1 ACTIVE path with DONE step + COMPLETED enrollment, and 0 LMS
            // external_records.
            assertEquals(
                    1,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM learning_paths WHERE user_id = 2 AND status = 'ACTIVE' AND target_type = 'POSITION' AND target_id = 1 AND readiness_at_start = 14",
                            Integer.class));
            assertEquals(
                    1,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM enrollments WHERE user_id = 2 AND lms_course_id = 'LMS-C-DOCKER-01' AND status = 'COMPLETED' AND progress = 100 AND score = 92.00",
                            Integer.class));
            assertEquals(
                    0,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM external_records WHERE user_id = 2 AND source = 'LMS' AND source_code LIKE 'LMS-C-%'",
                            Integer.class));

            // Sequences must be synchronized >= 3 and advance past seeded MAX(id).
            Long maxPathId = jdbc.queryForObject("SELECT MAX(id) FROM learning_paths", Long.class);
            assertNotNull(maxPathId);
            assertTrue(maxPathId >= 3);
            Long nextPathId =
                    jdbc.queryForObject(
                            "INSERT INTO learning_paths (user_id, target_type, target_id, readiness_at_start, status) "
                                    + "VALUES (3, 'POSITION', 1, 50, 'ACTIVE') RETURNING id",
                            Long.class);
            assertNotNull(nextPathId);
            assertTrue(
                    nextPathId > maxPathId,
                    "learning_paths_id_seq must advance past seeded MAX(id)");

            Long maxStepId =
                    jdbc.queryForObject("SELECT MAX(id) FROM learning_path_steps", Long.class);
            assertNotNull(maxStepId);
            assertTrue(maxStepId >= 3);
            Long nextStepId =
                    jdbc.queryForObject(
                            "INSERT INTO learning_path_steps (path_id, step_order, skill_id, lms_course_id) "
                                    + "VALUES (?, 1, 9, 'LMS-C-TEST-SEQ') RETURNING id",
                            Long.class,
                            nextPathId);
            assertNotNull(nextStepId);
            assertTrue(
                    nextStepId > maxStepId,
                    "learning_path_steps_id_seq must advance past seeded MAX(id)");
            jdbc.update("DELETE FROM learning_path_steps WHERE id = ?", nextStepId);
            jdbc.update("DELETE FROM learning_paths WHERE id = ?", nextPathId);

            // Zero cross-module physical FKs: learning_paths has 0 FKs; learning_path_steps only
            // references learning_paths.
            List<Map<String, Object>> pathFks =
                    jdbc.queryForList(
                            "SELECT constraint_name FROM information_schema.table_constraints"
                                    + " WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public'"
                                    + " AND table_name = 'learning_paths'");
            assertTrue(pathFks.isEmpty(), "learning_paths must have zero physical FKs");

            List<String> stepFkTables =
                    jdbc.queryForList(
                            "SELECT ccu.table_name"
                                    + " FROM information_schema.table_constraints tc"
                                    + " JOIN information_schema.constraint_column_usage ccu"
                                    + "   ON tc.constraint_name = ccu.constraint_name"
                                    + " WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'"
                                    + "   AND tc.table_name = 'learning_path_steps'",
                            String.class);
            assertEquals(List.of("learning_paths"), stepFkTables);

            // version columns and indexes exist.
            for (String table : List.of("learning_paths", "learning_path_steps")) {
                assertTrue(
                        Boolean.TRUE.equals(
                                jdbc.queryForObject(
                                        "SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name = ? AND column_name = 'version')",
                                        Boolean.class,
                                        table)));
            }

            List<String> pathIndexes =
                    jdbc.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'learning_paths'",
                            String.class);
            assertTrue(pathIndexes.contains("uq_learning_paths_one_active_per_user"));
            assertTrue(pathIndexes.contains("idx_learning_paths_user_id"));
            assertTrue(pathIndexes.contains("idx_learning_paths_user_status"));

            List<String> stepIndexes =
                    jdbc.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'learning_path_steps'",
                            String.class);
            assertTrue(stepIndexes.contains("idx_learning_path_steps_path_id"));
            assertTrue(stepIndexes.contains("idx_learning_path_steps_skill_id"));

            // Partial unique index: at most 1 ACTIVE path per user, multiple ARCHIVED allowed.
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO learning_paths (user_id, target_type, target_id, readiness_at_start, status) "
                                            + "VALUES (1, 'POSITION', 2, 30, 'ACTIVE')"));
            jdbc.update(
                    "INSERT INTO learning_paths (user_id, target_type, target_id, readiness_at_start, status) "
                            + "VALUES (1, 'POSITION', 3, 40, 'ARCHIVED')");

            // CHECK constraints on learning_paths and learning_path_steps.
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO learning_paths (user_id, target_type, target_id, readiness_at_start, status) "
                                            + "VALUES (4, 'OTHER', 1, 10, 'ACTIVE')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO learning_paths (user_id, target_type, target_id, readiness_at_start, status) "
                                            + "VALUES (4, 'POSITION', 1, -1, 'ACTIVE')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO learning_paths (user_id, target_type, target_id, readiness_at_start, status) "
                                            + "VALUES (4, 'POSITION', 1, 101, 'ACTIVE')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO learning_paths (user_id, target_type, target_id, readiness_at_start, status) "
                                            + "VALUES (4, 'POSITION', 1, 10, 'PAUSED')"));

            Long candidate1ActiveId =
                    jdbc.queryForObject(
                            "SELECT id FROM learning_paths WHERE user_id = 1 AND status = 'ACTIVE'",
                            Long.class);
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO learning_path_steps (path_id, step_order, skill_id, lms_course_id) "
                                            + "VALUES (?, 0, 1, 'LMS-BAD-ORDER')",
                                    candidate1ActiveId));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO learning_path_steps (path_id, step_order, skill_id, lms_course_id, status) "
                                            + "VALUES (?, 2, 1, 'LMS-BAD-STATUS', 'TODO')",
                                    candidate1ActiveId));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO learning_path_steps (path_id, step_order, skill_id, lms_course_id) "
                                            + "VALUES (?, 1, 1, 'LMS-C-JAVA-02')",
                                    candidate1ActiveId));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO learning_path_steps (path_id, step_order, skill_id, lms_course_id) "
                                            + "VALUES (?, 2, 9, 'LMS-C-DOCKER-01')",
                                    candidate1ActiveId));
        }
    }

    @Test
    @DisplayName(
            "Upgrades sequentially from V57/V58 baseline with outOfOrder=false and direct SQL rerun is 100% idempotent")
    void testSequentialUpgradeFromV57V58AndDirectSqlIdempotency() throws SQLException {
        try (PostgreSQLContainer prodDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            prodDb.start();
            DataSource prodDataSource = createDataSource(prodDb);
            Flyway.configure()
                    .dataSource(prodDataSource)
                    .locations("classpath:db/migration")
                    .outOfOrder(false)
                    .target("57")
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
                    .target("58")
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
            assertEquals(37, devUpgrade.migrate().migrationsExecuted);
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

            executeMigrationScriptDirectly(devDataSource, "db/migration/V59__learning_paths.sql");
            executeMigrationScriptDirectly(
                    devDataSource, "db/migration-dev/V60__dev_learning_path_seed.sql");

            devUpgrade.validate();
            assertEquals(0, devUpgrade.migrate().migrationsExecuted);
            assertEquals(
                    3, jdbc.queryForObject("SELECT count(*) FROM learning_paths", Integer.class));
            assertEquals(
                    3,
                    jdbc.queryForObject("SELECT count(*) FROM learning_path_steps", Integer.class));
            // 1 enrollment from V60 (candidate2 Docker COMPLETED) + 3 from DT-04 V85
            // (candidate3 SQL/Git, candidate2 Java).
            assertEquals(4, jdbc.queryForObject("SELECT count(*) FROM enrollments", Integer.class));
        }
    }
}
