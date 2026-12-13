package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.candidate.dto.CreateCvRequest;
import com.rikkei.jobs.candidate.dto.CvContentResponse;
import com.rikkei.jobs.candidate.dto.CvResponse;
import com.rikkei.jobs.candidate.dto.CvSectionResponse;
import com.rikkei.jobs.candidate.dto.CvSectionSelectionRequest;
import com.rikkei.jobs.candidate.dto.UpdateCvRequest;
import com.rikkei.jobs.candidate.dto.UpdateCvSectionsRequest;
import com.rikkei.jobs.candidate.model.Cv;
import com.rikkei.jobs.candidate.model.CvSection;
import com.rikkei.jobs.candidate.model.CvSectionType;
import com.rikkei.jobs.candidate.repository.CvRepository;
import com.rikkei.jobs.candidate.service.CandidateCvLockService;
import com.rikkei.jobs.candidate.service.CvContentAssembler;
import com.rikkei.jobs.candidate.service.CvPdfRenderer;
import com.rikkei.jobs.candidate.service.CvService;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/** HS-04 unit coverage: the five-CV cap, owner scoping, token shape and section validation. */
@ExtendWith(MockitoExtension.class)
class CvServiceTest {

    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-12-05T08:00:00Z"), ZoneOffset.UTC);
    private static final String FRONTEND = "http://localhost:3000";
    private static final String TOKEN = "hs04-dev-cand1-backend-token-01";

    @Mock private CvRepository cvRepository;
    @Mock private CandidateCvLockService cvLockService;
    @Mock private CvContentAssembler contentAssembler;
    @Mock private CvPdfRenderer pdfRenderer;

    private CvService service() {
        return new CvService(
                cvRepository, cvLockService, contentAssembler, pdfRenderer, CLOCK, FRONTEND);
    }

    private static Cv ownedCv(Long userId, String name) {
        Cv cv =
                new Cv(
                        userId,
                        name,
                        "Java Backend Fresher",
                        Cv.DEFAULT_TEMPLATE,
                        TOKEN,
                        OffsetDateTime.now(CLOCK));
        List<CvSection> sections = new ArrayList<>();
        for (CvSectionType type : CvSectionType.values()) {
            sections.add(
                    new CvSection(
                            type,
                            List.of(),
                            type.getDefaultOrder(),
                            true,
                            OffsetDateTime.now(CLOCK)));
        }
        cv.replaceSections(sections, OffsetDateTime.now(CLOCK));
        return cv;
    }

    @Test
    @DisplayName("create rejects the sixth CV with 409 CV_LIMIT_REACHED and never touches the DB")
    void createRejectsSixthCv() {
        when(cvRepository.countByUserId(1L)).thenReturn(5L);

        ConflictException ex =
                assertThrows(
                        ConflictException.class,
                        () -> service().create(1L, new CreateCvRequest("CV thứ 6", "Tester")));

        assertEquals("CV_LIMIT_REACHED", ex.getCode());
        assertTrue(ex.getMessage().contains("5"));
        verify(cvLockService).lockCandidateCvs(1L);
        verify(cvRepository, never()).save(any());
    }

    @Test
    @DisplayName("create seeds all six sections, a URL-safe 32-char token, and trims input")
    void createSeedsSectionsAndToken() {
        when(cvRepository.countByUserId(1L)).thenReturn(0L);
        when(cvRepository.save(any(Cv.class))).thenAnswer(invocation -> invocation.getArgument(0));

        CvResponse response =
                service().create(1L, new CreateCvRequest("  CV Java Backend ", " Java Backend "));

        assertEquals("CV Java Backend", response.name());
        assertEquals("Java Backend", response.targetPosition());
        assertEquals("RIKKEI", response.template());
        assertNotNull(response.publicToken());
        assertEquals(32, response.publicToken().length());
        assertTrue(
                response.publicToken().matches("^[A-Za-z0-9_-]{20,64}$"),
                "public token must stay URL-safe");
        assertEquals("/p/" + response.publicToken(), response.publicPath());
        assertEquals(6, response.sections().size());
        assertTrue(response.sections().stream().allMatch(CvSectionResponse::included));
        verify(cvLockService).lockCandidateCvs(1L);
    }

    @Test
    @DisplayName("reads and writes of a CV owned by another candidate return 404, never the row")
    void foreignCvIsNotFound() {
        when(cvRepository.findWithSectionsById(7L))
                .thenReturn(Optional.of(ownedCv(2L, "CV của người khác")));

        CvService service = service();
        assertThrows(ResourceNotFoundException.class, () -> service.getMine(1L, 7L));
        assertThrows(
                ResourceNotFoundException.class,
                () -> service.update(1L, 7L, new UpdateCvRequest("Tên mới", null)));
        assertThrows(ResourceNotFoundException.class, () -> service.preview(1L, 7L));
        assertThrows(ResourceNotFoundException.class, () -> service.exportPdf(1L, 7L));
        assertThrows(ResourceNotFoundException.class, () -> service.delete(1L, 7L));
        verify(cvRepository, never()).delete(any());
    }

    @Test
    @DisplayName("missing CV id returns 404")
    void missingCvIsNotFound() {
        when(cvRepository.findWithSectionsById(99L)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> service().getMine(1L, 99L));
    }

    @Test
    @DisplayName("an unknown section name is a 400, not a 500")
    void unknownSectionIsValidationError() {
        when(cvRepository.findWithSectionsById(1L))
                .thenReturn(Optional.of(ownedCv(1L, "CV Java Backend")));

        UpdateCvSectionsRequest request =
                new UpdateCvSectionsRequest(
                        List.of(new CvSectionSelectionRequest("HOBBIES", List.of(), null, null)));

        assertThrows(ValidationException.class, () -> service().replaceSections(1L, 1L, request));
        verify(cvRepository, never()).save(any());
    }

    @Test
    @DisplayName("a duplicated section is rejected before any write")
    void duplicatedSectionIsValidationError() {
        when(cvRepository.findWithSectionsById(1L))
                .thenReturn(Optional.of(ownedCv(1L, "CV Java Backend")));

        UpdateCvSectionsRequest request =
                new UpdateCvSectionsRequest(
                        List.of(
                                new CvSectionSelectionRequest("SKILLS", List.of(), 0, true),
                                new CvSectionSelectionRequest("skills", List.of(), 1, true)));

        assertThrows(ValidationException.class, () -> service().replaceSections(1L, 1L, request));
        verify(cvRepository, never()).save(any());
    }

    @Test
    @DisplayName("non-positive item ids are rejected")
    void nonPositiveItemIdIsValidationError() {
        when(cvRepository.findWithSectionsById(1L))
                .thenReturn(Optional.of(ownedCv(1L, "CV Java Backend")));

        UpdateCvSectionsRequest request =
                new UpdateCvSectionsRequest(
                        List.of(new CvSectionSelectionRequest("SKILLS", List.of(0L), 0, true)));

        assertThrows(ValidationException.class, () -> service().replaceSections(1L, 1L, request));
    }

    @Test
    @DisplayName(
            "replaceSections keeps the given order, drops absent sections and de-duplicates ids")
    void replaceSectionsUpdatesSelection() {
        when(cvRepository.findWithSectionsById(1L))
                .thenReturn(Optional.of(ownedCv(1L, "CV Java Backend")));
        when(cvRepository.save(any(Cv.class))).thenAnswer(invocation -> invocation.getArgument(0));

        UpdateCvSectionsRequest request =
                new UpdateCvSectionsRequest(
                        List.of(
                                new CvSectionSelectionRequest(
                                        "PROJECTS", List.of(3L, 3L, 4L), 0, true),
                                new CvSectionSelectionRequest("SKILLS", List.of(), 1, false)));

        CvResponse response = service().replaceSections(1L, 1L, request);

        assertEquals(2, response.sections().size());
        assertEquals("PROJECTS", response.sections().get(0).section());
        assertEquals(List.of(3L, 4L), response.sections().get(0).itemIds());
        assertEquals("SKILLS", response.sections().get(1).section());
        assertEquals(false, response.sections().get(1).included());
    }

    @Test
    @DisplayName("the PDF export renders live content against the frontend public URL")
    void exportRendersPdfWithPublicUrl() {
        Cv cv = ownedCv(1L, "CV Java Backend");
        when(cvRepository.findWithSectionsById(1L)).thenReturn(Optional.of(cv));
        when(contentAssembler.assemble(any(Cv.class), any(String.class)))
                .thenReturn(
                        new CvContentResponse(
                                1L,
                                "CV Java Backend",
                                "Java Backend Fresher",
                                "RIKKEI",
                                FRONTEND + "/p/" + TOKEN,
                                "Nguyễn Văn An",
                                "candidate1@rikkeijobs.test",
                                null,
                                null,
                                null,
                                null,
                                List.of()));
        when(pdfRenderer.render(any(), any(String.class)))
                .thenReturn("%PDF-1.7".getBytes(StandardCharsets.UTF_8));

        CvService.CvPdfExport export = service().exportPdf(1L, 1L);

        assertEquals("CV-CV Java Backend.pdf", export.filename());
        assertEquals("%PDF-1.7", new String(export.content(), StandardCharsets.UTF_8));
        verify(contentAssembler).assemble(cv, FRONTEND + "/p/" + TOKEN);
        verify(pdfRenderer).render(any(), eq(FRONTEND + "/p/" + TOKEN));
    }

    @Test
    @DisplayName("the export filename strips path separators and control characters")
    void exportFilenameIsSanitized() {
        Cv cv = ownedCv(1L, "../Hồ sơ/An;\"\u0000");
        when(cvRepository.findWithSectionsById(1L)).thenReturn(Optional.of(cv));
        when(contentAssembler.assemble(any(Cv.class), any(String.class)))
                .thenReturn(
                        new CvContentResponse(
                                1L,
                                "CV",
                                null,
                                "RIKKEI",
                                FRONTEND + "/p/" + TOKEN,
                                null,
                                null,
                                null,
                                null,
                                null,
                                null,
                                List.of()));
        when(pdfRenderer.render(any(), any(String.class)))
                .thenReturn("%PDF-1.7".getBytes(StandardCharsets.UTF_8));

        CvService.CvPdfExport export = service().exportPdf(1L, 1L);

        String filename = export.filename();
        assertTrue(filename.startsWith("CV-"), filename);
        assertTrue(filename.endsWith(".pdf"), filename);
        assertTrue(!filename.contains("/") && !filename.contains("\\"), filename);
        assertTrue(!filename.contains("\u0000"), filename);
        assertTrue(!filename.contains(";") && !filename.contains("\""), filename);
    }

    @Test
    void exportBytesCannotBeChangedThroughInputOrAccessor() {
        byte[] original = {1, 2};
        var export = new CvService.CvPdfExport("cv.pdf", original);
        original[0] = 9;
        byte[] retrieved = export.content();
        retrieved[1] = 9;
        assertArrayEquals(new byte[] {1, 2}, export.content());
    }

    @Test
    @DisplayName("listMine only returns the candidate's own CVs")
    void listMineReturnsOwnCvs() {
        when(cvRepository.findByUserIdOrderByIdAsc(1L))
                .thenReturn(
                        List.of(
                                ownedCv(1L, "CV Java Backend"),
                                ownedCv(1L, "CV Frontend ReactJS")));

        List<CvResponse> responses = service().listMine(1L);

        assertEquals(2, responses.size());
        assertTrue(
                responses.stream().allMatch(response -> response.publicPath().startsWith("/p/")));
    }
}
