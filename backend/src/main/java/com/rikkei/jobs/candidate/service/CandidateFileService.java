package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.model.CandidateFile;
import com.rikkei.jobs.candidate.repository.CandidateFileRepository;
import com.rikkei.jobs.candidate.service.CandidateFileValidator.ValidatedFile;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import java.time.Clock;
import java.time.OffsetDateTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Stores validated candidate uploads and serves them back. Files are scoped to their owner: another
 * user's file id resolves to 404 rather than 403 so ids are not enumerable.
 */
@Service
public class CandidateFileService {

    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy tệp yêu cầu";

    private final CandidateFileRepository fileRepository;
    private final Clock clock;

    public CandidateFileService(CandidateFileRepository fileRepository, Clock clock) {
        this.fileRepository = fileRepository;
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

    @Transactional(readOnly = true)
    public DownloadableFile load(Long userId, Long fileId) {
        CandidateFile file =
                fileRepository
                        .findById(fileId)
                        .filter(candidateFile -> candidateFile.getUserId().equals(userId))
                        .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND_MESSAGE));
        return new DownloadableFile(
                file.getOriginalFilename(), file.getContentType(), file.getFileData());
    }

    private static String fileUrl(Long fileId) {
        return "/api/v1/files/" + fileId;
    }

    public record StoredFile(Long id, String url, String fileType) {}

    public record DownloadableFile(String filename, String contentType, byte[] data) {}
}
