package com.rikkei.jobs.internship.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.internship.model.Internship;
import com.rikkei.jobs.internship.repository.InternshipRepository;
import com.rikkei.jobs.internship.repository.InternshipTaskRepository;
import com.rikkei.jobs.internship.service.impl.InternshipPublicServiceImpl;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("InternshipPublicServiceImpl Unit Tests")
class InternshipPublicServiceImplTest {

    @Mock private InternshipRepository internshipRepository;
    @Mock private InternshipTaskRepository internshipTaskRepository;

    private InternshipPublicServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new InternshipPublicServiceImpl(internshipRepository, internshipTaskRepository);
    }

    @Test
    @DisplayName(
            "getCandidateBatchIds returns trimmed non-blank batchIds and handles invalid inputs")
    void shouldReturnTrimmedCandidateBatchIds() {
        assertTrue(service.getCandidateBatchIds(null).isEmpty());
        assertTrue(service.getCandidateBatchIds(0L).isEmpty());
        verifyNoInteractions(internshipRepository);

        when(internshipRepository.findBatchIdsByUserId(1L))
                .thenReturn(Arrays.asList(" IOC-JB-2026-09 ", "   ", null, "1"));

        Set<String> batchIds = service.getCandidateBatchIds(1L);
        assertEquals(Set.of("IOC-JB-2026-09", "1"), batchIds);
    }

    @Test
    @DisplayName(
            "resolveCanonicalBatchId uses zero-query fast path for non-numeric batchIds and resolves legacy numeric batchIds only for assigned mentor")
    void shouldResolveCanonicalBatchIdDeterministically() {
        assertEquals(
                "IOC-JB-2026-09",
                service.resolveCanonicalBatchId(
                        1L, "  IOC-JB-2026-09  ", "mentor1@rikkeijobs.test"));
        verifyNoInteractions(internshipRepository);

        Internship ioc = new Internship();
        ioc.setUserId(1L);
        ioc.setBatchId("IOC-JB-2026-09");
        ioc.setMentorEmail("mentor1@rikkeijobs.test");
        when(internshipRepository.findAllByUserIdOrderByIdAsc(1L)).thenReturn(List.of(ioc));

        assertEquals(
                "IOC-JB-2026-09",
                service.resolveCanonicalBatchId(1L, "1", "  MENTOR1@RIKKEIJOBS.TEST "));
        assertEquals(
                "IOC-JB-2026-09",
                service.resolveCanonicalBatchId(1L, null, "mentor1@rikkeijobs.test"));
        assertEquals("1", service.resolveCanonicalBatchId(1L, "1", "unassigned@rikkeijobs.test"));

        Internship exactNumeric = new Internship();
        exactNumeric.setUserId(1L);
        exactNumeric.setBatchId("1");
        exactNumeric.setMentorEmail("other@rikkeijobs.test");
        when(internshipRepository.findAllByUserIdOrderByIdAsc(1L))
                .thenReturn(List.of(exactNumeric, ioc));
        assertEquals("1", service.resolveCanonicalBatchId(1L, "1", "mentor1@rikkeijobs.test"));
    }

    @Test
    @DisplayName("matchesLegacyOrExactBatch supports exact match and legacy numeric isolation")
    void shouldMatchLegacyOrExactBatch() {
        assertTrue(service.matchesLegacyOrExactBatch("IOC-JB-2026-09", "IOC-JB-2026-09", Set.of()));
        assertTrue(
                service.matchesLegacyOrExactBatch("1", "IOC-JB-2026-09", Set.of("IOC-JB-2026-09")));
        assertTrue(service.matchesLegacyOrExactBatch(null, "IOC-JB-2026-09", Set.of()));
        assertFalse(
                service.matchesLegacyOrExactBatch(
                        "1", "IOC-JB-2026-09", Set.of("1", "IOC-JB-2026-09")));
        assertFalse(service.matchesLegacyOrExactBatch("OTHER-BATCH", "IOC-JB-2026-09", Set.of()));
    }

    @Test
    @DisplayName(
            "resolveUnambiguousLegacyBatch maps legacy numeric/blank ONLY when candidate has a single assigned batch")
    void shouldResolveUnambiguousLegacyBatch() {
        assertTrue(service.isLegacyBatchIdentifier(null));
        assertTrue(service.isLegacyBatchIdentifier("  "));
        assertTrue(service.isLegacyBatchIdentifier("1"));
        assertFalse(service.isLegacyBatchIdentifier("IOC-JB-2026-09"));

        assertEquals(
                Optional.of("IOC-JB-2026-09"),
                service.resolveUnambiguousLegacyBatch("1", Set.of("IOC-JB-2026-09")));
        assertEquals(
                Optional.of("IOC-JB-2026-09"),
                service.resolveUnambiguousLegacyBatch("  ", Set.of("IOC-JB-2026-09")));
        assertEquals(
                Optional.empty(),
                service.resolveUnambiguousLegacyBatch("1", Set.of("IOC-JB-2026-09", "IOC-2")));
        assertEquals(Optional.empty(), service.resolveUnambiguousLegacyBatch("1", Set.of()));
        assertEquals(
                Optional.of("IOC-JB-2026-09"),
                service.resolveUnambiguousLegacyBatch(
                        "IOC-JB-2026-09", Set.of("IOC-JB-2026-09", "IOC-2")));
    }
}
