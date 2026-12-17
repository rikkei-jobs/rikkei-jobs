package com.rikkei.jobs.company.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.common.exception.ValidationException;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName(
        "PublicJobSearchNormalizer Unit Tests (Vietnamese Accent Folding, Validation & Escaping)")
class PublicJobSearchNormalizerTest {

    @Mock private SkillCatalogService skillCatalogService;

    @Test
    @DisplayName(
            "PostgreSQL translate() mapping strings have exact 134 chars and no LIKE wildcards")
    void translateConstantsHaveExactLengthAndNoLikeWildcards() {
        assertEquals(134, PublicJobSearchNormalizer.PG_TRANSLATE_FROM.length());
        assertEquals(134, PublicJobSearchNormalizer.PG_TRANSLATE_TO.length());
        assertFalse(PublicJobSearchNormalizer.PG_TRANSLATE_FROM.contains("!"));
        assertFalse(PublicJobSearchNormalizer.PG_TRANSLATE_FROM.contains("%"));
        assertFalse(PublicJobSearchNormalizer.PG_TRANSLATE_FROM.contains("_"));
        assertFalse(PublicJobSearchNormalizer.PG_TRANSLATE_TO.contains("!"));
        assertFalse(PublicJobSearchNormalizer.PG_TRANSLATE_TO.contains("%"));
        assertFalse(PublicJobSearchNormalizer.PG_TRANSLATE_TO.contains("_"));
    }

    @Test
    @DisplayName(
            "normalizeSearchPattern folds accented, unaccented, uppercase, NFD, and d/D consistently")
    void normalizeSearchPatternFoldsVietnameseAccentsAndCase() {
        assertNull(PublicJobSearchNormalizer.normalizeSearchPattern(null));
        assertNull(PublicJobSearchNormalizer.normalizeSearchPattern("   \t  "));

        assertEquals("%ky su%", PublicJobSearchNormalizer.normalizeSearchPattern("ky su"));
        assertEquals("%ky su%", PublicJobSearchNormalizer.normalizeSearchPattern("KY SU"));
        assertEquals("%ky su%", PublicJobSearchNormalizer.normalizeSearchPattern("Kỹ sư"));
        assertEquals("%ky su%", PublicJobSearchNormalizer.normalizeSearchPattern("  KỸ SƯ  "));
        // NFD decomposed form: y + combining tilde, u + combining horn
        assertEquals(
                "%ky su%", PublicJobSearchNormalizer.normalizeSearchPattern("Ky\u0303 su\u031B"));
        assertEquals("%da nang%", PublicJobSearchNormalizer.normalizeSearchPattern("Đà Nẵng"));
        assertEquals("%da nang%", PublicJobSearchNormalizer.normalizeSearchPattern("ĐÀ NẴNG"));
        assertEquals("%ha noi%", PublicJobSearchNormalizer.normalizeSearchPattern("Hà Nội"));
        assertEquals(
                "%e o e a u y d%",
                PublicJobSearchNormalizer.normalizeSearchPattern("Ể Ỗ Ễ Ặ Ự Ỵ Đ"));
    }

    @Test
    @DisplayName(
            "normalizeSearchPattern escapes !, %, _ wildcards and preserves SQLi literals safely")
    void normalizeSearchPatternEscapesWildcardsAndRejectsOver120Chars() {
        assertEquals(
                "%100!% java!!!_dev%",
                PublicJobSearchNormalizer.normalizeSearchPattern("100% Java!_Dev"));
        assertEquals(
                "%' or 1=1 --%", PublicJobSearchNormalizer.normalizeSearchPattern("' OR 1=1 --"));

        String maxLen = "a".repeat(120);
        assertEquals(
                "%" + maxLen + "%",
                PublicJobSearchNormalizer.normalizeSearchPattern(" " + maxLen + " "));

        assertThrows(
                ValidationException.class,
                () -> PublicJobSearchNormalizer.normalizeSearchPattern("a".repeat(121)));
    }

    @Test
    @DisplayName("normalizeLocation trims, normalizes NFC, and enforces 120-char limit")
    void normalizeLocationValidatesAndNormalizes() {
        assertNull(PublicJobSearchNormalizer.normalizeLocation(null));
        assertNull(PublicJobSearchNormalizer.normalizeLocation("   "));
        assertEquals("Hà Nội", PublicJobSearchNormalizer.normalizeLocation("  Ha\u0300 Nội  "));
        assertEquals("a".repeat(120), PublicJobSearchNormalizer.normalizeLocation("a".repeat(120)));
        assertThrows(
                ValidationException.class,
                () -> PublicJobSearchNormalizer.normalizeLocation("a".repeat(121)));
    }

    @Test
    @DisplayName("normalizeSort enforces strict whitelist newest / deadline_asc")
    void normalizeSortEnforcesWhitelist() {
        assertEquals("newest", PublicJobSearchNormalizer.normalizeSort(null));
        assertEquals("newest", PublicJobSearchNormalizer.normalizeSort("   "));
        assertEquals("newest", PublicJobSearchNormalizer.normalizeSort(" newest "));
        assertEquals("deadline_asc", PublicJobSearchNormalizer.normalizeSort("deadline_asc"));

        assertThrows(
                ValidationException.class, () -> PublicJobSearchNormalizer.normalizeSort("NEWEST"));
        assertThrows(
                ValidationException.class,
                () -> PublicJobSearchNormalizer.normalizeSort("salary_desc"));
    }

    @Test
    @DisplayName(
            "normalizeAndValidateSkillCodes supports repeated + CSV, deduplicates, and rejects invalid/unknown codes")
    void normalizeAndValidateSkillCodesHandlesCsvRepeatedAndValidation() {
        when(skillCatalogService.findByCodes(anyCollection()))
                .thenReturn(
                        Map.of(
                                "JAVA", new SkillDto(1, "JAVA", "Lập trình Java", "BACKEND"),
                                "SQL", new SkillDto(3, "SQL", "Cơ sở dữ liệu & SQL", "DATABASE"),
                                "REST_API",
                                        new SkillDto(
                                                5,
                                                "REST_API",
                                                "Thiết kế API RESTful",
                                                "ARCHITECTURE")));

        assertEquals(
                List.of(),
                PublicJobSearchNormalizer.normalizeAndValidateSkillCodes(
                        null, skillCatalogService));
        assertEquals(
                List.of(),
                PublicJobSearchNormalizer.normalizeAndValidateSkillCodes(
                        List.of(""), skillCatalogService));
        assertEquals(
                List.of("JAVA", "SQL", "REST_API"),
                PublicJobSearchNormalizer.normalizeAndValidateSkillCodes(
                        List.of(" java , sql ", "REST_API", "JAVA"), skillCatalogService));

        assertThrows(
                ValidationException.class,
                () ->
                        PublicJobSearchNormalizer.normalizeAndValidateSkillCodes(
                                List.of(","), skillCatalogService));
        assertThrows(
                ValidationException.class,
                () ->
                        PublicJobSearchNormalizer.normalizeAndValidateSkillCodes(
                                List.of(" , "), skillCatalogService));
        assertThrows(
                ValidationException.class,
                () ->
                        PublicJobSearchNormalizer.normalizeAndValidateSkillCodes(
                                List.of("JAVA;DROP"), skillCatalogService));
        assertThrows(
                ValidationException.class,
                () ->
                        PublicJobSearchNormalizer.normalizeAndValidateSkillCodes(
                                List.of("A".repeat(51)), skillCatalogService));
        assertThrows(
                ValidationException.class,
                () ->
                        PublicJobSearchNormalizer.normalizeAndValidateSkillCodes(
                                List.of("S1,S2,S3,S4,S5,S6,S7,S8,S9,S10,S11"),
                                skillCatalogService));

        when(skillCatalogService.findByCodes(List.of("UNKNOWN_SKILL"))).thenReturn(Map.of());
        assertThrows(
                ValidationException.class,
                () ->
                        PublicJobSearchNormalizer.normalizeAndValidateSkillCodes(
                                List.of("UNKNOWN_SKILL"), skillCatalogService));
    }

    @Test
    @DisplayName("isMatchingCompanyName compares NFC + trimmed + case-insensitive names")
    void isMatchingCompanyNameUsesNfcTrimIgnoreCase() {
        assertTrue(
                PublicJobSearchNormalizer.isMatchingCompanyName(
                        "  Công ty Cổ phần Công nghệ Nam Phương ",
                        "công ty cổ phần công nghệ nam phương"));
        assertTrue(
                PublicJobSearchNormalizer.isMatchingCompanyName(
                        "Co\u0302ng ty ABC", "CÔNG TY ABC"));

        assertFalse(
                PublicJobSearchNormalizer.isMatchingCompanyName(
                        "Công ty Cổ phần Công nghệ Nam Phương", "Rikkeisoft"));
        assertFalse(PublicJobSearchNormalizer.isMatchingCompanyName(null, "Rikkeisoft"));
        assertFalse(PublicJobSearchNormalizer.isMatchingCompanyName("  ", "Rikkeisoft"));
    }
}
