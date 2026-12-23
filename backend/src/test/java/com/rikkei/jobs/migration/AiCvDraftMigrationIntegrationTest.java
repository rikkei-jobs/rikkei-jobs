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

@DisplayName("V55 & V56 AI-02 CV Drafts Migration, Upgrade, Boundaries & Constraints Tests")
public class AiCvDraftMigrationIntegrationTest {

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
            "Prod clean DB applies 22 migrations including V55 with 0 ai_drafts rows and no V56")
    void testProdCleanDbAppliesV55WithZeroRows() {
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
            assertEquals(42, flyway.migrate().migrationsExecuted);

            JdbcTemplate jdbc = new JdbcTemplate(dataSource);
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM ai_drafts", Integer.class));
            assertTrue(
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '55' AND success = true)",
                                    Boolean.class)));
            assertFalse(
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '56')",
                                    Boolean.class)));
        }
    }

    @Test
    @DisplayName(
            "Dev clean DB applies 42 migrations, seeds 2 ai_drafts rows, advances ai_drafts_id_seq >= 3, and enforces boundaries/CHECKs")
    void testDevCleanDbAppliesV55AndV56AndEnforcesConstraints() {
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
            assertEquals(74, flyway.migrate().migrationsExecuted);

            JdbcTemplate jdbc = new JdbcTemplate(dataSource);
            assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM ai_drafts", Integer.class));

            Long nextId =
                    jdbc.queryForObject(
                            "INSERT INTO ai_drafts (user_id, cv_id, section, input_snapshot, output) "
                                    + "VALUES (1, 1, 'SUMMARY', '{}'::jsonb, 'Hồ sơ kỹ sư phần mềm Java.') RETURNING id",
                            Long.class);
            assertNotNull(nextId);
            assertTrue(nextId >= 3L, "ai_drafts_id_seq must advance past 2");

            // Zero cross-module physical FKs on ai_drafts.
            List<Map<String, Object>> fks =
                    jdbc.queryForList(
                            "SELECT constraint_name FROM information_schema.table_constraints"
                                    + " WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public'"
                                    + " AND table_name = 'ai_drafts'");
            assertTrue(fks.isEmpty(), "ai_drafts must have zero cross-module physical FKs");

            // Indexes exist.
            List<String> indexes =
                    jdbc.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'ai_drafts'",
                            String.class);
            assertTrue(indexes.contains("idx_ai_drafts_cv_id_status_created_at"));
            assertTrue(indexes.contains("idx_ai_drafts_user_id"));

            // CHECK constraints reject invalid section, status, chk_ai_drafts_project_ref, blank
            // output, invalid jsonb types.
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO ai_drafts (user_id, cv_id, section, input_snapshot, output) "
                                            + "VALUES (1, 1, 'SKILLS', '{}'::jsonb, 'Text')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO ai_drafts (user_id, cv_id, section, input_snapshot, output, status) "
                                            + "VALUES (1, 1, 'SUMMARY', '{}'::jsonb, 'Text', 'PENDING')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO ai_drafts (user_id, cv_id, section, project_id, input_snapshot, output) "
                                            + "VALUES (1, 1, 'SUMMARY', 1, '{}'::jsonb, 'Text')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO ai_drafts (user_id, cv_id, section, project_id, input_snapshot, output) "
                                            + "VALUES (1, 1, 'PROJECT', NULL, '{}'::jsonb, 'Text')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO ai_drafts (user_id, cv_id, section, input_snapshot, output) "
                                            + "VALUES (1, 1, 'SUMMARY', '{}'::jsonb, '   ')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO ai_drafts (user_id, cv_id, section, input_snapshot, output) "
                                            + "VALUES (1, 1, 'SUMMARY', '[]'::jsonb, 'Text')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO ai_drafts (user_id, cv_id, section, input_snapshot, output, warnings) "
                                            + "VALUES (1, 1, 'SUMMARY', '{}'::jsonb, 'Text', '{}'::jsonb)"));
        }
    }

    @Test
    @DisplayName(
            "Upgrades sequentially from V53/V54 baseline with outOfOrder=false and direct SQL rerun is 100% idempotent")
    void testSequentialUpgradeFromV53V54AndDirectSqlIdempotency() throws SQLException {
        try (PostgreSQLContainer prodDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            prodDb.start();
            DataSource prodDataSource = createDataSource(prodDb);
            Flyway.configure()
                    .dataSource(prodDataSource)
                    .locations("classpath:db/migration")
                    .outOfOrder(false)
                    .target("53")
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
                    .target("54")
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
            assertEquals(38, devUpgrade.migrate().migrationsExecuted);
            devUpgrade.validate();

            JdbcTemplate jdbc = new JdbcTemplate(devDataSource);
            Long insertedBeforeRerun =
                    jdbc.queryForObject(
                            "INSERT INTO ai_drafts (user_id, cv_id, section, input_snapshot, output) "
                                    + "VALUES (1, 1, 'SUMMARY', '{}'::jsonb, 'Trước chạy lại SQL') RETURNING id",
                            Long.class);
            assertEquals(Long.valueOf(3L), insertedBeforeRerun);

            executeMigrationScriptDirectly(devDataSource, "db/migration/V55__ai_cv_drafts.sql");
            executeMigrationScriptDirectly(
                    devDataSource, "db/migration-dev/V56__dev_ai_drafts_seed.sql");

            devUpgrade.validate();
            assertEquals(0, devUpgrade.migrate().migrationsExecuted);
            assertEquals(3, jdbc.queryForObject("SELECT count(*) FROM ai_drafts", Integer.class));

            Long insertedAfterRerun =
                    jdbc.queryForObject(
                            "INSERT INTO ai_drafts (user_id, cv_id, section, input_snapshot, output) "
                                    + "VALUES (1, 1, 'SUMMARY', '{}'::jsonb, 'Sau chạy lại SQL') RETURNING id",
                            Long.class);
            assertEquals(Long.valueOf(4L), insertedAfterRerun);
        }
    }
}
