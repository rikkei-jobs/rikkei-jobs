package com.rikkei.jobs.candidate.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;

/** Uploaded candidate file (certificate or avatar). Table: candidate_files. */
@Entity
@Table(name = "candidate_files")
public class CandidateFile {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "original_filename", nullable = false, length = 255)
    private String originalFilename;

    @Column(name = "content_type", nullable = false, length = 100)
    private String contentType;

    @Column(name = "file_type", nullable = false, length = 20)
    private String fileType;

    @Column(name = "file_data", nullable = false)
    private byte[] fileData;

    @Column(name = "file_size", nullable = false)
    private long fileSize;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    protected CandidateFile() {}

    public CandidateFile(
            Long userId,
            String originalFilename,
            String contentType,
            String fileType,
            byte[] fileData,
            OffsetDateTime createdAt) {
        this.userId = userId;
        this.originalFilename = originalFilename;
        this.contentType = contentType;
        this.fileType = fileType;
        this.fileData = fileData == null ? new byte[0] : fileData.clone();
        this.fileSize = this.fileData.length;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getOriginalFilename() {
        return originalFilename;
    }

    public String getContentType() {
        return contentType;
    }

    public String getFileType() {
        return fileType;
    }

    public byte[] getFileData() {
        return fileData.clone();
    }

    public long getFileSize() {
        return fileSize;
    }
}
