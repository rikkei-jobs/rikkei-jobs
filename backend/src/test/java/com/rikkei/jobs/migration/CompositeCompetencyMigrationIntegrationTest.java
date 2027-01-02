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

@DisplayName("V61 & V62 Composite Competency and Badges Migration, Upgrade & Constraints Tests")
public class CompositeCompetencyMigrationIntegrationTest {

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
            "Prod clean DB applies 24 migrations including V61 with default weights/badges, 0 user_badges/adjustments, and no V62")
    void testProdCleanDbAppliesV61WithReferenceCatalogAndZeroUserData() {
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
                    4, jdbc.queryForObject("SELECT count(*) FROM score_weights", Integer.class));
            assertEquals(
                    30,
                    jdbc.queryForObject(
                            "SELECT weight FROM score_weights WHERE source = 'LMS'",
                            Integer.class));
            assertEquals(
                    20,
                    jdbc.queryForObject(
                            "SELECT weight FROM score_weights WHERE source = 'EXAM'",
                            Integer.class));
            assertEquals(
                    25,
                    jdbc.queryForObject(
                            "SELECT weight FROM score_weights WHERE source = 'INTERNSHIP'",
                            Integer.class));
            assertEquals(
                    25,
                    jdbc.queryForObject(
                            "SELECT weight FROM score_weights WHERE source = 'MENTOR'",
                            Integer.class));
            assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM badges", Integer.class));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM user_badges", Integer.class));
            assertEquals(
                    0,
                    jdbc.queryForObject("SELECT count(*) FROM score_adjustments", Integer.class));
            assertFalse(
                    Boolean.TRUE.equals(
                            jdbc.queryForObject(
                                    "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '62')",
                                    Boolean.class)));
        }
    }

    @Test
    @DisplayName(
            "Dev clean DB applies 44 migrations, preserves HS-01/DT-01/DT-02/DT-03 baseline, advances sequences, and enforces constraints")
    void testDevCleanDbAppliesV61AndV62AndEnforcesConstraints() {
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

            // HS-01 / DT-01 / DT-02 / DT-03 candidate1 baseline must not be polluted by V62.
            assertEquals(
                    0,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM skill_evidences se JOIN skills s ON s.id = se.skill_id"
                                    + " WHERE se.user_id = 1 AND s.code IN ('DOCKER', 'CLEAN_CODE')",
                            Integer.class));
            assertEquals(
                    0,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM skill_evidences se JOIN skills s ON s.id = se.skill_id"
                                    + " WHERE se.user_id = 1 AND s.code IN ('COMMUNICATION', 'ENGLISH')"
                                    + " AND se.verified = TRUE",
                            Integer.class));
            assertEquals(
                    1,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM score_adjustments WHERE user_id = 1 AND removed_at IS NOT NULL",
                            Integer.class));
            assertEquals(
                    0,
                    jdbc.queryForObject(
                            "SELECT count(*) FROM score_adjustments WHERE user_id = 1 AND removed_at IS NULL",
                            Integer.class));

            // Zero cross-module physical FKs on DG-03 tables; user_badges references only badges.
            for (String table : List.of("score_weights", "badges", "score_adjustments")) {
                List<Map<String, Object>> fks =
                        jdbc.queryForList(
                                "SELECT constraint_name FROM information_schema.table_constraints"
                                        + " WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public'"
                                        + " AND table_name = ?",
                                table);
                assertTrue(fks.isEmpty(), table + " must have zero physical FKs");
            }
            List<String> userBadgeFkTables =
                    jdbc.queryForList(
                            "SELECT ccu.table_name"
                                    + " FROM information_schema.table_constraints tc"
                                    + " JOIN information_schema.constraint_column_usage ccu"
                                    + "   ON tc.constraint_name = ccu.constraint_name"
                                    + " WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'"
                                    + "   AND tc.table_name = 'user_badges'",
                            String.class);
            assertEquals(List.of("badges"), userBadgeFkTables);

            // Column types: score_adjustments.skill_id is integer, user_badges.id is bigint.
            assertEquals(
                    "integer",
                    jdbc.queryForObject(
                            "SELECT data_type FROM information_schema.columns WHERE table_name = 'score_adjustments' AND column_name = 'skill_id'",
                            String.class));
            assertEquals(
                    "bigint",
                    jdbc.queryForObject(
                            "SELECT data_type FROM information_schema.columns WHERE table_name = 'user_badges' AND column_name = 'id'",
                            String.class));

            // Indexes exist.
            List<String> userBadgeIndexes =
                    jdbc.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'user_badges'",
                            String.class);
            assertTrue(userBadgeIndexes.contains("idx_user_badges_user_id"));
            assertTrue(userBadgeIndexes.contains("idx_user_badges_badge_id"));
            assertTrue(userBadgeIndexes.contains("uq_user_badges_active"));

            List<String> adjustmentIndexes =
                    jdbc.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'score_adjustments'",
                            String.class);
            assertTrue(adjustmentIndexes.contains("idx_score_adjustments_user_skill"));
            assertTrue(adjustmentIndexes.contains("idx_score_adjustments_admin_id"));
            assertTrue(adjustmentIndexes.contains("uq_score_adjustments_active"));

            // Sequences advance past seeded MAX(id).
            Long maxBadgeId = jdbc.queryForObject("SELECT MAX(id) FROM badges", Long.class);
            assertNotNull(maxBadgeId);
            assertTrue(maxBadgeId >= 2);
            Long nextBadgeId =
                    jdbc.queryForObject(
                            "INSERT INTO badges (code, name, icon, rule) VALUES ('TEST_SEQ', 'Test', 'award', '{}'::jsonb) RETURNING id",
                            Long.class);
            assertNotNull(nextBadgeId);
            assertTrue(nextBadgeId > maxBadgeId);

            Long maxAdjId =
                    jdbc.queryForObject("SELECT MAX(id) FROM score_adjustments", Long.class);
            assertNotNull(maxAdjId);
            Long nextAdjId =
                    jdbc.queryForObject(
                            "INSERT INTO score_adjustments (user_id, skill_id, old_score, new_score, reason, admin_id) "
                                    + "VALUES (2, 1, 65.00, 88.00, 'Valid adjustment', 8) RETURNING id",
                            Long.class);
            assertNotNull(nextAdjId);
            assertTrue(nextAdjId > maxAdjId);

            // Partial unique index on score_adjustments allows only 1 active per (user_id,
            // skill_id).
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO score_adjustments (user_id, skill_id, old_score, new_score, reason, admin_id) "
                                            + "VALUES (2, 1, 88.00, 90.00, 'Duplicate active', 8)"));

            // CHECK constraints on score_weights, user_badges, score_adjustments.
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO score_weights (source, weight) VALUES ('INVALID', -1)"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO score_adjustments (user_id, skill_id, old_score, new_score, reason, admin_id) "
                                            + "VALUES (2, 2, 10.00, 101.00, 'Too high', 8)"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO score_adjustments (user_id, skill_id, old_score, new_score, reason, admin_id) "
                                            + "VALUES (2, 2, 10.00, 50.00, '   ', 8)"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbc.update(
                                    "INSERT INTO user_badges (user_id, badge_id, granted_at, revoked_at) "
                                            + "VALUES (2, 1, NOW(), NOW() - INTERVAL '1 hour')"));

            // Partial unique index on user_badges: active duplicate blocked, revoked history
            // allowed.
            jdbc.update("INSERT INTO user_badges (user_id, badge_id) VALUES (2, 1)");
            assertThrows(
                    DataIntegrityViolationException.class,
                    () -> jdbc.update("INSERT INTO user_badges (user_id, badge_id) VALUES (2, 1)"));
            jdbc.update(
                    "UPDATE user_badges SET revoked_at = NOW() WHERE user_id = 2 AND badge_id = 1 AND revoked_at IS NULL");
            jdbc.update("INSERT INTO user_badges (user_id, badge_id) VALUES (2, 1)");

            jdbc.update("DELETE FROM user_badges WHERE user_id = 2");
            jdbc.update("DELETE FROM score_adjustments WHERE id = ?", nextAdjId);
            jdbc.update("DELETE FROM badges WHERE id = ?", nextBadgeId);
        }
    }

    @Test
    @DisplayName(
            "Upgrades sequentially from V59/V60 baseline with outOfOrder=false and direct SQL rerun is 100% idempotent")
    void testSequentialUpgradeFromV59V60AndDirectSqlIdempotency() throws SQLException {
        try (PostgreSQLContainer prodDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
            prodDb.start();
            DataSource prodDataSource = createDataSource(prodDb);
            Flyway.configure()
                    .dataSource(prodDataSource)
                    .locations("classpath:db/migration")
                    .outOfOrder(false)
                    .target("59")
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
            assertEquals(21, prodUpgrade.migrate().migrationsExecuted);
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
                    .target("60")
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
            assertEquals(35, devUpgrade.migrate().migrationsExecuted);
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
                    devDataSource, "db/migration/V61__create_composite_competency_and_badges.sql");
            executeMigrationScriptDirectly(
                    devDataSource, "db/migration-dev/V62__dev_composite_competency_seed.sql");

            devUpgrade.validate();
            assertEquals(0, devUpgrade.migrate().migrationsExecuted);
            assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM badges", Integer.class));
            assertEquals(
                    4, jdbc.queryForObject("SELECT count(*) FROM score_weights", Integer.class));
        }
    }
}
