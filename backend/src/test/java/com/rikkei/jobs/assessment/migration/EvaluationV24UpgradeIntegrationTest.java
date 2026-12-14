package com.rikkei.jobs.assessment.migration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.postgresql.PostgreSQLContainer;

@DisplayName("K1: V24 -> Latest Upgrade with Legacy Duplicates & Numeric batch_id")
class EvaluationV24UpgradeIntegrationTest {

    private static final String POSTGRES_IMAGE = "postgres:18.6-alpine";

    private DataSource createDataSource(PostgreSQLContainer db) {
        return new DriverManagerDataSource(db.getJdbcUrl(), db.getUsername(), db.getPassword());
    }

    @Test
    @DisplayName(
            "Upgrades V24 schema holding legacy duplicate evaluations and numeric batch_id to latest without deleting or merging rows")
    void testUpgradeFromV24WithDuplicateRowsAndNumericBatchId() {
        try (PostgreSQLContainer db = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            db.start();
            DataSource dataSource = createDataSource(db);

            // 1. Migrate up to V24 baseline (develop schema + dev seeds)
            Flyway.configure()
                    .dataSource(dataSource)
                    .locations("classpath:db/migration", "classpath:db/migration-dev")
                    .target("24")
                    .validateOnMigrate(true)
                    .load()
                    .migrate();

            JdbcTemplate jdbc = new JdbcTemplate(dataSource);

            // Verify batch_id starts as BIGINT at V24
            String beforeType =
                    jdbc.queryForObject(
                            "SELECT data_type FROM information_schema.columns "
                                    + "WHERE table_schema = 'public' AND table_name = 'evaluations' AND column_name = 'batch_id'",
                            String.class);
            assertEquals("bigint", beforeType);

            // Insert legacy duplicate rows for same (mentor, candidate, batch/round) and numeric
            // batch_id
            jdbc.update(
                    """
                    INSERT INTO evaluations (template_id, user_id, mentor_id, context, batch_id, interview_round_id, status, overall_comment, version)
                    VALUES
                        (1, 1, 6, 'INTERNSHIP', 1, NULL, 'DRAFT', 'Legacy duplicate draft 1', 0),
                        (1, 1, 6, 'INTERNSHIP', 42, NULL, 'SUBMITTED', 'Legacy numeric batch 42', 0),
                        (2, 1, 6, 'INTERVIEW', NULL, 1, 'DRAFT', 'Legacy interview draft A', 0),
                        (2, 1, 6, 'INTERVIEW', NULL, 1, 'SUBMITTED', 'Legacy interview submitted B', 0)
                    """);

            Integer countBefore =
                    jdbc.queryForObject("SELECT count(*) FROM evaluations", Integer.class);
            assertEquals(7, countBefore);

            // 2. Upgrade to latest migrations (V25 + V26)
            Flyway.configure()
                    .dataSource(dataSource)
                    .locations("classpath:db/migration", "classpath:db/migration-dev")
                    .validateOnMigrate(true)
                    .load()
                    .migrate();

            // 3. Verify V25 & V26 applied
            List<String> versions =
                    jdbc.queryForList(
                            "SELECT version FROM flyway_schema_history WHERE success = true AND version IS NOT NULL ORDER BY installed_rank",
                            String.class);
            assertTrue(versions.contains("25"), "V25 production migration must be applied");
            assertTrue(versions.contains("26"), "V26 dev seed migration must be applied");

            // 4. Verify evaluations.batch_id became VARCHAR(255)
            String afterType =
                    jdbc.queryForObject(
                            "SELECT data_type FROM information_schema.columns "
                                    + "WHERE table_schema = 'public' AND table_name = 'evaluations' AND column_name = 'batch_id'",
                            String.class);
            Integer maxLen =
                    jdbc.queryForObject(
                            "SELECT character_maximum_length FROM information_schema.columns "
                                    + "WHERE table_schema = 'public' AND table_name = 'evaluations' AND column_name = 'batch_id'",
                            Integer.class);
            assertEquals("character varying", afterType);
            assertEquals(255, maxLen);

            // 5. Verify existing numeric batch_id values preserved as text and NO rows
            // deleted/merged
            Integer countAfter =
                    jdbc.queryForObject("SELECT count(*) FROM evaluations", Integer.class);
            assertEquals(countBefore, countAfter, "Migration must never delete or merge rows");

            String batch42 =
                    jdbc.queryForObject(
                            "SELECT batch_id FROM evaluations WHERE overall_comment = 'Legacy numeric batch 42'",
                            String.class);
            assertEquals("42", batch42);

            String batch1 =
                    jdbc.queryForObject(
                            "SELECT batch_id FROM evaluations WHERE id = 1", String.class);
            assertEquals("1", batch1);

            // 6. Verify idx_evaluations_mentor_id_status exists on (mentor_id, status)
            Boolean hasIndex =
                    jdbc.queryForObject(
                            """
                            SELECT EXISTS (
                                SELECT 1 FROM pg_indexes
                                WHERE schemaname = 'public'
                                  AND tablename = 'evaluations'
                                  AND indexname = 'idx_evaluations_mentor_id_status'
                                  AND indexdef LIKE '%(mentor_id, status)%'
                            )
                            """,
                            Boolean.class);
            assertTrue(
                    Boolean.TRUE.equals(hasIndex),
                    "idx_evaluations_mentor_id_status on (mentor_id, status) must exist");
        }
    }
}
