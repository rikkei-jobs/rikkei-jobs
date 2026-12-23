package com.rikkei.jobs.recruitment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.company.dto.JobSkillRequirementDto;
import com.rikkei.jobs.recruitment.dto.JobMatchSkillItemDto;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("DN-06 MatchScoreFormula Unit Tests")
class MatchScoreFormulaTest {

    @Test
    @DisplayName(
            "Example 1 (candidate1 + Job #1): computes 85, belowMinimum=false, 4 met & DOCKER missing")
    void example1Candidate1WithJob1MatchesHandCalculation() {
        List<JobSkillRequirementDto> requirements =
                List.of(
                        new JobSkillRequirementDto("DOCKER", "Đóng gói ứng dụng Docker", 60, false),
                        new JobSkillRequirementDto("REST_API", "Thiết kế REST API", 70, false),
                        new JobSkillRequirementDto("SQL", "Cơ sở dữ liệu SQL", 60, true),
                        new JobSkillRequirementDto("SPRING_BOOT", "Spring Boot", 70, true),
                        new JobSkillRequirementDto("JAVA", "Lập trình Java", 75, true));
        List<CandidateSkillScoreDto> verifiedScores =
                List.of(
                        new CandidateSkillScoreDto("JAVA", 80),
                        new CandidateSkillScoreDto("SPRING_BOOT", 80),
                        new CandidateSkillScoreDto("SQL", 80),
                        new CandidateSkillScoreDto("REST_API", 75));

        MatchScoreFormula.ComputedMatch result =
                MatchScoreFormula.compute(requirements, verifiedScores);

        assertEquals(85, result.score());
        assertFalse(result.belowMinimum());
        assertEquals(4, result.met().size());
        assertEquals(
                List.of("JAVA", "SPRING_BOOT", "SQL", "REST_API"),
                result.met().stream().map(JobMatchSkillItemDto::skillCode).toList());
        assertEquals(1, result.missing().size());
        JobMatchSkillItemDto missingDocker = result.missing().getFirst();
        assertEquals("DOCKER", missingDocker.skillCode());
        assertEquals("Đóng gói ứng dụng Docker", missingDocker.skill());
        assertFalse(missingDocker.required());
        assertEquals(60, missingDocker.minScore());
        assertEquals(0, missingDocker.candidateScore());
        assertEquals(60, missingDocker.gap());
    }

    @Test
    @DisplayName("Example 2: required skill below 50% minScore triggers belowMinimum=true")
    void example2RequiredSkillBelowHalfMinScoreTriggersBelowMinimum() {
        List<JobSkillRequirementDto> requirements =
                List.of(
                        new JobSkillRequirementDto("JAVA", "Lập trình Java", 80, true),
                        new JobSkillRequirementDto("SPRING_BOOT", "Spring Boot", 80, true),
                        new JobSkillRequirementDto("GIT", "Quản lý mã nguồn Git", 50, false));
        List<CandidateSkillScoreDto> verifiedScores =
                List.of(
                        new CandidateSkillScoreDto("JAVA", 30),
                        new CandidateSkillScoreDto("SPRING_BOOT", 60),
                        new CandidateSkillScoreDto("GIT", 50));

        MatchScoreFormula.ComputedMatch result =
                MatchScoreFormula.compute(requirements, verifiedScores);

        assertEquals(69, result.score());
        assertTrue(result.belowMinimum());
        assertEquals(
                List.of("GIT"),
                result.met().stream().map(JobMatchSkillItemDto::skillCode).toList());
        assertEquals(
                List.of("JAVA", "SPRING_BOOT"),
                result.missing().stream().map(JobMatchSkillItemDto::skillCode).toList());
        assertEquals(50, result.missing().get(0).gap());
        assertEquals(20, result.missing().get(1).gap());
    }

    @Test
    @DisplayName(
            "Example 3: no preferred skills uses 100 * avg(required) and exact 50% is NOT belowMinimum")
    void example3NoPreferredSkillsAndExactHalfBoundary() {
        List<JobSkillRequirementDto> requirements =
                List.of(
                        new JobSkillRequirementDto("JAVA", "Lập trình Java", 80, true),
                        new JobSkillRequirementDto("SQL", "Cơ sở dữ liệu SQL", 60, true));
        List<CandidateSkillScoreDto> verifiedScores =
                List.of(
                        new CandidateSkillScoreDto("JAVA", 40),
                        new CandidateSkillScoreDto("SQL", 60));

        MatchScoreFormula.ComputedMatch result =
                MatchScoreFormula.compute(requirements, verifiedScores);

        assertEquals(75, result.score());
        assertFalse(result.belowMinimum());
        assertEquals(
                List.of("SQL"),
                result.met().stream().map(JobMatchSkillItemDto::skillCode).toList());
        assertEquals(
                List.of("JAVA"),
                result.missing().stream().map(JobMatchSkillItemDto::skillCode).toList());
    }

    @Test
    @DisplayName("Exact 50% boundary checks for even and odd minScore")
    void exactFiftyPercentBoundaryForEvenAndOddMinScore() {
        assertFalse(
                MatchScoreFormula.compute(
                                List.of(new JobSkillRequirementDto("JAVA", "Java", 70, true)),
                                List.of(new CandidateSkillScoreDto("JAVA", 35)))
                        .belowMinimum());
        assertTrue(
                MatchScoreFormula.compute(
                                List.of(new JobSkillRequirementDto("JAVA", "Java", 70, true)),
                                List.of(new CandidateSkillScoreDto("JAVA", 34)))
                        .belowMinimum());

        assertFalse(
                MatchScoreFormula.compute(
                                List.of(new JobSkillRequirementDto("JAVA", "Java", 75, true)),
                                List.of(new CandidateSkillScoreDto("JAVA", 38)))
                        .belowMinimum());
        assertTrue(
                MatchScoreFormula.compute(
                                List.of(new JobSkillRequirementDto("JAVA", "Java", 75, true)),
                                List.of(new CandidateSkillScoreDto("JAVA", 37)))
                        .belowMinimum());
    }

    @Test
    @DisplayName(
            "Example 4: candidate with zero verified skills scores 0 with all JD skills missing")
    void example4NoVerifiedSkillsScoresZero() {
        List<JobSkillRequirementDto> requirements =
                List.of(
                        new JobSkillRequirementDto("JAVA", "Lập trình Java", 75, true),
                        new JobSkillRequirementDto("DOCKER", "Docker", 60, false));

        MatchScoreFormula.ComputedMatch result = MatchScoreFormula.compute(requirements, List.of());

        assertEquals(0, result.score());
        assertTrue(result.belowMinimum());
        assertTrue(result.met().isEmpty());
        assertEquals(2, result.missing().size());
        assertEquals("JAVA", result.missing().get(0).skillCode());
        assertEquals(75, result.missing().get(0).gap());
        assertEquals("DOCKER", result.missing().get(1).skillCode());
        assertEquals(60, result.missing().get(1).gap());
    }

    @Test
    @DisplayName(
            "Zero minScore treats skill ratio as 1.0 without divide-by-zero and belowMinimum=false")
    void zeroMinScoreAvoidsDivisionByZero() {
        List<JobSkillRequirementDto> requirements =
                List.of(new JobSkillRequirementDto("JAVA", "Lập trình Java", 0, true));

        MatchScoreFormula.ComputedMatch result = MatchScoreFormula.compute(requirements, List.of());

        assertEquals(100, result.score());
        assertFalse(result.belowMinimum());
        assertEquals(1, result.met().size());
        assertTrue(result.missing().isEmpty());
    }

    @Test
    @DisplayName(
            "Preferred-only JD uses 100 * avg(preferred) with belowMinimum=false; empty JD returns 0")
    void preferredOnlyAndEmptyJdEdgeCases() {
        MatchScoreFormula.ComputedMatch preferredOnly =
                MatchScoreFormula.compute(
                        List.of(new JobSkillRequirementDto("DOCKER", "Docker", 80, false)),
                        List.of(new CandidateSkillScoreDto("DOCKER", 20)));
        assertEquals(25, preferredOnly.score());
        assertFalse(preferredOnly.belowMinimum());

        MatchScoreFormula.ComputedMatch emptyJd = MatchScoreFormula.compute(List.of(), List.of());
        assertEquals(0, emptyJd.score());
        assertFalse(emptyJd.belowMinimum());
        assertTrue(emptyJd.met().isEmpty());
        assertTrue(emptyJd.missing().isEmpty());
    }
}
