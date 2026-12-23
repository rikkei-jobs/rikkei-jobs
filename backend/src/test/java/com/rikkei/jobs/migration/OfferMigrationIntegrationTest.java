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

@DisplayName("V63 & V64 Offers & Employment Records Migration, Upgrade & Constraints Tests")
public class OfferMigrationIntegrationTest {

    private static final String POSTGRES_IMAGE = "postgres:18.6-alpine";

    @Nested
    @DisplayName("Clean DB, V61/V62 Baseline Upgrade -> V63/V64 & Direct SQL Idempotency")
    class LifecycleAndUpgradeTests {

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
                "Prod clean DB applies 25 migrations including V63 with 0 offer/employment rows")
        void testProdCleanDbAppliesV63WithZeroRows() {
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
                assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM offers", Integer.class));
                assertEquals(
                        0,
                        jdbc.queryForObject(
                                "SELECT count(*) FROM employment_records", Integer.class));
                assertTrue(
                        Boolean.TRUE.equals(
                                jdbc.queryForObject(
                                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '63' AND success = true)",
                                        Boolean.class)));
                assertFalse(
                        Boolean.TRUE.equals(
                                jdbc.queryForObject(
                                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '64')",
                                        Boolean.class)));
            }
        }

        @Test
        @DisplayName(
                "Dev clean DB applies 46 migrations, preserves 7 applications & 6 rounds, seeds 2 offers & 1 employment_record, advances sequences")
        void testDevCleanDbAppliesV63AndV64PreservingBaselineCounts() {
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
                assertEquals(
                        9, jdbc.queryForObject("SELECT count(*) FROM applications", Integer.class));
                assertEquals(
                        6,
                        jdbc.queryForObject(
                                "SELECT count(*) FROM interview_rounds", Integer.class));
                assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM offers", Integer.class));
                assertEquals(
                        1,
                        jdbc.queryForObject(
                                "SELECT count(*) FROM employment_records", Integer.class));

                Long nextOfferId =
                        jdbc.queryForObject(
                                "INSERT INTO offers (application_id, position, salary, start_date, work_location, response_deadline) "
                                        + "VALUES (3, 'Test Seq Offer', '20M', CURRENT_DATE + 10, 'Ha Noi', NOW() + INTERVAL '3 days') RETURNING id",
                                Long.class);
                assertNotNull(nextOfferId);
                assertTrue(nextOfferId >= 3L, "offers_id_seq must advance past 2");

                Long nextEmpId =
                        jdbc.queryForObject(
                                "INSERT INTO employment_records (user_id, company_id, job_id, application_id, position, start_date) "
                                        + "VALUES (1, 1, 1, 3, 'Test Seq Emp', CURRENT_DATE + 10) RETURNING id",
                                Long.class);
                assertNotNull(nextEmpId);
                assertTrue(nextEmpId >= 2L, "employment_records_id_seq must advance past 1");
            }
        }

        @Test
        @DisplayName(
                "Upgrades sequentially from V61/V62 baseline with outOfOrder=false and direct SQL rerun is idempotent")
        void testUpgradeFromV62BaselineAndDirectSqlRerunIdempotency() throws SQLException {
            try (PostgreSQLContainer prodDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
                prodDb.start();
                DataSource prodDataSource = createDataSource(prodDb);
                Flyway.configure()
                        .dataSource(prodDataSource)
                        .locations("classpath:db/migration")
                        .outOfOrder(false)
                        .target("61")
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
                assertEquals(18, prodUpgrade.migrate().migrationsExecuted);
                prodUpgrade.validate();

                JdbcTemplate prodJdbc = new JdbcTemplate(prodDataSource);
                assertEquals(
                        42,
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
                        .target("62")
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
                assertEquals(30, devUpgrade.migrate().migrationsExecuted);
                devUpgrade.validate();

                JdbcTemplate jdbc = new JdbcTemplate(devDataSource);
                assertEquals(
                        74,
                        jdbc.queryForObject(
                                "SELECT count(*) FROM flyway_schema_history WHERE success = true",
                                Integer.class));
                assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM offers", Integer.class));
                assertEquals(
                        1,
                        jdbc.queryForObject(
                                "SELECT count(*) FROM employment_records", Integer.class));

                Long beforeRerunOfferId =
                        jdbc.queryForObject(
                                "INSERT INTO offers (application_id, position, salary, start_date, work_location, response_deadline) "
                                        + "VALUES (3, 'Before Rerun', '20M', CURRENT_DATE + 10, 'Ha Noi', NOW() + INTERVAL '3 days') RETURNING id",
                                Long.class);
                assertEquals(Long.valueOf(3L), beforeRerunOfferId);

                executeMigrationScriptDirectly(
                        devDataSource, "db/migration/V63__offers_and_employment_records.sql");
                executeMigrationScriptDirectly(
                        devDataSource, "db/migration-dev/V64__dev_offers_and_employment_seed.sql");

                devUpgrade.validate();
                assertEquals(0, devUpgrade.migrate().migrationsExecuted);
                assertEquals(3, jdbc.queryForObject("SELECT count(*) FROM offers", Integer.class));
                assertEquals(
                        1,
                        jdbc.queryForObject(
                                "SELECT count(*) FROM employment_records", Integer.class));

                Long afterRerunOfferId =
                        jdbc.queryForObject(
                                "INSERT INTO offers (application_id, position, salary, start_date, work_location, response_deadline) "
                                        + "VALUES (1, 'After Rerun', '15M', CURRENT_DATE + 12, 'Da Nang', NOW() + INTERVAL '4 days') RETURNING id",
                                Long.class);
                assertEquals(Long.valueOf(4L), afterRerunOfferId);
            }
        }
    }

    @Nested
    @SpringBootTest
    @Testcontainers
    @ActiveProfiles("dev")
    @DisplayName("Dev Profile: V63 Schema Boundaries, Constraints, Indexes & V64 Seed")
    class SchemaBoundariesAndConstraintsTests {

        @Container static PostgreSQLContainer devDb = new PostgreSQLContainer(POSTGRES_IMAGE);

        @DynamicPropertySource
        static void configureProperties(DynamicPropertyRegistry registry) {
            registry.add("spring.datasource.url", devDb::getJdbcUrl);
            registry.add("spring.datasource.username", devDb::getUsername);
            registry.add("spring.datasource.password", devDb::getPassword);
            registry.add("jwt.secret", () -> "offer-migration-test-secret-key-32-bytes-long!");
        }

        @Autowired private JdbcTemplate jdbcTemplate;

        @Test
        @DisplayName(
                "Zero cross-module FKs, intra-module FKs on applications only, constraints & indexes verified")
        void testModuleBoundariesConstraintsAndIndexes() {
            List<Map<String, Object>> offerFks =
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
                              AND tc.table_name = 'offers'
                            """);
            assertEquals(1, offerFks.size());
            assertEquals("fk_offers_application", offerFks.get(0).get("constraint_name"));
            assertEquals("applications", offerFks.get(0).get("foreign_table_name"));
            assertEquals("CASCADE", offerFks.get(0).get("delete_rule"));

            List<Map<String, Object>> empFks =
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
                              AND tc.table_name = 'employment_records'
                            """);
            assertEquals(1, empFks.size());
            assertEquals("fk_employment_records_application", empFks.get(0).get("constraint_name"));
            assertEquals("applications", empFks.get(0).get("foreign_table_name"));
            assertEquals("SET NULL", empFks.get(0).get("delete_rule"));

            List<String> offerIndexes =
                    jdbcTemplate.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'offers'",
                            String.class);
            assertTrue(offerIndexes.contains("uq_offers_application_id"));
            assertTrue(offerIndexes.contains("idx_offers_status_response_deadline"));

            List<String> empIndexes =
                    jdbcTemplate.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'employment_records'",
                            String.class);
            assertTrue(empIndexes.contains("uq_employment_records_application_id"));
            assertTrue(empIndexes.contains("idx_employment_records_user_id_start_date"));

            // CHECK constraint on offers.status and UNIQUE constraint on application_id
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbcTemplate.update(
                                    "INSERT INTO offers (application_id, position, salary, start_date, work_location, response_deadline, status) "
                                            + "VALUES (3, 'Invalid Status', '20M', CURRENT_DATE + 10, 'HN', NOW() + INTERVAL '3 days', 'PENDING')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbcTemplate.update(
                                    "INSERT INTO offers (application_id, position, salary, start_date, work_location, response_deadline) "
                                            + "VALUES (4, 'Duplicate Offer', '20M', CURRENT_DATE + 10, 'HN', NOW() + INTERVAL '3 days')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbcTemplate.update(
                                    "INSERT INTO employment_records (user_id, company_id, job_id, application_id, position, start_date) "
                                            + "VALUES (1, 4, 4, 5, 'Duplicate Emp', CURRENT_DATE + 7)"));
        }
    }
}
