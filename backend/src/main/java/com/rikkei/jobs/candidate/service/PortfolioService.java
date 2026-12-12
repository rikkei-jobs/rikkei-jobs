package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.PortfolioMediaResponse;
import com.rikkei.jobs.candidate.dto.PortfolioProjectRequest;
import com.rikkei.jobs.candidate.dto.PortfolioProjectResponse;
import com.rikkei.jobs.candidate.model.PortfolioMedia;
import com.rikkei.jobs.candidate.model.PortfolioMediaType;
import com.rikkei.jobs.candidate.model.PortfolioProject;
import com.rikkei.jobs.candidate.model.PortfolioSource;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.PortfolioProjectRepository;
import com.rikkei.jobs.candidate.service.CandidateFileValidator.ValidatedFile;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * HS-03 portfolio. IOC projects come from a verified internship and only accept role, description
 * and visibility edits; they can never be deleted. PERSONAL projects are fully editable.
 */
@Service
public class PortfolioService {

    public static final int MAX_IMAGES_PER_PROJECT = 6;
    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy dự án yêu cầu";
    private static final String IOC_DELETE_MESSAGE =
            "Dự án thực tập IOC được xác thực và không thể xoá";

    private final PortfolioProjectRepository projectRepository;
    private final CandidateProfileRepository profileRepository;
    private final CandidateFileService fileService;
    private final Clock clock;

    public PortfolioService(
            PortfolioProjectRepository projectRepository,
            CandidateProfileRepository profileRepository,
            CandidateFileService fileService,
            Clock clock) {
        this.projectRepository = projectRepository;
        this.profileRepository = profileRepository;
        this.fileService = fileService;
        this.clock = clock;
    }

    /** Owner view: every project, including hidden ones. */
    @Transactional(readOnly = true)
    public List<PortfolioProjectResponse> listMine(Long userId) {
        return projectRepository.findByUserIdOrderBySortOrderAscIdAsc(userId).stream()
                .map(PortfolioService::toResponse)
                .toList();
    }

    /**
     * Cross-view read. A candidate sees only their own projects; HR sees only the visible projects
     * of a public profile, matching the HS-01 visibility rule.
     */
    @Transactional(readOnly = true)
    public List<PortfolioProjectResponse> listOf(
            Long viewerUserId, String viewerRole, Long targetUserId) {
        boolean isSelf =
                OwnershipGuard.requireSelfOrRoles(
                        viewerUserId,
                        viewerRole,
                        targetUserId,
                        Set.of(OwnershipGuard.ROLE_CANDIDATE),
                        Set.of(OwnershipGuard.ROLE_HR),
                        NOT_FOUND_MESSAGE);
        if (isSelf) {
            return listMine(targetUserId);
        }
        if (!profileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                targetUserId, ProfileVisibility.PUBLIC)) {
            throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
        }
        return projectRepository
                .findByUserIdAndVisibleTrueOrderBySortOrderAscIdAsc(targetUserId)
                .stream()
                .map(PortfolioService::toResponse)
                .toList();
    }

    @Transactional(rollbackFor = Exception.class)
    public PortfolioProjectResponse create(Long userId, PortfolioProjectRequest request) {
        validateDates(request.startDate(), request.endDate());
        PortfolioProject project =
                new PortfolioProject(
                        userId, PortfolioSource.PERSONAL, null, OffsetDateTime.now(clock));
        // MAX(sort_order) + 1 keeps positions unique even after earlier projects were deleted.
        project.setSortOrder(projectRepository.findMaxSortOrderByUserId(userId) + 1);
        project.updateDetails(
                request.name().trim(),
                trimToNull(request.role()),
                trimToNull(request.description()),
                trimToNull(request.techStack()),
                trimToNull(request.repoUrl()),
                trimToNull(request.demoUrl()),
                request.startDate(),
                request.endDate(),
                request.visible(),
                OffsetDateTime.now(clock));
        return toResponse(projectRepository.save(project));
    }

    @Transactional(rollbackFor = Exception.class)
    public PortfolioProjectResponse update(Long userId, Long id, PortfolioProjectRequest request) {
        PortfolioProject project = requireOwned(userId, id);

        if (project.isIoc()) {
            // IOC projects keep their verified identity (including dates): only role, description
            // and visibility change.
            project.updateDetails(
                    project.getName(),
                    trimToNull(request.role()),
                    trimToNull(request.description()),
                    project.getTechStack(),
                    project.getRepoUrl(),
                    project.getDemoUrl(),
                    project.getStartDate(),
                    project.getEndDate(),
                    request.visible(),
                    OffsetDateTime.now(clock));
        } else {
            validateDates(request.startDate(), request.endDate());
            project.updateDetails(
                    request.name().trim(),
                    trimToNull(request.role()),
                    trimToNull(request.description()),
                    trimToNull(request.techStack()),
                    trimToNull(request.repoUrl()),
                    trimToNull(request.demoUrl()),
                    request.startDate(),
                    request.endDate(),
                    request.visible(),
                    OffsetDateTime.now(clock));
        }
        return toResponse(projectRepository.save(project));
    }

    @Transactional(rollbackFor = Exception.class)
    public void delete(Long userId, Long id) {
        PortfolioProject project = requireOwned(userId, id);
        if (project.isIoc()) {
            throw new ValidationException(IOC_DELETE_MESSAGE);
        }
        // Uploaded images live in candidate_files; remove the blobs together with the project.
        List<Long> mediaFileIds =
                project.getMedia().stream()
                        .map(media -> parseFileId(media.getUrl()))
                        .filter(java.util.Objects::nonNull)
                        .toList();
        projectRepository.delete(project);
        fileService.deleteOwned(userId, mediaFileIds);
    }

    /** Reorders the candidate's projects. The payload must list exactly their own project ids. */
    @Transactional(rollbackFor = Exception.class)
    public List<PortfolioProjectResponse> reorder(Long userId, List<Long> ids) {
        List<Long> order = ids == null ? List.of() : ids;
        // One fetch (media included) instead of a per-id ownership query.
        Map<Long, PortfolioProject> ownedById =
                projectRepository.findByUserIdOrderBySortOrderAscIdAsc(userId).stream()
                        .collect(
                                java.util.stream.Collectors.toMap(
                                        project -> project.getId(), project -> project));
        if (order.size() != ownedById.size() || !new HashSet<>(order).equals(ownedById.keySet())) {
            throw new ValidationException(
                    "Danh sách thứ tự phải bao gồm đúng toàn bộ dự án của bạn");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        for (int index = 0; index < order.size(); index++) {
            PortfolioProject project = ownedById.get(order.get(index));
            project.setSortOrder(index);
            project.touch(now);
            projectRepository.save(project);
        }
        return listMine(userId);
    }

    /** Adds an uploaded image to a project, enforcing the six-image cap. */
    @Transactional(rollbackFor = Exception.class)
    public PortfolioProjectResponse addImage(
            Long userId, Long id, String originalFilename, ValidatedFile file, String caption) {
        if (!"JPG".equals(file.fileType()) && !"PNG".equals(file.fileType())) {
            throw new ValidationException("Chỉ chấp nhận ảnh JPG hoặc PNG cho dự án");
        }
        PortfolioProject project = requireOwned(userId, id);
        long imageCount =
                project.getMedia().stream()
                        .filter(media -> media.getType() == PortfolioMediaType.IMAGE)
                        .count();
        if (imageCount >= MAX_IMAGES_PER_PROJECT) {
            throw new ValidationException(
                    "Mỗi dự án chỉ được tối đa " + MAX_IMAGES_PER_PROJECT + " ảnh");
        }

        CandidateFileService.StoredFile stored = fileService.store(userId, originalFilename, file);
        OffsetDateTime now = OffsetDateTime.now(clock);
        project.getMedia()
                .add(
                        new PortfolioMedia(
                                project,
                                PortfolioMediaType.IMAGE,
                                stored.url(),
                                trimToNull(caption),
                                (int) imageCount,
                                now));
        project.touch(now);
        return toResponse(projectRepository.save(project));
    }

    /**
     * Removes one owned image and its uploaded bytes, including images on verified IOC projects.
     */
    @Transactional(rollbackFor = Exception.class)
    public void deleteImage(Long userId, Long projectId, Long mediaId) {
        PortfolioProject project = requireOwned(userId, projectId);
        PortfolioMedia image =
                project.getMedia().stream()
                        .filter(
                                media ->
                                        media.getType() == PortfolioMediaType.IMAGE
                                                && media.getId().equals(mediaId))
                        .findFirst()
                        .orElseThrow(
                                () -> new ResourceNotFoundException("Không tìm thấy ảnh yêu cầu"));
        project.getMedia().remove(image);
        List<PortfolioMedia> remaining =
                project.getMedia().stream()
                        .filter(media -> media.getType() == PortfolioMediaType.IMAGE)
                        .sorted(Comparator.comparingInt(media -> media.getSortOrder()))
                        .toList();
        for (int index = 0; index < remaining.size(); index++) {
            remaining.get(index).setSortOrder(index);
        }
        project.touch(OffsetDateTime.now(clock));
        projectRepository.save(project);
        Long fileId = parseFileId(image.getUrl());
        if (fileId != null) fileService.deleteOwned(userId, List.of(fileId));
    }

    /** Requires a complete permutation of this project's images; the first image becomes cover. */
    @Transactional(rollbackFor = Exception.class)
    public PortfolioProjectResponse reorderImages(Long userId, Long projectId, List<Long> ids) {
        PortfolioProject project = requireOwned(userId, projectId);
        Map<Long, PortfolioMedia> images =
                project.getMedia().stream()
                        .filter(media -> media.getType() == PortfolioMediaType.IMAGE)
                        .collect(
                                java.util.stream.Collectors.toMap(
                                        media -> media.getId(), media -> media));
        List<Long> order = ids == null ? List.of() : ids;
        if (order.size() != images.size() || !new HashSet<>(order).equals(images.keySet())) {
            throw new ValidationException(
                    "Danh sách thứ tự phải bao gồm đúng toàn bộ ảnh của dự án");
        }
        for (int index = 0; index < order.size(); index++) {
            images.get(order.get(index)).setSortOrder(index);
        }
        project.touch(OffsetDateTime.now(clock));
        return toResponse(projectRepository.save(project));
    }

    /** Extracts the id from an upload URL ({@code /api/v1/files/{id}}); null for external URLs. */
    private static Long parseFileId(String url) {
        if (url == null) {
            return null;
        }
        String prefix = "/api/v1/files/";
        if (!url.startsWith(prefix)) {
            return null;
        }
        String idPart = url.substring(prefix.length());
        if (idPart.isEmpty() || !idPart.chars().allMatch(Character::isDigit)) {
            return null;
        }
        try {
            return Long.valueOf(idPart);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private PortfolioProject requireOwned(Long userId, Long id) {
        return projectRepository
                .findWithMediaByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND_MESSAGE));
    }

    private static void validateDates(LocalDate startDate, LocalDate endDate) {
        if (startDate != null && endDate != null && endDate.isBefore(startDate)) {
            throw new ValidationException("Ngày kết thúc phải sau hoặc bằng ngày bắt đầu");
        }
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static PortfolioProjectResponse toResponse(PortfolioProject project) {
        List<PortfolioMediaResponse> media =
                project.getMedia().stream()
                        .sorted(Comparator.comparingInt(item -> item.getSortOrder()))
                        .map(
                                item ->
                                        new PortfolioMediaResponse(
                                                item.getId(),
                                                item.getType().name(),
                                                item.getUrl(),
                                                item.getCaption(),
                                                item.getSortOrder()))
                        .toList();
        boolean ioc = project.isIoc();
        return new PortfolioProjectResponse(
                project.getId(),
                project.getSource().name(),
                project.getInternshipId(),
                project.getName(),
                project.getRole(),
                project.getDescription(),
                project.getTechStack(),
                project.getRepoUrl(),
                project.getDemoUrl(),
                project.getStartDate(),
                project.getEndDate(),
                project.isVisible(),
                project.getSortOrder(),
                ioc,
                true,
                !ioc,
                media);
    }
}
