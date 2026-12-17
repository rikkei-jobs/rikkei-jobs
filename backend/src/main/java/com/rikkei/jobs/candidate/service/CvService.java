package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.CandidateCvSnapshotDto;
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
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * HS-04 CV lifecycle: at most five CVs per candidate, secure public token per CV, and a section
 * selection that the exporter resolves against the live profile. All reads and writes are scoped to
 * the authenticated owner; foreign IDs return 404 to avoid IDOR disclosure.
 */
@Service
public class CvService {

    public static final int MAX_CVS_PER_CANDIDATE = 5;
    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy CV";
    private static final SecureRandom TOKEN_RANDOM = new SecureRandom();
    private static final int TOKEN_BYTES = 24;

    private final CvRepository cvRepository;
    private final CandidateCvLockService cvLockService;
    private final CvContentAssembler contentAssembler;
    private final CvPdfRenderer pdfRenderer;
    private final Clock clock;
    private final String frontendUrl;

    public CvService(
            CvRepository cvRepository,
            CandidateCvLockService cvLockService,
            CvContentAssembler contentAssembler,
            CvPdfRenderer pdfRenderer,
            Clock clock,
            @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl) {
        this.cvRepository = cvRepository;
        this.cvLockService = cvLockService;
        this.contentAssembler = contentAssembler;
        this.pdfRenderer = pdfRenderer;
        this.clock = clock;
        this.frontendUrl = stripTrailingSlash(frontendUrl);
    }

    @Transactional(readOnly = true)
    public List<CvResponse> listMine(Long userId) {
        return cvRepository.findByUserIdOrderByIdAsc(userId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public CvResponse getMine(Long userId, Long cvId) {
        return toResponse(requireOwned(userId, cvId));
    }

    @Transactional(rollbackFor = Exception.class)
    public CvResponse create(Long userId, CreateCvRequest request) {
        cvLockService.lockCandidateCvs(userId);
        if (cvRepository.countByUserId(userId) >= MAX_CVS_PER_CANDIDATE) {
            throw new ConflictException(
                    "CV_LIMIT_REACHED",
                    "Mỗi ứng viên chỉ được tạo tối đa " + MAX_CVS_PER_CANDIDATE + " CV");
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        Cv cv =
                new Cv(
                        userId,
                        request.name().trim(),
                        trimToNull(request.targetPosition()),
                        Cv.DEFAULT_TEMPLATE,
                        newPublicToken(),
                        now);
        // Every CV starts with all six sections included; the builder lets the candidate refine it.
        List<CvSection> sections = new ArrayList<>();
        for (CvSectionType type : CvSectionType.values()) {
            sections.add(new CvSection(type, List.of(), type.getDefaultOrder(), true, now));
        }
        cv.replaceSections(sections, now);
        return toResponse(cvRepository.save(cv));
    }

    @Transactional(rollbackFor = Exception.class)
    public CvResponse update(Long userId, Long cvId, UpdateCvRequest request) {
        Cv cv = requireOwned(userId, cvId);
        OffsetDateTime now = OffsetDateTime.now(clock);
        cv.update(request.name().trim(), trimToNull(request.targetPosition()), now);
        cvRepository.save(cv);
        return toResponse(cv);
    }

    @Transactional(rollbackFor = Exception.class)
    public void delete(Long userId, Long cvId) {
        Cv cv = requireOwned(userId, cvId);
        cvRepository.delete(cv);
    }

    @Transactional(rollbackFor = Exception.class)
    public CvResponse replaceSections(Long userId, Long cvId, UpdateCvSectionsRequest request) {
        Cv cv = requireOwned(userId, cvId);
        OffsetDateTime now = OffsetDateTime.now(clock);
        Set<CvSectionType> seen = EnumSet.noneOf(CvSectionType.class);
        List<CvSection> next = new ArrayList<>();
        int index = 0;
        for (CvSectionSelectionRequest selection : request.sections()) {
            CvSectionType type;
            try {
                type = CvSectionType.valueOf(selection.section().trim().toUpperCase());
            } catch (IllegalArgumentException ex) {
                throw new ValidationException("Mục CV không hợp lệ: " + selection.section());
            }
            if (!seen.add(type)) {
                throw new ValidationException("Mục CV bị lặp: " + type.name());
            }
            List<Long> itemIds = normalizeItemIds(selection.itemIds());
            int sortOrder = selection.sortOrder() == null ? index : selection.sortOrder();
            boolean included = selection.included() == null || selection.included();
            next.add(new CvSection(type, itemIds, sortOrder, included, now));
            index++;
        }
        cv.replaceSections(next, now);
        cvRepository.save(cv);
        return toResponse(cv);
    }

    @Transactional(readOnly = true)
    public CvContentResponse preview(Long userId, Long cvId) {
        Cv cv = requireOwned(userId, cvId);
        return contentAssembler.assemble(cv, publicPath(cv.getPublicToken()));
    }

    @Transactional(readOnly = true)
    public CvContentResponse catalog(Long userId, Long cvId) {
        return contentAssembler.assembleCatalog(requireOwned(userId, cvId));
    }

    @Transactional(readOnly = true)
    public CvPdfExport exportPdf(Long userId, Long cvId) {
        Cv cv = requireOwned(userId, cvId);
        return renderPdfSnapshot(cv);
    }

    /**
     * Read-only CV PDF export used by {@code Hs04CvPort} when a candidate applies for a job (Option
     * A). Returns empty when {@code cvId} does not exist or belongs to a different candidate (404
     * anti-IDOR).
     */
    @Transactional(readOnly = true)
    public Optional<CandidateCvSnapshotDto> exportOwnedPdfForApplication(Long userId, Long cvId) {
        if (userId == null || userId <= 0 || cvId == null || cvId <= 0) {
            return Optional.empty();
        }
        return cvRepository
                .findWithSectionsById(cvId)
                .filter(cv -> cv.getUserId().equals(userId))
                .map(
                        cv -> {
                            CvPdfExport export = renderPdfSnapshot(cv);
                            return new CandidateCvSnapshotDto(
                                    export.filename(),
                                    MediaType.APPLICATION_PDF_VALUE,
                                    export.content());
                        });
    }

    private CvPdfExport renderPdfSnapshot(Cv cv) {
        String publicUrl = frontendUrl + publicPath(cv.getPublicToken());
        CvContentResponse content = contentAssembler.assemble(cv, publicUrl);
        byte[] pdf = pdfRenderer.render(content, publicUrl);
        return new CvPdfExport(safeDownloadName(cv), pdf);
    }

    /** PDF bytes plus the attachment filename. */
    public record CvPdfExport(String filename, byte[] content) {
        public CvPdfExport {
            content = content.clone();
        }

        @Override
        public byte[] content() {
            return content.clone();
        }
    }

    private Cv requireOwned(Long userId, Long cvId) {
        return cvRepository
                .findWithSectionsById(cvId)
                .filter(cv -> cv.getUserId().equals(userId))
                .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND_MESSAGE));
    }

    private CvResponse toResponse(Cv cv) {
        List<CvSectionResponse> sections =
                cv.getSections().stream()
                        .sorted(
                                Comparator.comparingInt(CvSection::getSortOrder)
                                        .thenComparing(section -> section.getSection().ordinal()))
                        .map(
                                section ->
                                        new CvSectionResponse(
                                                section.getSection().name(),
                                                section.getSection().getLabel(),
                                                section.getItemIds(),
                                                section.getSortOrder(),
                                                section.isIncluded()))
                        .toList();
        return new CvResponse(
                cv.getId(),
                cv.getName(),
                cv.getTargetPosition(),
                cv.getTemplate(),
                cv.getPublicToken(),
                publicPath(cv.getPublicToken()),
                cv.getCreatedAt(),
                cv.getUpdatedAt(),
                sections);
    }

    private String publicPath(String token) {
        return "/p/" + token;
    }

    private static List<Long> normalizeItemIds(List<Long> itemIds) {
        if (itemIds == null || itemIds.isEmpty()) {
            return List.of();
        }
        Set<Long> unique = new HashSet<>();
        List<Long> normalized = new ArrayList<>();
        for (Long id : itemIds) {
            if (id == null || id <= 0) {
                throw new ValidationException("Mã mục trong CV không hợp lệ");
            }
            if (unique.add(id)) {
                normalized.add(id);
            }
        }
        return List.copyOf(normalized);
    }

    private static String newPublicToken() {
        byte[] bytes = new byte[TOKEN_BYTES];
        TOKEN_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String safeDownloadName(Cv cv) {
        String base = cv.getName() == null || cv.getName().isBlank() ? "CV" : cv.getName().trim();
        String cleaned = base.replaceAll("[\\\\/;:*?\"<>|\\p{Cntrl}]+", "_").trim();
        if (cleaned.isEmpty()) {
            cleaned = "CV";
        }
        if (cleaned.length() > 80) {
            cleaned = cleaned.substring(0, 80).trim();
        }
        return "CV-" + cleaned + ".pdf";
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String stripTrailingSlash(String url) {
        if (url == null || url.isBlank()) {
            return "http://localhost:3000";
        }
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
