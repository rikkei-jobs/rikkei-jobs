package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.CreateDataReportRequest;
import com.rikkei.jobs.candidate.dto.DataReportResponse;
import com.rikkei.jobs.candidate.dto.ResolveDataReportRequest;
import com.rikkei.jobs.candidate.model.DataReport;
import com.rikkei.jobs.candidate.model.DataReportStatus;
import com.rikkei.jobs.candidate.model.SkillEvidence;
import com.rikkei.jobs.candidate.repository.DataReportRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.time.OffsetDateTime;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * NT-12: candidate data-wrongness reports over evidences. Candidates can only report their own
 * evidences (foreign evidences answer 404); ADMIN resolves from OPEN exactly once, and the
 * resolution itself is audited in change_logs.
 */
@Service
@Transactional(readOnly = true)
public class DataReportService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final String EVIDENCE_NOT_FOUND = "Không tìm thấy bằng chứng";
    private static final String REPORT_NOT_FOUND = "Không tìm thấy báo cáo dữ liệu sai";

    private final DataReportRepository dataReportRepository;
    private final SkillEvidenceRepository evidenceRepository;
    private final AdminGovernanceService adminGovernanceService;

    public DataReportService(
            DataReportRepository dataReportRepository,
            SkillEvidenceRepository evidenceRepository,
            AdminGovernanceService adminGovernanceService) {
        this.dataReportRepository = dataReportRepository;
        this.evidenceRepository = evidenceRepository;
        this.adminGovernanceService = adminGovernanceService;
    }

    @Transactional(rollbackFor = Exception.class)
    public DataReportResponse createReport(Long userId, CreateDataReportRequest request) {
        if (request == null || request.content() == null || request.content().isBlank()) {
            throw new ValidationException("Nội dung báo cáo không được để trống");
        }
        SkillEvidence evidence =
                evidenceRepository
                        .findById(request.evidenceId())
                        .filter(owner -> userId.equals(owner.getUserId()))
                        .orElseThrow(() -> new ResourceNotFoundException(EVIDENCE_NOT_FOUND));
        DataReport report =
                dataReportRepository.save(
                        new DataReport(
                                userId,
                                evidence.getId(),
                                request.content().trim(),
                                OffsetDateTime.now()));
        return DataReportResponse.from(report);
    }

    public PageResponse<DataReportResponse> listMine(Long userId, int page, int size) {
        validatePaging(page, size);
        Page<DataReport> result =
                dataReportRepository.findByUserIdOrderByCreatedAtDescIdDesc(
                        userId, PageRequest.of(page - 1, size));
        return toPage(result, page, size);
    }

    public PageResponse<DataReportResponse> listForAdmin(
            DataReportStatus status, int page, int size) {
        validatePaging(page, size);
        Page<DataReport> result;
        if (status == null) {
            result =
                    dataReportRepository.findAllByOrderByCreatedAtDescIdDesc(
                            PageRequest.of(page - 1, size));
        } else {
            result =
                    dataReportRepository.findByStatusOrderByCreatedAtDescIdDesc(
                            status, PageRequest.of(page - 1, size));
        }
        return toPage(result, page, size);
    }

    @Transactional(rollbackFor = Exception.class)
    public DataReportResponse resolveReport(
            Long reportId, ResolveDataReportRequest request, Long adminId) {
        if (request.status() == null || request.status() == DataReportStatus.OPEN) {
            throw new ValidationException("Trạng thái xử lý phải là RESOLVED hoặc REJECTED");
        }
        if (request.resolution() == null || request.resolution().isBlank()) {
            throw new ValidationException("Nội dung xử lý không được để trống");
        }
        DataReport report =
                dataReportRepository
                        .findById(reportId)
                        .orElseThrow(() -> new ResourceNotFoundException(REPORT_NOT_FOUND));
        if (report.getStatus() != DataReportStatus.OPEN) {
            throw new ConflictException(
                    "DATA_REPORT_ALREADY_RESOLVED", "Báo cáo này đã được xử lý");
        }
        String resolution = request.resolution().trim();
        report.resolve(request.status(), resolution, adminId, OffsetDateTime.now());
        DataReport saved = dataReportRepository.save(report);
        adminGovernanceService.recordChange(
                "DATA_REPORT",
                reportId,
                "status",
                DataReportStatus.OPEN.name(),
                request.status().name(),
                resolution,
                adminId);
        return DataReportResponse.from(saved);
    }

    private static void validatePaging(int page, int size) {
        if (page < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new ValidationException(
                    "Tham số phân trang không hợp lệ (page >= 1, 1 <= size <= 100)");
        }
    }

    private static PageResponse<DataReportResponse> toPage(
            Page<DataReport> result, int page, int size) {
        return new PageResponse<>(
                result.getContent().stream().map(DataReportResponse::from).toList(),
                page,
                size,
                result.getTotalElements(),
                result.getTotalPages());
    }
}
