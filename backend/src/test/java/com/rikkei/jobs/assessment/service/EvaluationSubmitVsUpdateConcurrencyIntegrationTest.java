package com.rikkei.jobs.assessment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.assessment.dto.request.UpdateEvaluationRequest;
import com.rikkei.jobs.assessment.model.Evaluation;
import com.rikkei.jobs.assessment.model.EvaluationCriteria;
import com.rikkei.jobs.assessment.model.EvaluationScore;
import com.rikkei.jobs.assessment.model.EvaluationStatus;
import com.rikkei.jobs.assessment.model.EvaluationTemplate;
import com.rikkei.jobs.assessment.repository.EvaluationCriteriaRepository;
import com.rikkei.jobs.assessment.repository.EvaluationRepository;
import com.rikkei.jobs.assessment.repository.EvaluationTemplateRepository;
import com.rikkei.jobs.candidate.model.EvidenceSource;
import com.rikkei.jobs.candidate.model.SkillEvidence;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("K11: Concurrent PUT vs POST /submit Integrity Integration Test")
class EvaluationSubmitVsUpdateConcurrencyIntegrationTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("jwt.secret", () -> "eval-put-vs-submit-concurrency-secret-key-32-bytes!");
    }

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private JwtService jwtService;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private EvaluationRepository evaluationRepository;
    @Autowired private EvaluationTemplateRepository templateRepository;
    @Autowired private EvaluationCriteriaRepository criteriaRepository;
    @Autowired private SkillEvidenceRepository skillEvidenceRepository;

    private MockMvc mockMvc;
    private User mentor1;
    private String mentorToken;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        mentor1 = userRepository.findByEmail("mentor1@rikkeijobs.test").orElseThrow();
        mentorToken = jwtService.generateToken(mentor1);
    }

    @Test
    @DisplayName(
            "Across 40 concurrent HTTP PUT-vs-submit races, submitted evaluation scores always match recorded skill_evidences")
    void testConcurrentPutVsSubmitNeverCorruptsSubmittedScores() throws Exception {
        EvaluationTemplate template =
                templateRepository.findAll().stream()
                        .filter(t -> Boolean.TRUE.equals(t.getActive()))
                        .findFirst()
                        .orElseThrow();
        List<EvaluationCriteria> criteria =
                criteriaRepository.findAllByTemplateIdWithSkill(template.getId());
        Long candidateUserId = 1L;
        Long mentorId = mentor1.getId();
        int iterations = 40;

        for (int iter = 0; iter < iterations; iter++) {
            Evaluation evaluation = new Evaluation();
            evaluation.setTemplate(template);
            evaluation.setUserId(candidateUserId);
            evaluation.setMentorId(mentorId);
            evaluation.setContext(template.getContext());
            evaluation.setStatus(EvaluationStatus.DRAFT);
            evaluation.setOverallComment("Initial comment " + iter);

            List<EvaluationScore> initialScores = new ArrayList<>();
            List<UpdateEvaluationRequest.ScoreRequest> putScores = new ArrayList<>();
            for (EvaluationCriteria c : criteria) {
                EvaluationScore es = new EvaluationScore();
                es.setEvaluation(evaluation);
                es.setCriterion(c);
                es.setScore(80);
                es.setComment("Initial 80");
                initialScores.add(es);
                putScores.add(new UpdateEvaluationRequest.ScoreRequest(c.getId(), 5, "Put 5"));
            }
            evaluation.setScores(initialScores);
            Evaluation saved = evaluationRepository.saveAndFlush(evaluation);
            Long evalId = saved.getId();

            String putBody =
                    objectMapper.writeValueAsString(new UpdateEvaluationRequest(null, putScores));

            try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
                CyclicBarrier barrier = new CyclicBarrier(2);
                CountDownLatch done = new CountDownLatch(2);
                AtomicInteger submitStatus = new AtomicInteger();
                AtomicInteger putStatus = new AtomicInteger();

                try {
                    pool.submit(
                            () -> {
                                try {
                                    barrier.await(5, TimeUnit.SECONDS);
                                    MvcResult res =
                                            mockMvc.perform(
                                                            post("/api/v1/evaluations/"
                                                                            + evalId
                                                                            + "/submit")
                                                                    .header(
                                                                            "Authorization",
                                                                            "Bearer "
                                                                                    + mentorToken))
                                                    .andReturn();
                                    submitStatus.set(res.getResponse().getStatus());
                                } catch (Exception ex) {
                                    throw new RuntimeException(ex);
                                } finally {
                                    done.countDown();
                                }
                            });

                    pool.submit(
                            () -> {
                                try {
                                    barrier.await(5, TimeUnit.SECONDS);
                                    MvcResult res =
                                            mockMvc.perform(
                                                            put("/api/v1/evaluations/" + evalId)
                                                                    .header(
                                                                            "Authorization",
                                                                            "Bearer " + mentorToken)
                                                                    .contentType(
                                                                            MediaType
                                                                                    .APPLICATION_JSON)
                                                                    .content(putBody))
                                                    .andReturn();
                                    putStatus.set(res.getResponse().getStatus());
                                } catch (Exception ex) {
                                    throw new RuntimeException(ex);
                                } finally {
                                    done.countDown();
                                }
                            });

                    assertTrue(done.await(15, TimeUnit.SECONDS));
                } finally {
                    pool.shutdownNow();
                }

                assertEquals(
                        200,
                        submitStatus.get(),
                        "Submit must succeed with 200 at iter "
                                + iter
                                + " (put="
                                + putStatus.get()
                                + ")");
                assertTrue(
                        putStatus.get() == 200 || putStatus.get() == 409,
                        "PUT status must be 200 (before submit) or 409 (after submit), got "
                                + putStatus.get());

                Evaluation reloaded =
                        evaluationRepository.findByIdWithDetails(evalId).orElseThrow();
                assertEquals(EvaluationStatus.SUBMITTED, reloaded.getStatus());

                List<SkillEvidence> evidences =
                        skillEvidenceRepository
                                .findByUserIdOrderByRecordedAtDesc(candidateUserId)
                                .stream()
                                .filter(
                                        e ->
                                                e.getSource() == EvidenceSource.MENTOR
                                                        && String.valueOf(evalId)
                                                                .equals(e.getSourceRef()))
                                .toList();
                assertEquals(criteria.size(), evidences.size());

                Map<Integer, BigDecimal> evidenceBySkillId =
                        evidences.stream()
                                .collect(
                                        Collectors.toMap(
                                                evidence -> evidence.getSkillId(),
                                                evidence -> evidence.getScore()));

                for (EvaluationScore s : reloaded.getScores()) {
                    Integer skillId = s.getCriterion().getSkill().getId();
                    BigDecimal recordedScore = evidenceBySkillId.get(skillId);
                    assertEquals(
                            0,
                            BigDecimal.valueOf(s.getScore()).compareTo(recordedScore),
                            "Iteration "
                                    + iter
                                    + ": stored score "
                                    + s.getScore()
                                    + " diverged from skill_evidence score "
                                    + recordedScore
                                    + " (putStatus="
                                    + putStatus.get()
                                    + ")");
                }
            }
        }
    }
}
