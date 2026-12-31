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

@DisplayName(
        "V80 & V81 AI-03 Interview Practice Migration, Upgrade, Boundaries & Constraints Tests")
public class InterviewPracticeMigrationIntegrationTest {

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
            "Prod clean DB applies 34 migrations including V80 with 0 practice rows and no V81")
    void testProdCleanDbAppliesV80WithZeroRows() {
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
            assertEquals(43, flyway.migrate().migrationsExecuted);

            JdbcTemplate jdbc = new JdbcTemplate(dataSource);
            assertEquals(
                    0,
                    jdbc.queryForObject("SELECT count(*) FROM interview_practices", Integer.class));
            assertEquals(
                    0,
                    jdbc.queryForObject("SELECT count(*) FROM practice_questions", Integer.class));
            assertTrue(
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '80' AND success = true)",
                                    Boolean.class)));
            assertFalse(
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '81')",
                                    Boolean.class)));
        }
    }

    @Test
    @DisplayName(
            "Dev clean DB applies 61 migrations, seeds 1 practice and 5 questions, advances sequences, and enforces boundaries/CHECKs")
    void testDevCleanDbAppliesV80AndV81AndEnforcesConstraints() {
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
            assertEquals(76, flyway.migrate().migrationsExecuted);

            JdbcTemplate jdbc = new JdbcTemplate(dataSource);
            assertEquals(
                    1,
                    jdbc.queryForObject("SELECT count(*) FROM interview_practices", Integer.class));
            assertEquals(
                    5,
                    jdbc.queryForObject("SELECT count(*) FROM practice_questions", Integer.class));
            assertEquals(
                    3,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM practice_questions WHERE type = 'TECH'",
                            Integer.class));
            assertEquals(
                    2,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM practice_questions WHERE type = 'BEHAVIOR'",
                            Integer.class));

            Long nextPracticeId =
                    jdbc.queryForObject(
                            "INSERT INTO interview_practices (user_id, job_id, status) "
                                    + "VALUES (1, 1, 'IN_PROGRESS') RETURNING id",
                            Long.class);
            assertNotNull(nextPracticeId);
            assertTrue(nextPracticeId >= 2L, "interview_practices_id_seq must advance past 1");

            Long nextQuestionId =
                    jdbc.queryForObject(
                            "INSERT INTO practice_questions (practice_id, q_order, question, type) "
                                    + "VALUES (?, 1, 'Câu hỏi kiểm thử', 'TECH') RETURNING id",
                            Long.class,
                            nextPracticeId);
            assertNotNull(nextQuestionId);
            assertTrue(nextQuestionId >= 6L, "practice_questions_id_seq must advance past 5");

            // Zero cross-module physical FKs: interview_practices has no FK, practice_questions
            // only references its intra-module parent table.
            List<Map<String, Object>> practiceFks =
                    jdbc.queryForList(
                            "SELECT constraint_name FROM information_schema.table_constraints"
                                    + " WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public'"
                                    + " AND table_name IN ('interview_practices', 'practice_questions')");
            assertTrue(practiceFks.size() == 1, "Only the intra-module practice FK may exist");
            assertEquals(
                    "fk_practice_questions_practice",
                    practiceFks.getFirst().get("constraint_name"));

            List<String> indexes =
                    jdbc.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename IN ('interview_practices', 'practice_questions')",
                            String.class);
            assertTrue(indexes.contains("idx_interview_practices_user_id_created_at"));
            assertTrue(indexes.contains("idx_interview_practices_job_id"));
            assertTrue(indexes.contains("uq_practice_questions_practice_order"));

            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO interview_practices (user_id, job_id, status) "
                                            + "VALUES (1, 1, 'PENDING')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO interview_practices (user_id, job_id, status, overall_score) "
                                            + "VALUES (1, 1, 'DONE', 11)"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO practice_questions (practice_id, q_order, question, type) "
                                            + "VALUES (1, 1, 'Trùng thứ tự', 'TECH')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO practice_questions (practice_id, q_order, question, type) "
                                            + "VALUES (1, 5, 'Loại sai', 'OTHER')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO practice_questions (practice_id, q_order, question, type, answer, score) "
                                            + "VALUES (1, 5, 'Điểm sai', 'TECH', 'A', 10.5)"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO practice_questions (practice_id, q_order, question, type) "
                                            + "VALUES (1, 5, '   ', 'TECH')"));
        }
    }

    @Test
    @DisplayName(
            "Upgrades sequentially from V75 baseline with outOfOrder=false and direct SQL rerun is idempotent")
    void testSequentialUpgradeFromV75AndDirectSqlIdempotency() throws SQLException {
        try (PostgreSQLContainer prodDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            prodDb.start();
            DataSource prodDataSource = createDataSource(prodDb);
            Flyway.configure()
                    .dataSource(prodDataSource)
                    .locations("classpath:db/migration")
                    .outOfOrder(false)
                    .target("75")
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
            assertEquals(12, prodUpgrade.migrate().migrationsExecuted);
            prodUpgrade.validate();
            JdbcTemplate prodJdbc = new JdbcTemplate(prodDataSource);
            assertEquals(
                    0,
                    prodJdbc.queryForObject(
                            "SELECT count(*) FROM interview_practices", Integer.class));
        }

        try (PostgreSQLContainer devDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            devDb.start();
            DataSource devDataSource = createDataSource(devDb);
            Flyway.configure()
                    .dataSource(devDataSource)
                    .locations("classpath:db/migration", "classpath:db/migration-dev")
                    .outOfOrder(false)
                    .target("75")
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
            assertEquals(19, devUpgrade.migrate().migrationsExecuted);
            devUpgrade.validate();

            JdbcTemplate jdbc = new JdbcTemplate(devDataSource);
            Long insertedBeforeRerun =
                    jdbc.queryForObject(
                            "INSERT INTO interview_practices (user_id, job_id, status) "
                                    + "VALUES (1, 1, 'IN_PROGRESS') RETURNING id",
                            Long.class);
            assertEquals(Long.valueOf(2L), insertedBeforeRerun);

            executeMigrationScriptDirectly(
                    devDataSource, "db/migration/V80__ai_interview_practice.sql");
            executeMigrationScriptDirectly(
                    devDataSource, "db/migration-dev/V81__dev_ai_interview_practice_seed.sql");

            devUpgrade.validate();
            assertEquals(0, devUpgrade.migrate().migrationsExecuted);
            assertEquals(
                    2,
                    jdbc.queryForObject("SELECT count(*) FROM interview_practices", Integer.class));
            assertEquals(
                    5,
                    jdbc.queryForObject("SELECT count(*) FROM practice_questions", Integer.class));

            Long insertedAfterRerun =
                    jdbc.queryForObject(
                            "INSERT INTO interview_practices (user_id, job_id, status) "
                                    + "VALUES (1, 1, 'IN_PROGRESS') RETURNING id",
                            Long.class);
            assertEquals(Long.valueOf(3L), insertedAfterRerun);
        }
    }
}
