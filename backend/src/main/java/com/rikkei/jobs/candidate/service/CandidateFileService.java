package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.model.CandidateFile;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
import com.rikkei.jobs.candidate.repository.CandidateFileRepository;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.PortfolioProjectRepository;
import com.rikkei.jobs.candidate.service.CandidateFileValidator.ValidatedFile;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Collection;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Stores validated candidate uploads and serves them back. Files are scoped to their owner: another
 * user's file id resolves to 404 rather than 403 so ids are not enumerable.
 *
 * <p>HR may download a file only when it belongs to a recruiter-visible candidate profile ({@code
 * is_public = true AND visibility = PUBLIC}) and the file is attached to one of that candidate's
 * visible portfolio projects, which is the only file HR can discover through the API. Files of
 * hidden projects, certificates and orphaned uploads stay private; every other cross-user download
 * also resolves to 404.
 */
@Service
public class CandidateFileService {

    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy tệp yêu cầu";

    private final CandidateFileRepository fileRepository;
    private final CandidateProfileRepository profileRepository;
    private final PortfolioProjectRepository projectRepository;
    private final Clock clock;

    public CandidateFileService(
            CandidateFileRepository fileRepository,
            CandidateProfileRepository profileRepository,
            PortfolioProjectRepository projectRepository,
            Clock clock) {
        this.fileRepository = fileRepository;
        this.profileRepository = profileRepository;
        this.projectRepository = projectRepository;
        this.clock = clock;
    }

    @Transactional(rollbackFor = Exception.class)
    public StoredFile store(Long userId, String originalFilename, ValidatedFile file) {
        CandidateFile saved =
                fileRepository.saveAndFlush(
                        new CandidateFile(
                                userId,
                                originalFilename,
                                file.contentType(),
                                file.fileType(),
                                file.data(),
                                OffsetDateTime.now(clock)));
        return new StoredFile(saved.getId(), fileUrl(saved.getId()), saved.getFileType());
    }

    /** Owner-only download (backward-compatible signature). */
    @Transactional(readOnly = true)
    public DownloadableFile load(Long userId, Long fileId) {
        return load(userId, OwnershipGuard.ROLE_CANDIDATE, fileId);
    }

    @Transactional(readOnly = true)
    public DownloadableFile load(Long viewerId, String viewerRole, Long fileId) {
        CandidateFile file =
                fileRepository
                        .findById(fileId)
                        .filter(candidateFile -> canRead(viewerId, viewerRole, candidateFile))
                        .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND_MESSAGE));
        return new DownloadableFile(
                file.getOriginalFilename(), file.getContentType(), file.getFileData());
    }

    /** Deletes files owned by {@code userId}; ids owned by someone else are ignored. */
    @Transactional(rollbackFor = Exception.class)
    public void deleteOwned(Long userId, Collection<Long> fileIds) {
        if (fileIds == null || fileIds.isEmpty()) {
            return;
        }
        fileRepository.deleteAllByUserIdAndIdIn(userId, fileIds);
    }

    private boolean canRead(Long viewerId, String viewerRole, CandidateFile file) {
        if (file.getUserId().equals(viewerId)) {
            return true;
        }
        return OwnershipGuard.hasRole(viewerRole, OwnershipGuard.ROLE_HR)
                && profileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                        file.getUserId(), ProfileVisibility.PUBLIC)
                && projectRepository.existsVisibleMediaUrl(file.getUserId(), fileUrl(file.getId()));
    }

    private static String fileUrl(Long fileId) {
        return "/api/v1/files/" + fileId;
    }

    public record StoredFile(Long id, String url, String fileType) {}

    public record DownloadableFile(String filename, String contentType, byte[] data) {}
}
