package com.rikkei.jobs.migration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.EncodedResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.testcontainers.postgresql.PostgreSQLContainer;

@DisplayName("V47 & V48 Self-Assessment Migration Clean-DB & Idempotency Tests")
public class SelfAssessmentMigrationIntegrationTest {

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
            "Prod profile (db/migration): clean DB applies V47 and direct SQL re-run of V47 is idempotent")
    void testProdCleanDbAppliesV47AndIsIdempotentOnDirectRerun() throws SQLException {
        try (PostgreSQLContainer db = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            db.start();
            DataSource dataSource = createDataSource(db);
            Flyway flyway =
                    Flyway.configure()
                            .dataSource(dataSource)
                            .locations("classpath:db/migration")
                            .validateOnMigrate(true)
                            .load();
            int executed = flyway.migrate().migrationsExecuted;
            assertEquals(44, executed);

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
                    Integer.valueOf(0),
                    jdbc.queryForObject("SELECT count(*) FROM self_assessments", Integer.class));
            assertEquals(
                    Integer.valueOf(0),
                    jdbc.queryForObject(
                            "SELECT count(*) FROM self_assessment_scores", Integer.class));

            Long templateId =
                    jdbc.queryForObject(
                            "INSERT INTO evaluation_templates (name, position, context, active) VALUES ('Prod Test Template', 'DEFAULT', 'SELF_ASSESSMENT', TRUE) RETURNING id",
                            Long.class);
            assertNotNull(templateId);
            Long assessmentId =
                    jdbc.queryForObject(
                            "INSERT INTO self_assessments (user_id, template_id) VALUES (999, ?) RETURNING id",
                            Long.class,
                            templateId);
            assertNotNull(assessmentId);

            executeMigrationScriptDirectly(
                    dataSource, "db/migration/V47__create_self_assessments.sql");

            flyway.validate();
            assertEquals(0, flyway.migrate().migrationsExecuted);
            assertEquals(
                    Integer.valueOf(1),
                    jdbc.queryForObject("SELECT count(*) FROM self_assessments", Integer.class));
        }
    }

    @Test
    @DisplayName(
            "Dev profile (db/migration + db/migration-dev): clean DB applies V47/V48 and direct SQL re-run is idempotent")
    void testDevCleanDbAppliesV47AndV48AndIsIdempotentOnDirectRerun() throws SQLException {
        try (PostgreSQLContainer db = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            db.start();
            DataSource dataSource = createDataSource(db);
            Flyway flyway =
                    Flyway.configure()
                            .dataSource(dataSource)
                            .locations("classpath:db/migration", "classpath:db/migration-dev")
                            .validateOnMigrate(true)
                            .load();
            int executed = flyway.migrate().migrationsExecuted;
            assertEquals(77, executed);

            JdbcTemplate jdbc = new JdbcTemplate(dataSource);
            List<String> versions =
                    jdbc.queryForList(
                            "SELECT version FROM flyway_schema_history WHERE success = true AND version IS NOT NULL ORDER BY installed_rank",
                            String.class);
            assertEquals(
                    List.of(
                            "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13",
                            "14", "15", "17", "19", "21", "22", "23", "24", "25", "26", "27", "31",
                            "32", "33", "34", "47", "48", "49", "50", "51", "52", "53", "54", "55",
                            "56", "57", "58", "59", "60", "61", "62", "63", "64", "65", "66", "67",
                            "68", "69", "70", "71", "72", "73", "74", "75", "77", "79", "80", "81",
                            "82", "83", "84", "85", "86", "87", "88", "89", "90", "91", "92", "94",
                            "96", "97", "98", "99"),
                    versions);

            assertEquals(
                    Integer.valueOf(1),
                    jdbc.queryForObject(
                            "SELECT count(*) FROM evaluation_templates WHERE position = 'DEFAULT' AND context = 'SELF_ASSESSMENT' AND active = TRUE",
                            Integer.class));
            assertEquals(
                    Integer.valueOf(1),
                    jdbc.queryForObject(
                            "SELECT count(*) FROM self_assessments WHERE user_id = 2",
                            Integer.class));
            assertEquals(
                    Integer.valueOf(5),
                    jdbc.queryForObject(
                            "SELECT count(*) FROM self_assessment_scores", Integer.class));

            Long syntheticAssessmentId =
                    jdbc.queryForObject(
                            "INSERT INTO self_assessments (user_id, template_id) SELECT 1, id FROM evaluation_templates WHERE position = 'DEFAULT' AND context = 'SELF_ASSESSMENT' LIMIT 1 RETURNING id",
                            Long.class);
            assertNotNull(syntheticAssessmentId);
            assertTrue(syntheticAssessmentId >= 2L);

            executeMigrationScriptDirectly(
                    dataSource, "db/migration/V47__create_self_assessments.sql");
            executeMigrationScriptDirectly(
                    dataSource, "db/migration-dev/V48__dev_self_assessment_seed.sql");

            flyway.validate();
            assertEquals(0, flyway.migrate().migrationsExecuted);
            assertEquals(
                    Integer.valueOf(2),
                    jdbc.queryForObject("SELECT count(*) FROM self_assessments", Integer.class));
            assertEquals(
                    Integer.valueOf(5),
                    jdbc.queryForObject(
                            "SELECT count(*) FROM self_assessment_scores", Integer.class));

            Long nextId =
                    jdbc.queryForObject(
                            "INSERT INTO self_assessments (user_id, template_id) SELECT 3, id FROM evaluation_templates WHERE position = 'DEFAULT' AND context = 'SELF_ASSESSMENT' LIMIT 1 RETURNING id",
                            Long.class);
            assertNotNull(nextId);
            assertTrue(nextId > syntheticAssessmentId);
        }
    }
}
