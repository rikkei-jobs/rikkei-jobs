package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.CertificateRequest;
import com.rikkei.jobs.candidate.dto.CertificateResponse;
import com.rikkei.jobs.candidate.model.Certificate;
import com.rikkei.jobs.candidate.repository.CertificateRepository;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** HS-02 certificate CRUD, scoped to the owning candidate. */
@Service
public class CertificateService {

    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy chứng chỉ yêu cầu";

    private final CertificateRepository certificateRepository;
    private final Clock clock;

    public CertificateService(CertificateRepository certificateRepository, Clock clock) {
        this.certificateRepository = certificateRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<CertificateResponse> list(Long userId) {
        return certificateRepository.findByUserIdOrderByIssuedAtDescIdDesc(userId).stream()
                .map(CertificateService::toResponse)
                .toList();
    }

    @Transactional(rollbackFor = Exception.class)
    public CertificateResponse create(Long userId, CertificateRequest request) {
        validateDates(request.issuedAt(), request.expiresAt());
        Certificate certificate = new Certificate(userId, OffsetDateTime.now(clock));
        certificate.update(
                request.name().trim(),
                trimToNull(request.issuer()),
                request.issuedAt(),
                request.expiresAt(),
                trimToNull(request.fileUrl()),
                trimToNull(request.fileType()),
                OffsetDateTime.now(clock));
        return toResponse(certificateRepository.save(certificate));
    }

    @Transactional(rollbackFor = Exception.class)
    public CertificateResponse update(Long userId, Long id, CertificateRequest request) {
        validateDates(request.issuedAt(), request.expiresAt());
        Certificate certificate = requireOwned(userId, id);
        certificate.update(
                request.name().trim(),
                trimToNull(request.issuer()),
                request.issuedAt(),
                request.expiresAt(),
                trimToNull(request.fileUrl()),
                trimToNull(request.fileType()),
                OffsetDateTime.now(clock));
        return toResponse(certificateRepository.save(certificate));
    }

    @Transactional(rollbackFor = Exception.class)
    public void delete(Long userId, Long id) {
        certificateRepository.delete(requireOwned(userId, id));
    }

    private Certificate requireOwned(Long userId, Long id) {
        return certificateRepository
                .findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND_MESSAGE));
    }

    private static void validateDates(LocalDate issuedAt, LocalDate expiresAt) {
        if (issuedAt != null && expiresAt != null && expiresAt.isBefore(issuedAt)) {
            throw new ValidationException("Ngày hết hạn phải sau hoặc bằng ngày cấp");
        }
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static CertificateResponse toResponse(Certificate certificate) {
        return new CertificateResponse(
                certificate.getId(),
                certificate.getName(),
                certificate.getIssuer(),
                certificate.getIssuedAt(),
                certificate.getExpiresAt(),
                certificate.getFileUrl(),
                certificate.getFileType());
    }
}
