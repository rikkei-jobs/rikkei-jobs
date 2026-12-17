package com.rikkei.jobs.internship.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.rikkei.jobs.internship.model.Internship;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("InternshipBatchResolver Unit Tests")
class InternshipBatchResolverTest {

    @Test
    @DisplayName("matchesLegacyOrExactBatch enforces exact match and multi-batch legacy isolation")
    void shouldMatchLegacyOrExactBatch() {
        assertTrue(
                InternshipBatchResolver.matchesLegacyOrExactBatch(
                        " IOC-JB-2026-09 ", "IOC-JB-2026-09", Set.of()));
        assertTrue(
                InternshipBatchResolver.matchesLegacyOrExactBatch(
                        "1", "IOC-JB-2026-09", Set.of("IOC-JB-2026-09")));
        assertTrue(
                InternshipBatchResolver.matchesLegacyOrExactBatch(
                        "   ", "IOC-JB-2026-09", Set.of("IOC-JB-2026-09")));
        assertFalse(
                InternshipBatchResolver.matchesLegacyOrExactBatch(
                        "1", "IOC-JB-2026-09", Set.of("1", "IOC-JB-2026-09")));
        assertFalse(
                InternshipBatchResolver.matchesLegacyOrExactBatch(
                        "IOC-OTHER", "IOC-JB-2026-09", Set.of("IOC-JB-2026-09")));
    }

    @Test
    @DisplayName("resolveCanonicalBatchId prefers exact batch, then assigned mentor batch in order")
    void shouldResolveCanonicalBatchIdForLegacyOnly() {
        Internship batch1 = new Internship();
        batch1.setUserId(1L);
        batch1.setBatchId("IOC-JB-2026-09");
        batch1.setMentorEmail("mentor1@rikkeijobs.test");

        Internship batch2 = new Internship();
        batch2.setUserId(1L);
        batch2.setBatchId("IOC-JB-2026-10");
        batch2.setMentorEmail("mentor1@rikkeijobs.test");

        assertEquals(
                "IOC-JB-2026-09",
                InternshipBatchResolver.resolveCanonicalBatchId(
                        List.of(batch1, batch2), "1", "mentor1@rikkeijobs.test"));
        assertEquals(
                "1",
                InternshipBatchResolver.resolveCanonicalBatchId(
                        List.of(batch1, batch2), "1", "mentor2@rikkeijobs.test"));
        assertEquals(
                "IOC-CUSTOM",
                InternshipBatchResolver.resolveCanonicalBatchId(
                        List.of(batch1, batch2), " IOC-CUSTOM ", "mentor2@rikkeijobs.test"));
    }

    @Test
    @DisplayName(
            "resolveUnambiguousLegacyBatch resolves only when candidate has 1 assigned batch or exact match")
    void shouldResolveUnambiguousLegacyBatch() {
        assertEquals(
                Optional.of("IOC-JB-2026-09"),
                InternshipBatchResolver.resolveUnambiguousLegacyBatch(
                        "1", Set.of("IOC-JB-2026-09")));
        assertEquals(
                Optional.of("IOC-JB-2026-09"),
                InternshipBatchResolver.resolveUnambiguousLegacyBatch(
                        null, Set.of("IOC-JB-2026-09")));
        assertEquals(
                Optional.empty(),
                InternshipBatchResolver.resolveUnambiguousLegacyBatch(
                        "1", Set.of("IOC-JB-2026-09", "IOC-2")));
        assertEquals(
                Optional.empty(),
                InternshipBatchResolver.resolveUnambiguousLegacyBatch("1", Set.of()));
        assertEquals(
                Optional.of("1"),
                InternshipBatchResolver.resolveUnambiguousLegacyBatch(
                        "1", Set.of("1", "IOC-JB-2026-09")));
    }
}
