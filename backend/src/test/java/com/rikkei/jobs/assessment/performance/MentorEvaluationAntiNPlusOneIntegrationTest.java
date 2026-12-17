package com.rikkei.jobs.assessment.performance;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.rikkei.jobs.assessment.dto.response.MentorCandidateSummaryResponse;
import com.rikkei.jobs.assessment.dto.response.MentorEvaluationTasksResponse;
import com.rikkei.jobs.assessment.model.EvaluationContext;
import com.rikkei.jobs.assessment.service.MentorEvaluationService;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.internship.model.Internship;
import com.rikkei.jobs.internship.repository.InternshipRepository;
import jakarta.persistence.EntityManagerFactory;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("DG-04 Mentor Evaluation & Internship Anti-N+1 Statement Count Tests")
class MentorEvaluationAntiNPlusOneIntegrationTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("jwt.secret", () -> "dg04-anti-n1-statement-count-secret-key-32-bytes!");
    }

    @Autowired private MentorEvaluationService mentorEvaluationService;
    @Autowired private InternshipRepository internshipRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private EntityManagerFactory entityManagerFactory;
    @Autowired private PlatformTransactionManager transactionManager;

    private Statistics statistics;
    private User mentor1;
    private User candidate1;

    @BeforeEach
    void setUp() {
        SessionFactory sf = entityManagerFactory.unwrap(SessionFactory.class);
        statistics = sf.getStatistics();
        statistics.setStatisticsEnabled(true);
        mentor1 = userRepository.findByEmail("mentor1@rikkeijobs.test").orElseThrow();
        candidate1 = userRepository.findByEmail("candidate1@rikkeijobs.test").orElseThrow();
    }

    @Test
    @DisplayName(
            "K15: getEvaluationTasks(INTERNSHIP) runs O(1) SQL statements regardless of internship count")
    void testGetInternshipTasksStatementCountIsConstant() {
        String mentorEmail = "n1-intern-mentor@rikkeijobs.test";
        Long mentorId = insertTempUser(mentorEmail, "N1 Internship Mentor", 3);

        insertInternshipWithTasks(candidate1.getId(), "N1-BATCH-1", mentorEmail, 2);
        insertInternshipWithTasks(2L, "N1-BATCH-2", mentorEmail, 2);

        statistics.clear();
        long beforeSmall = statistics.getPrepareStatementCount();
        MentorEvaluationTasksResponse smallRes =
                mentorEvaluationService.getEvaluationTasks(
                        mentorId, mentorEmail, EvaluationContext.INTERNSHIP, null);
        long smallStatements = statistics.getPrepareStatementCount() - beforeSmall;
        assertEquals(2, smallRes.total());
        assertTrue(
                smallStatements <= 4,
                "Expected <= 4 statements for 2 internships, got " + smallStatements);

        for (int i = 3; i <= 10; i++) {
            insertInternshipWithTasks((i % 3) + 1L, "N1-BATCH-" + i, mentorEmail, 3);
        }

        statistics.clear();
        long beforeLarge = statistics.getPrepareStatementCount();
        MentorEvaluationTasksResponse largeRes =
                mentorEvaluationService.getEvaluationTasks(
                        mentorId, mentorEmail, EvaluationContext.INTERNSHIP, null);
        long largeStatements = statistics.getPrepareStatementCount() - beforeLarge;
        assertEquals(10, largeRes.total());
        assertEquals(
                smallStatements,
                largeStatements,
                "Statement count must stay constant O(1) when internships grow 5x");
    }

    @Test
    @DisplayName(
            "K15: getEvaluationTasks(INTERVIEW) runs O(1) SQL statements regardless of interview round count")
    void testGetInterviewTasksStatementCountIsConstant() {
        String mentorEmail = "n1-interview-mentor@rikkeijobs.test";
        Long mentorId = insertTempUser(mentorEmail, "N1 Interview Mentor", 3);

        jdbcTemplate.update(
                """
                INSERT INTO interview_rounds (application_id, round_no, name, interviewer_email, scheduled_at, result, version)
                VALUES (1, 1, 'N1 Round 1', ?, NOW(), 'PENDING', 0)
                """,
                mentorEmail);

        statistics.clear();
        long beforeSmall = statistics.getPrepareStatementCount();
        MentorEvaluationTasksResponse smallRes =
                mentorEvaluationService.getEvaluationTasks(
                        mentorId, mentorEmail, EvaluationContext.INTERVIEW, null);
        long smallStatements = statistics.getPrepareStatementCount() - beforeSmall;
        assertEquals(1, smallRes.total());
        assertTrue(
                smallStatements <= 5,
                "Expected <= 5 statements for 1 round, got " + smallStatements);

        for (int r = 2; r <= 8; r++) {
            jdbcTemplate.update(
                    """
                    INSERT INTO interview_rounds (application_id, round_no, name, interviewer_email, scheduled_at, result, version)
                    VALUES (1, ?, ?, ?, NOW(), 'PENDING', 0)
                    """,
                    r,
                    "N1 Round " + r,
                    mentorEmail);
        }

        statistics.clear();
        long beforeLarge = statistics.getPrepareStatementCount();
        MentorEvaluationTasksResponse largeRes =
                mentorEvaluationService.getEvaluationTasks(
                        mentorId, mentorEmail, EvaluationContext.INTERVIEW, null);
        long largeStatements = statistics.getPrepareStatementCount() - beforeLarge;
        assertEquals(8, largeRes.total());
        assertEquals(
                smallStatements,
                largeStatements,
                "Statement count must stay constant O(1) when rounds grow 8x");
    }

    @Test
    @DisplayName(
            "K14/K15: getCandidateSummary executes O(1) statements without N+1 per skill or task")
    void testGetCandidateSummaryStatementCountIsConstant() {
        String batchId = "N1-SUMMARY-BATCH";
        insertInternshipWithTasks(candidate1.getId(), batchId, mentor1.getEmail(), 5);

        statistics.clear();
        long before = statistics.getPrepareStatementCount();
        MentorCandidateSummaryResponse summary =
                mentorEvaluationService.getCandidateSummary(
                        mentor1.getId(),
                        mentor1.getEmail(),
                        EvaluationContext.INTERNSHIP,
                        candidate1.getId(),
                        batchId,
                        null);
        long statements = statistics.getPrepareStatementCount() - before;

        assertEquals(5, summary.internshipTasks().size());
        assertFalse(summary.skills().isEmpty());
        assertTrue(
                statements <= 5,
                "Expected <= 5 statements for candidate summary, got " + statements);
    }

    @Test
    @DisplayName(
            "K15: InternshipRepository.findAllByUserIdOrderBySyncedAtDesc loads tasks in 1 query via @EntityGraph")
    void testInternshipRepositoryEntityGraphLoadsTasksInOneQuery() {
        insertInternshipWithTasks(candidate1.getId(), "N1-GRAPH-1", mentor1.getEmail(), 3);
        insertInternshipWithTasks(candidate1.getId(), "N1-GRAPH-2", mentor1.getEmail(), 3);

        TransactionTemplate readOnlyTx = new TransactionTemplate(transactionManager);
        readOnlyTx.setReadOnly(true);

        readOnlyTx.executeWithoutResult(
                status -> {
                    statistics.clear();
                    long before = statistics.getPrepareStatementCount();
                    List<Internship> internships =
                            internshipRepository.findAllByUserIdOrderBySyncedAtDesc(
                                    candidate1.getId());
                    assertTrue(internships.size() >= 2);
                    int totalTasks = internships.stream().mapToInt(i -> i.getTasks().size()).sum();
                    long statements = statistics.getPrepareStatementCount() - before;

                    assertTrue(totalTasks >= 6);
                    assertEquals(
                            1L,
                            statements,
                            "@EntityGraph on InternshipRepository must load internships + tasks in exactly 1 SQL query");
                });
    }

    @Test
    @DisplayName(
            "Option B Decision 1: getEvaluationTasks(INTERNSHIP) resolves legacy numeric batchId in O(1) statements (<= 4)")
    void testGetInternshipTasksWithLegacyBatchIdRunsInConstantStatements() {
        String mentorEmail = "n1-legacy-mentor@rikkeijobs.test";
        Long mentorId = insertTempUser(mentorEmail, "N1 Legacy Mentor", 3);
        insertInternshipWithTasks(2L, "N1-LEGACY-BATCH", mentorEmail, 2);

        Long templateId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM evaluation_templates WHERE context = 'INTERNSHIP' LIMIT 1",
                        Long.class);
        jdbcTemplate.update(
                """
                INSERT INTO evaluations (template_id, user_id, mentor_id, context, batch_id, status, overall_comment, submitted_at, version)
                VALUES (?, 2, ?, 'INTERNSHIP', '1', 'SUBMITTED', 'Legacy', NOW(), 0)
                """,
                templateId,
                mentorId);

        statistics.clear();
        long before = statistics.getPrepareStatementCount();
        MentorEvaluationTasksResponse res =
                mentorEvaluationService.getEvaluationTasks(
                        mentorId, mentorEmail, EvaluationContext.INTERNSHIP, null);
        long statements = statistics.getPrepareStatementCount() - before;

        assertEquals(1, res.total());
        assertEquals(0L, res.remainingCount());
        assertEquals("SUBMITTED", res.items().getFirst().status());
        assertTrue(
                statements <= 4,
                "Expected <= 4 statements for legacy batch resolution, got " + statements);
    }

    private Long insertTempUser(String email, String fullName, int roleId) {
        return jdbcTemplate.queryForObject(
                """
                INSERT INTO users (email, password_hash, full_name, role_id, must_change_password)
                VALUES (?, '$2a$10$iF1sNO/MFRBek.CSybegFe9uF2cIZyQYJhMJRRwVqpNrstfVjjS9a', ?, ?, FALSE)
                RETURNING id
                """,
                Long.class,
                email,
                fullName,
                roleId);
    }

    private void insertInternshipWithTasks(
            Long userId, String batchId, String mentorEmail, int taskCount) {
        Long internshipId =
                jdbcTemplate.queryForObject(
                        """
                        INSERT INTO internships (user_id, batch_id, batch_name, mentor_email, start_date, end_date, synced_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT (user_id, batch_id) DO UPDATE SET mentor_email = EXCLUDED.mentor_email
                        RETURNING id
                        """,
                        Long.class,
                        userId,
                        batchId,
                        "Batch " + batchId,
                        mentorEmail,
                        LocalDate.of(2026, 9, 1),
                        LocalDate.of(2026, 12, 31),
                        OffsetDateTime.now());
        for (int t = 1; t <= taskCount; t++) {
            jdbcTemplate.update(
                    """
                    INSERT INTO internship_tasks (internship_id, title, accepted_score, accepted_at)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT (internship_id, title) DO NOTHING
                    """,
                    internshipId,
                    "Task " + t,
                    BigDecimal.valueOf(85 + t),
                    OffsetDateTime.now());
        }
    }
}
