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
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.EncodedResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@DisplayName("V51 & V52 Candidate CV Migration, Upgrade & Constraint Integration Tests")
public class CvMigrationIntegrationTest {

    private static final String POSTGRES_IMAGE = "postgres:18.6-alpine";

    @Nested
    @DisplayName("Clean DB, Baseline Upgrade (V49/V50 -> V51/V52) & Direct SQL Idempotency")
    class LifecycleAndIdempotencyTests {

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
                "Prod clean DB applies 23 migrations including V51/V53/V55/V57/V59 with empty cvs/cv_sections")
        void testProdCleanDbAppliesV51WithZeroRows() {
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
                int executed = flyway.migrate().migrationsExecuted;
                assertEquals(44, executed);

                JdbcTemplate jdbc = new JdbcTemplate(dataSource);
                List<String> versions =
                        jdbc.queryForList(
                                "SELECT version FROM flyway_schema_history WHERE success = true AND version IS NOT NULL ORDER BY installed_rank",
                                String.class);
                assertEquals(
                        List.of(
                                "1", "3", "5", "7", "9", "11", "13", "15", "17", "19", "21", "23",
                                "25", "27", "31", "33", "47", "49", "51", "53", "55", "57", "59",
                                "61", "63", "65", "67", "69", "71", "73", "75", "77", "79", "80",
                                "82", "84", "86", "88", "90", "92", "94", "96", "97", "99"),
                        versions);

                assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM cvs", Integer.class));
                assertEquals(
                        0, jdbc.queryForObject("SELECT count(*) FROM cv_sections", Integer.class));
                assertFalse(
                        Boolean.TRUE.equals(
                                jdbc.queryForObject(
                                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '52')",
                                        Boolean.class)));
            }
        }

        @Test
        @DisplayName(
                "Dev clean DB applies 43 migrations including V51/V52 with 3 seeded CVs and advanced sequences")
        void testDevCleanDbAppliesV51AndV52WithSeedData() {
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
                int executed = flyway.migrate().migrationsExecuted;
                assertEquals(77, executed);

                JdbcTemplate jdbc = new JdbcTemplate(dataSource);
                assertEquals(3, jdbc.queryForObject("SELECT count(*) FROM cvs", Integer.class));
                assertEquals(
                        18, jdbc.queryForObject("SELECT count(*) FROM cv_sections", Integer.class));

                Long nextCvId =
                        jdbc.queryForObject(
                                "INSERT INTO cvs (user_id, name, target_position, template, public_token) "
                                        + "VALUES (1, 'CV Kiểm thử Chuỗi', 'QA', 'RIKKEI', 'hs04-mig-seq-token-0001') RETURNING id",
                                Long.class);
                assertNotNull(nextCvId);
                assertTrue(nextCvId >= 4L, "cvs_id_seq must advance past 3");
            }
        }

        @Test
        @DisplayName(
                "Upgrades cleanly with outOfOrder=false from origin/develop baseline (V49 prod / V50 dev)")
        void testUpgradeFromOriginDevelopBaseline() {
            try (PostgreSQLContainer prodDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
                prodDb.start();
                DataSource prodDataSource = createDataSource(prodDb);
                Flyway.configure()
                        .dataSource(prodDataSource)
                        .locations("classpath:db/migration")
                        .outOfOrder(false)
                        .target("49")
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
                assertEquals(26, prodUpgrade.migrate().migrationsExecuted);
                prodUpgrade.validate();

                JdbcTemplate prodJdbc = new JdbcTemplate(prodDataSource);
                assertEquals(
                        44,
                        prodJdbc.queryForObject(
                                "SELECT count(*) FROM flyway_schema_history WHERE success = true",
                                Integer.class));
                assertEquals(0, prodJdbc.queryForObject("SELECT count(*) FROM cvs", Integer.class));
            }

            try (PostgreSQLContainer devDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
                devDb.start();
                DataSource devDataSource = createDataSource(devDb);
                Flyway.configure()
                        .dataSource(devDataSource)
                        .locations("classpath:db/migration", "classpath:db/migration-dev")
                        .outOfOrder(false)
                        .target("50")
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
                assertEquals(45, devUpgrade.migrate().migrationsExecuted);
                devUpgrade.validate();

                JdbcTemplate devJdbc = new JdbcTemplate(devDataSource);
                assertEquals(
                        77,
                        devJdbc.queryForObject(
                                "SELECT count(*) FROM flyway_schema_history WHERE success = true",
                                Integer.class));
                assertEquals(3, devJdbc.queryForObject("SELECT count(*) FROM cvs", Integer.class));
                assertEquals(
                        18,
                        devJdbc.queryForObject("SELECT count(*) FROM cv_sections", Integer.class));
            }
        }

        @Test
        @DisplayName("Direct SQL rerun of V51 and V52 is idempotent and preserves existing rows")
        void testDirectSqlRerunIdempotency() throws SQLException {
            try (PostgreSQLContainer db = new PostgreSQLContainer(POSTGRES_IMAGE)) {
                db.start();
                DataSource dataSource = createDataSource(db);
                Flyway flyway =
                        Flyway.configure()
                                .dataSource(dataSource)
                                .locations("classpath:db/migration", "classpath:db/migration-dev")
                                .validateOnMigrate(true)
                                .load();
                flyway.migrate();

                JdbcTemplate jdbc = new JdbcTemplate(dataSource);
                Long insertedId =
                        jdbc.queryForObject(
                                "INSERT INTO cvs (user_id, name, target_position, template, public_token) "
                                        + "VALUES (1, 'CV Trước Chạy Lại', 'DevOps', 'RIKKEI', 'hs04-mig-rerun-token-01') RETURNING id",
                                Long.class);
                assertEquals(Long.valueOf(4L), insertedId);

                executeMigrationScriptDirectly(
                        dataSource, "db/migration/V51__candidate_cv_hs04.sql");
                executeMigrationScriptDirectly(
                        dataSource, "db/migration-dev/V52__dev_candidate_cv_seed.sql");

                flyway.validate();
                assertEquals(0, flyway.migrate().migrationsExecuted);
                assertEquals(4, jdbc.queryForObject("SELECT count(*) FROM cvs", Integer.class));

                Long nextId =
                        jdbc.queryForObject(
                                "INSERT INTO cvs (user_id, name, target_position, template, public_token) "
                                        + "VALUES (1, 'CV Sau Chạy Lại', 'Backend', 'RIKKEI', 'hs04-mig-rerun-token-02') RETURNING id",
                                Long.class);
                assertEquals(Long.valueOf(5L), nextId);
            }
        }
    }

    @Nested
    @SpringBootTest
    @Testcontainers
    @ActiveProfiles("dev")
    @DisplayName("Dev Profile: V51 Schema Boundaries, Columns, Indexes & Constraints")
    class SchemaAndConstraintTests {

        @Container static PostgreSQLContainer devDb = new PostgreSQLContainer(POSTGRES_IMAGE);

        @DynamicPropertySource
        static void configureProperties(DynamicPropertyRegistry registry) {
            registry.add("spring.datasource.url", devDb::getJdbcUrl);
            registry.add("spring.datasource.username", devDb::getUsername);
            registry.add("spring.datasource.password", devDb::getPassword);
            registry.add("jwt.secret", () -> "cv-migration-test-secret-key-32-bytes-long!");
        }

        @Autowired private JdbcTemplate jdbcTemplate;

        private Map<String, Object> columnInfo(String tableName, String columnName) {
            return jdbcTemplate.queryForMap(
                    """
                    SELECT data_type, is_nullable, character_maximum_length, column_default
                    FROM information_schema.columns
                    WHERE table_schema = 'public'
                      AND table_name = ?
                      AND column_name = ?
                    """,
                    tableName,
                    columnName);
        }

        @Test
        @DisplayName("cvs has zero cross-module FKs and exact columns/indexes/constraints")
        void testModuleBoundariesColumnsIndexesAndConstraints() {
            List<Map<String, Object>> cvsFks =
                    jdbcTemplate.queryForList(
                            """
                            SELECT tc.constraint_name
                            FROM information_schema.table_constraints AS tc
                            WHERE tc.constraint_type = 'FOREIGN KEY'
                              AND tc.table_schema = 'public'
                              AND tc.table_name = 'cvs'
                            """);
            assertTrue(
                    cvsFks.isEmpty(),
                    "cvs must have zero physical foreign keys (user_id is scalar BIGINT)");

            List<Map<String, Object>> sectionFks =
                    jdbcTemplate.queryForList(
                            """
                            SELECT tc.constraint_name, ccu.table_name AS foreign_table_name, rc.delete_rule
                            FROM information_schema.table_constraints AS tc
                            JOIN information_schema.constraint_column_usage AS ccu
                              ON ccu.constraint_name = tc.constraint_name
                              AND ccu.table_schema = tc.table_schema
                            JOIN information_schema.referential_constraints AS rc
                              ON rc.constraint_name = tc.constraint_name
                              AND rc.constraint_schema = tc.table_schema
                            WHERE tc.constraint_type = 'FOREIGN KEY'
                              AND tc.table_schema = 'public'
                              AND tc.table_name = 'cv_sections'
                            """);
            assertEquals(1, sectionFks.size());
            assertEquals("fk_cv_sections_cv", sectionFks.get(0).get("constraint_name"));
            assertEquals("cvs", sectionFks.get(0).get("foreign_table_name"));
            assertEquals("CASCADE", sectionFks.get(0).get("delete_rule"));

            Map<String, Object> targetPos = columnInfo("cvs", "target_position");
            assertEquals("character varying", targetPos.get("data_type"));
            assertEquals(200, ((Number) targetPos.get("character_maximum_length")).intValue());
            assertEquals("YES", targetPos.get("is_nullable"));

            Map<String, Object> template = columnInfo("cvs", "template");
            assertEquals("character varying", template.get("data_type"));
            assertEquals(20, ((Number) template.get("character_maximum_length")).intValue());
            assertEquals("NO", template.get("is_nullable"));

            Map<String, Object> token = columnInfo("cvs", "public_token");
            assertEquals("character varying", token.get("data_type"));
            assertEquals(64, ((Number) token.get("character_maximum_length")).intValue());
            assertEquals("NO", token.get("is_nullable"));

            Map<String, Object> section = columnInfo("cv_sections", "section");
            assertEquals("character varying", section.get("data_type"));
            assertEquals(20, ((Number) section.get("character_maximum_length")).intValue());
            assertEquals("NO", section.get("is_nullable"));

            Map<String, Object> itemIds = columnInfo("cv_sections", "item_ids");
            assertEquals("jsonb", itemIds.get("data_type"));
            assertEquals("NO", itemIds.get("is_nullable"));

            List<String> cvIndexes =
                    jdbcTemplate.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'cvs'",
                            String.class);
            assertTrue(cvIndexes.contains("uq_cvs_public_token"));
            assertTrue(cvIndexes.contains("idx_cvs_user_id"));

            List<String> sectionIndexes =
                    jdbcTemplate.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'cv_sections'",
                            String.class);
            assertTrue(sectionIndexes.contains("uq_cv_sections_cv_section"));
            assertTrue(sectionIndexes.contains("idx_cv_sections_cv_id"));

            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbcTemplate.update(
                                    "INSERT INTO cvs (user_id, name, template, public_token) VALUES (1, 'Bad', 'OTHER', 'valid-token-123456789012')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbcTemplate.update(
                                    "INSERT INTO cvs (user_id, name, template, public_token) VALUES (1, 'Bad', 'RIKKEI', 'short')"));

            Long cvId =
                    jdbcTemplate.queryForObject(
                            "SELECT id FROM cvs WHERE public_token = 'hs04-dev-cand1-backend-token-01'",
                            Long.class);
            assertNotNull(cvId);
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbcTemplate.update(
                                    "INSERT INTO cv_sections (cv_id, section) VALUES (?, 'INVALID')",
                                    cvId));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbcTemplate.update(
                                    "INSERT INTO cv_sections (cv_id, section, item_ids) VALUES (?, 'SUMMARY', '{}'::jsonb)",
                                    cvId));
        }
    }
}
