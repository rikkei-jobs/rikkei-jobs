package com.rikkei.jobs.migration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** NT-08: the production schema itself must refuse bad data, whatever the application does. */
@Testcontainers
class DatabaseConstraintIntegrationTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @BeforeAll
    static void migrate() {
        Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .locations("classpath:db/migration", "classpath:db/migration-dev")
                .load()
                .migrate();
    }

    @ParameterizedTest(name = "{0}")
    @DisplayName("bad rows are rejected by the database")
    @CsvSource(
            delimiter = '|',
            textBlock =
                    """
                    duplicate email|23505|INSERT INTO users (email, full_name, role_id) SELECT email, 'x', role_id FROM users LIMIT 1
                    unknown role|23503|INSERT INTO users (email, full_name, role_id) VALUES ('nt08@x.test', 'x', 999)
                    missing name|23502|INSERT INTO users (email, role_id) SELECT 'nt08@x.test', id FROM roles LIMIT 1
                    unknown user status|23514|UPDATE users SET status = 'GONE'
                    duplicate JD skill|23505|INSERT INTO job_skills (job_id, skill_code, required_level) SELECT job_id, skill_code, 1 FROM job_skills LIMIT 1
                    JD skill without a JD|23503|INSERT INTO job_skills (job_id, skill_code, required_level) VALUES (999999, 'JAVA', 50)
                    skill level over 100|23514|UPDATE job_skills SET required_level = 101
                    unknown application status|23514|UPDATE applications SET status = 'MAYBE'
                    verified score over 100|23514|INSERT INTO skill_scores (user_id, skill_id, verified_score) SELECT 999, id, 101 FROM skills LIMIT 1
                    match score below 0|23514|INSERT INTO match_scores (job_id, user_id, score, detail) VALUES (1, 1, -1, '{}')
                    """)
    void rejects(String name, String sqlState, String sql) throws SQLException {
        try (Connection connection =
                        DriverManager.getConnection(
                                postgres.getJdbcUrl(),
                                postgres.getUsername(),
                                postgres.getPassword());
                Statement statement = connection.createStatement()) {
            connection.setAutoCommit(false);
            SQLException error = assertThrows(SQLException.class, () -> statement.execute(sql));
            connection.rollback();
            assertEquals(sqlState, error.getSQLState(), error.getMessage());
        }
    }
}
