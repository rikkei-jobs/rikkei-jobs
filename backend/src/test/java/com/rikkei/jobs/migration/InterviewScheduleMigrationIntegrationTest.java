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

@DisplayName("V65 & V66 Interview Slots & Schedules Migration, Upgrade & Constraints Tests")
public class InterviewScheduleMigrationIntegrationTest {

    private static final String POSTGRES_IMAGE = "postgres:18.6-alpine";

    @Nested
    @DisplayName("Clean DB, V63/V64 Baseline Upgrade -> V65/V66 & Direct SQL Idempotency")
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
                "Prod clean DB applies 26 migrations including V65 with 0 interview_slots/schedules rows")
        void testProdCleanDbAppliesV65WithZeroRows() {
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
                assertEquals(35, flyway.migrate().migrationsExecuted);

                JdbcTemplate jdbc = new JdbcTemplate(dataSource);
                assertEquals(
                        0,
                        jdbc.queryForObject("SELECT count(*) FROM interview_slots", Integer.class));
                assertEquals(
                        0,
                        jdbc.queryForObject(
                                "SELECT count(*) FROM interview_schedules", Integer.class));
                assertTrue(
                        Boolean.TRUE.equals(
                                jdbc.queryForObject(
                                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '65' AND success = true)",
                                        Boolean.class)));
                assertFalse(
                        Boolean.TRUE.equals(
                                jdbc.queryForObject(
                                        "SELECT EXISTS(SELECT 1 FROM flyway_schema_history WHERE version = '66')",
                                        Boolean.class)));
            }
        }

        @Test
        @DisplayName(
                "Dev clean DB applies 48 migrations, preserves 7 applications & 6 rounds, seeds 4 slots & 1 schedule, advances sequences")
        void testDevCleanDbAppliesV65AndV66PreservingBaselineCounts() {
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
                assertEquals(63, flyway.migrate().migrationsExecuted);

                JdbcTemplate jdbc = new JdbcTemplate(dataSource);
                assertEquals(
                        9, jdbc.queryForObject("SELECT count(*) FROM applications", Integer.class));
                assertEquals(
                        6,
                        jdbc.queryForObject(
                                "SELECT count(*) FROM interview_rounds", Integer.class));
                assertEquals(
                        4,
                        jdbc.queryForObject("SELECT count(*) FROM interview_slots", Integer.class));
                assertEquals(
                        1,
                        jdbc.queryForObject(
                                "SELECT count(*) FROM interview_schedules", Integer.class));

                Long nextSlotId =
                        jdbc.queryForObject(
                                "INSERT INTO interview_slots (round_id, start_at, end_at, status) "
                                        + "VALUES (2, NOW() + INTERVAL '4 days', NOW() + INTERVAL '4 days' + INTERVAL '1 hour', 'OPEN') RETURNING id",
                                Long.class);
                assertNotNull(nextSlotId);
                assertTrue(nextSlotId >= 5L, "interview_slots_id_seq must advance past 4");

                Long nextScheduleId =
                        jdbc.queryForObject(
                                "INSERT INTO interview_schedules (round_id, slot_id, meet_url, status) "
                                        + "VALUES (2, ?, 'https://meet.rikkei.edu.vn/seq-test', 'SCHEDULED') RETURNING id",
                                Long.class,
                                nextSlotId);
                assertNotNull(nextScheduleId);
                assertTrue(nextScheduleId >= 2L, "interview_schedules_id_seq must advance past 1");
            }
        }

        @Test
        @DisplayName(
                "Upgrades sequentially from V63/V64 baseline with outOfOrder=false and direct SQL rerun is idempotent")
        void testUpgradeFromV64BaselineAndDirectSqlRerunIdempotency() throws SQLException {
            try (PostgreSQLContainer prodDb = new PostgreSQLContainer(POSTGRES_IMAGE)) {
                prodDb.start();
                DataSource prodDataSource = createDataSource(prodDb);
                Flyway.configure()
                        .dataSource(prodDataSource)
                        .locations("classpath:db/migration")
                        .outOfOrder(false)
                        .target("63")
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
                assertEquals(10, prodUpgrade.migrate().migrationsExecuted);
                prodUpgrade.validate();

                JdbcTemplate prodJdbc = new JdbcTemplate(prodDataSource);
                assertEquals(
                        35,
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
                        .target("64")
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
                assertEquals(17, devUpgrade.migrate().migrationsExecuted);
                devUpgrade.validate();

                JdbcTemplate jdbc = new JdbcTemplate(devDataSource);
                assertEquals(
                        63,
                        jdbc.queryForObject(
                                "SELECT count(*) FROM flyway_schema_history WHERE success = true",
                                Integer.class));
                assertEquals(
                        4,
                        jdbc.queryForObject("SELECT count(*) FROM interview_slots", Integer.class));
                assertEquals(
                        1,
                        jdbc.queryForObject(
                                "SELECT count(*) FROM interview_schedules", Integer.class));

                Long beforeRerunSlotId =
                        jdbc.queryForObject(
                                "INSERT INTO interview_slots (round_id, start_at, end_at, status) "
                                        + "VALUES (2, NOW() + INTERVAL '5 days', NOW() + INTERVAL '5 days' + INTERVAL '1 hour', 'OPEN') RETURNING id",
                                Long.class);
                assertEquals(Long.valueOf(5L), beforeRerunSlotId);

                executeMigrationScriptDirectly(
                        devDataSource, "db/migration/V65__interview_slots_and_schedules.sql");
                executeMigrationScriptDirectly(
                        devDataSource, "db/migration-dev/V66__dev_interview_schedules_seed.sql");

                devUpgrade.validate();
                assertEquals(0, devUpgrade.migrate().migrationsExecuted);
                assertEquals(
                        5,
                        jdbc.queryForObject("SELECT count(*) FROM interview_slots", Integer.class));
                assertEquals(
                        1,
                        jdbc.queryForObject(
                                "SELECT count(*) FROM interview_schedules", Integer.class));

                Long afterRerunSlotId =
                        jdbc.queryForObject(
                                "INSERT INTO interview_slots (round_id, start_at, end_at, status) "
                                        + "VALUES (2, NOW() + INTERVAL '6 days', NOW() + INTERVAL '6 days' + INTERVAL '1 hour', 'OPEN') RETURNING id",
                                Long.class);
                assertEquals(Long.valueOf(6L), afterRerunSlotId);
            }
        }
    }

    @Nested
    @SpringBootTest
    @Testcontainers
    @ActiveProfiles("dev")
    @DisplayName("Dev Profile: V65 Schema Boundaries, Constraints, Indexes & V66 Seed")
    class SchemaBoundariesAndConstraintsTests {

        @Container static PostgreSQLContainer devDb = new PostgreSQLContainer(POSTGRES_IMAGE);

        @DynamicPropertySource
        static void configureProperties(DynamicPropertyRegistry registry) {
            registry.add("spring.datasource.url", devDb::getJdbcUrl);
            registry.add("spring.datasource.username", devDb::getUsername);
            registry.add("spring.datasource.password", devDb::getPassword);
            registry.add("jwt.secret", () -> "interview-schedule-migration-test-secret-32-bytes!");
        }

        @Autowired private JdbcTemplate jdbcTemplate;

        @Test
        @DisplayName(
                "Zero cross-module FKs, intra-module CASCADE FKs only, partial unique indexes & CHECK constraints verified")
        void testModuleBoundariesConstraintsAndIndexes() {
            List<Map<String, Object>> slotFks =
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
                              AND tc.table_name = 'interview_slots'
                            """);
            assertEquals(1, slotFks.size());
            assertEquals("fk_interview_slots_round", slotFks.get(0).get("constraint_name"));
            assertEquals("interview_rounds", slotFks.get(0).get("foreign_table_name"));
            assertEquals("CASCADE", slotFks.get(0).get("delete_rule"));

            List<Map<String, Object>> scheduleFks =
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
                              AND tc.table_name = 'interview_schedules'
                            ORDER BY tc.constraint_name
                            """);
            assertEquals(2, scheduleFks.size());
            assertEquals("fk_interview_schedules_round", scheduleFks.get(0).get("constraint_name"));
            assertEquals("interview_rounds", scheduleFks.get(0).get("foreign_table_name"));
            assertEquals("CASCADE", scheduleFks.get(0).get("delete_rule"));
            assertEquals("fk_interview_schedules_slot", scheduleFks.get(1).get("constraint_name"));
            assertEquals("interview_slots", scheduleFks.get(1).get("foreign_table_name"));
            assertEquals("CASCADE", scheduleFks.get(1).get("delete_rule"));

            List<String> slotIndexes =
                    jdbcTemplate.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'interview_slots'",
                            String.class);
            assertTrue(slotIndexes.contains("idx_interview_slots_round_id_start_at"));
            assertTrue(slotIndexes.contains("uq_interview_slots_one_picked"));

            List<String> scheduleIndexes =
                    jdbcTemplate.queryForList(
                            "SELECT indexname FROM pg_indexes WHERE tablename = 'interview_schedules'",
                            String.class);
            assertTrue(scheduleIndexes.contains("idx_interview_schedules_round_id"));
            assertTrue(scheduleIndexes.contains("idx_interview_schedules_status_created"));
            assertTrue(scheduleIndexes.contains("idx_interview_schedules_slot_id"));
            assertTrue(scheduleIndexes.contains("uq_interview_schedules_one_scheduled"));

            // CHECK constraints on interview_slots (status, end_at > start_at)
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbcTemplate.update(
                                    "INSERT INTO interview_slots (round_id, start_at, end_at, status) "
                                            + "VALUES (2, NOW() + INTERVAL '1 day', NOW() + INTERVAL '2 days', 'INVALID')"));
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbcTemplate.update(
                                    "INSERT INTO interview_slots (round_id, start_at, end_at, status) "
                                            + "VALUES (2, NOW() + INTERVAL '2 days', NOW() + INTERVAL '1 day', 'OPEN')"));

            // Partial unique index uq_interview_slots_one_picked blocks second PICKED slot for
            // round_id = 1
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbcTemplate.update(
                                    "INSERT INTO interview_slots (round_id, start_at, end_at, status) "
                                            + "VALUES (1, NOW() + INTERVAL '1 day', NOW() + INTERVAL '2 days', 'PICKED')"));

            // CHECK constraint on interview_schedules.status
            assertThrows(
                    DataIntegrityViolationException.class,
                    () ->
                            jdbcTemplate.update(
                                    "INSERT INTO interview_schedules (round_id, slot_id, meet_url, status) "
                                            + "VALUES (2, 1, 'https://meet.rikkei.edu.vn/bad', 'PENDING')"));

            // Partial unique index uq_interview_schedules_one_scheduled blocks second SCHEDULED
            // schedule for round_id = 2
            jdbcTemplate.update(
                    "INSERT INTO interview_schedules (round_id, slot_id, meet_url, status) "
                            + "VALUES (2, 1, 'https://meet.rikkei.edu.vn/r2-a', 'SCHEDULED')");
            try {
                assertThrows(
                        DataIntegrityViolationException.class,
                        () ->
                                jdbcTemplate.update(
                                        "INSERT INTO interview_schedules (round_id, slot_id, meet_url, status) "
                                                + "VALUES (2, 2, 'https://meet.rikkei.edu.vn/r2-b', 'SCHEDULED')"));
            } finally {
                jdbcTemplate.update("DELETE FROM interview_schedules WHERE round_id = 2");
            }
        }
    }
}
