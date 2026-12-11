package com.rikkei.jobs.assessment.repository;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.rikkei.jobs.assessment.model.Skill;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Repository;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(properties = {"app.sync.on-open-enabled=false", "app.sync.nightly-cron=-"})
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("Spring Data JPA Repository Exception Translation Proof (Without @Repository)")
class RepositoryExceptionTranslationIntegrationTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("jwt.secret", () -> "repo-exception-translation-test-secret-32b!");
    }

    @Autowired private SkillRepository skillRepository;
    @Autowired private PlatformTransactionManager transactionManager;

    @Test
    @DisplayName(
            "Spring Data JPA repository interface without @Repository translates PostgreSQL unique constraint violations into DataIntegrityViolationException")
    void duplicateUniqueConstraintTranslatesToDataIntegrityViolationException() {
        assertFalse(
                SkillRepository.class.isAnnotationPresent(Repository.class),
                "SkillRepository interface must not carry @Repository");

        TransactionTemplate txTemplate = new TransactionTemplate(transactionManager);
        Skill duplicateSkill =
                new Skill(
                        "JAVA",
                        "Java Trùng Lặp",
                        "Duplicate Java",
                        "0-100",
                        "Triggers unique constraint on skills.code");

        assertThrows(
                DataIntegrityViolationException.class,
                () ->
                        txTemplate.executeWithoutResult(
                                status -> skillRepository.saveAndFlush(duplicateSkill)));
    }
}
