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

@DisplayName("V69 & V70 Internship Placements Migration, Constraints & Dev Seed Baseline Tests")
class InternshipPlacementMigrationIntegrationTest {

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
            "Prod clean DB applies 28 migrations including V69 with 0 internship_placements, indexes, CHECKs and zero FKs")
    void prodCleanDbAppliesV69WithSchemaAndZeroRows() {
        try (PostgreSQLContainer db = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            db.start();
            DataSource ds = createDataSource(db);
            int executed =
                    Flyway.configure()
                            .dataSource(ds)
                            .locations("classpath:db/migration")
                            .outOfOrder(false)
                            .validateOnMigrate(true)
                            .load()
                            .migrate()
                            .migrationsExecuted;
            assertEquals(37, executed);

            JdbcTemplate jdbc = new JdbcTemplate(ds);
            assertEquals(
                    0,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM internship_placements", Integer.class));
            assertFalse(
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '70')",
                                    Boolean.class)));

            List<Map<String, Object>> fks =
                    jdbc.queryForList(
                            "SELECT constraint_name FROM information_schema.table_constraints"
                                    + " WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public'"
                                    + " AND table_name = 'internship_placements'");
            assertTrue(fks.isEmpty(), "internship_placements must have zero cross-module FKs");

            List<String> indexes =
                    jdbc.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'internship_placements'",
                            String.class);
            assertTrue(indexes.contains("idx_internship_placements_job_status"));
            assertTrue(indexes.contains("idx_internship_placements_user_status"));
            assertTrue(indexes.contains("idx_internship_placements_batch_status"));
            assertTrue(indexes.contains("uq_internship_placements_active_application"));
            assertTrue(indexes.contains("uq_internship_placements_active_user_batch"));

            List<String> jobIndexes =
                    jdbc.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'jobs'",
                            String.class);
            assertTrue(jobIndexes.contains("idx_jobs_type_status"));

            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO jobs (title, company_name, status, deadline, type)"
                                            + " VALUES ('Bad Type', 'Co', 'APPROVED', NOW() + INTERVAL '10 days', 'OTHER')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO jobs (title, company_name, status, deadline, type, duration_weeks)"
                                            + " VALUES ('Bad Weeks', 'Co', 'APPROVED', NOW() + INTERVAL '10 days', 'INTERNSHIP', 0)"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO internship_placements (job_id, user_id, application_id, batch_id, status, placed_by)"
                                            + " VALUES (1, 1, 1, 'IOC-1', 'UNKNOWN', 7)"));
        }
    }

    @Test
    @DisplayName(
            "Dev clean DB applies 53 migrations, preserves baseline invariants, seeds job 13/14, app 8/9 (candidate3), placement 1, V72 tasks, and enforces partial unique indexes")
    void devCleanDbAppliesV69AndV70PreservingAllInvariants() {
        try (PostgreSQLContainer db = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            db.start();
            DataSource ds = createDataSource(db);
            int executed =
                    Flyway.configure()
                            .dataSource(ds)
                            .locations("classpath:db/migration", "classpath:db/migration-dev")
                            .outOfOrder(false)
                            .validateOnMigrate(true)
                            .load()
                            .migrate()
                            .migrationsExecuted;
            assertEquals(67, executed);

            JdbcTemplate jdbc = new JdbcTemplate(ds);
            assertEquals(9, jdbc.queryForObject("SELECT count(*) FROM users", Integer.class));
            assertEquals(
                    7,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM applications WHERE user_id = 1", Integer.class));
            assertEquals(
                    0,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM applications WHERE user_id = 2", Integer.class));
            assertEquals(
                    7,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM application_cv_snapshots", Integer.class));
            assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM internships", Integer.class));
            assertEquals(
                    6, jdbc.queryForObject("SELECT count(*) FROM internship_tasks", Integer.class));
            assertEquals(
                    Boolean.TRUE,
                    jdbc.queryForObject(
                            "SELECT must_change_password FROM users WHERE email = 'hr1@rikkeijobs.test'",
                            Boolean.class));
            assertEquals(
                    List.of(2L, 8L, 12L),
                    jdbc.queryForList(
                            "SELECT id FROM jobs WHERE company_id = 2 ORDER BY id", Long.class));

            assertEquals(
                    1,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM internship_placements WHERE id = 1 AND job_id = 14 AND user_id = 3 AND application_id = 9 AND status = 'PLACED'",
                            Integer.class));

            // Duplicate active placement on same application_id or (user_id, batch_id) rejected
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO internship_placements (job_id, user_id, application_id, batch_id, status, placed_by)"
                                            + " VALUES (14, 3, 9, 'IOC-OTHER', 'PLACED', 7)"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO internship_placements (job_id, user_id, application_id, batch_id, status, placed_by)"
                                            + " VALUES (13, 3, 8, 'IOC-JB-2026-09', 'PLACED', 7)"));

            // Sequences advance past seeded IDs
            Long nextJobId =
                    jdbc.queryForObject(
                            "INSERT INTO jobs (title, company_name, status, deadline, type)"
                                    + " VALUES ('Seq Job', 'Co', 'APPROVED', NOW() + INTERVAL '5 days', 'INTERNSHIP') RETURNING id",
                            Long.class);
            assertNotNull(nextJobId);
            assertTrue(nextJobId >= 15L);

            Long nextAppId =
                    jdbc.queryForObject(
                            "INSERT INTO applications (job_id, user_id, cv_id, cv_snapshot_url, status)"
                                    + " VALUES (13, 2, 1, '/api/v1/me/applications/tmp/cv-snapshot', 'HIRED') RETURNING id",
                            Long.class);
            assertNotNull(nextAppId);
            assertTrue(nextAppId >= 10L);

            Long nextPlacementId =
                    jdbc.queryForObject(
                            "INSERT INTO internship_placements (job_id, user_id, application_id, batch_id, status, placed_by)"
                                    + " VALUES (13, 3, 8, 'IOC-JB-2026-12', 'PLACED', 7) RETURNING id",
                            Long.class);
            assertNotNull(nextPlacementId);
            assertTrue(nextPlacementId >= 2L);

            // Cancelling allows re-placing into a new batch
            jdbc.update(
                    "UPDATE internship_placements SET status = 'CANCELLED' WHERE id = ?",
                    nextPlacementId);
            Long replacedId =
                    jdbc.queryForObject(
                            "INSERT INTO internship_placements (job_id, user_id, application_id, batch_id, status, placed_by)"
                                    + " VALUES (13, 3, 8, 'IOC-JB-2027-01', 'PLACED', 7) RETURNING id",
                            Long.class);
            assertNotNull(replacedId);
            assertTrue(replacedId > nextPlacementId);
        }
    }

    @Test
    @DisplayName(
            "Sequential upgrade from V67/V68 baseline and direct SQL rerun of V69/V70 are 100% idempotent")
    void sequentialUpgradeFromV67V68AndDirectSqlRerun() throws SQLException {
        try (PostgreSQLContainer prodDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            prodDb.start();
            DataSource prodDs = createDataSource(prodDb);
            Flyway.configure()
                    .dataSource(prodDs)
                    .locations("classpath:db/migration")
                    .outOfOrder(false)
                    .target("67")
                    .validateOnMigrate(true)
                    .load()
                    .migrate();
            Flyway prodUpgrade =
                    Flyway.configure()
                            .dataSource(prodDs)
                            .locations("classpath:db/migration")
                            .outOfOrder(false)
                            .validateOnMigrate(true)
                            .load();
            assertEquals(10, prodUpgrade.migrate().migrationsExecuted);
            prodUpgrade.validate();
        }

        try (PostgreSQLContainer devDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            devDb.start();
            DataSource devDs = createDataSource(devDb);
            Flyway.configure()
                    .dataSource(devDs)
                    .locations("classpath:db/migration", "classpath:db/migration-dev")
                    .outOfOrder(false)
                    .target("68")
                    .validateOnMigrate(true)
                    .load()
                    .migrate();
            Flyway devUpgrade =
                    Flyway.configure()
                            .dataSource(devDs)
                            .locations("classpath:db/migration", "classpath:db/migration-dev")
                            .outOfOrder(false)
                            .validateOnMigrate(true)
                            .load();
            assertEquals(17, devUpgrade.migrate().migrationsExecuted);
            devUpgrade.validate();

            executeMigrationScriptDirectly(devDs, "db/migration/V69__internship_placements.sql");
            executeMigrationScriptDirectly(
                    devDs, "db/migration-dev/V70__dev_internship_placement_seed.sql");
            devUpgrade.validate();
            assertEquals(0, devUpgrade.migrate().migrationsExecuted);
        }
    }
}
