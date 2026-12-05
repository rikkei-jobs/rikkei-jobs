package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.candidate.dto.EducationRequest;
import com.rikkei.jobs.candidate.dto.EducationResponse;
import com.rikkei.jobs.candidate.model.Education;
import com.rikkei.jobs.candidate.repository.EducationRepository;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** HS-02 education history CRUD, scoped to the owning candidate. */
@Service
public class EducationService {

    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy học vấn yêu cầu";

    private final EducationRepository educationRepository;
    private final Clock clock;

    public EducationService(EducationRepository educationRepository, Clock clock) {
        this.educationRepository = educationRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<EducationResponse> list(Long userId) {
        return educationRepository.findByUserIdOrderByFromDateDescIdDesc(userId).stream()
                .map(EducationService::toResponse)
                .toList();
    }

    @Transactional(rollbackFor = Exception.class)
    public EducationResponse create(Long userId, EducationRequest request) {
        validateDates(request.fromDate(), request.toDate());
        Education education = new Education(userId, OffsetDateTime.now(clock));
        education.update(
                request.school().trim(),
                trimToNull(request.major()),
                request.fromDate(),
                request.toDate(),
                request.gpa(),
                trimToNull(request.note()),
                OffsetDateTime.now(clock));
        return toResponse(educationRepository.save(education));
    }

    @Transactional(rollbackFor = Exception.class)
    public EducationResponse update(Long userId, Long id, EducationRequest request) {
        validateDates(request.fromDate(), request.toDate());
        Education education = requireOwned(userId, id);
        education.update(
                request.school().trim(),
                trimToNull(request.major()),
                request.fromDate(),
                request.toDate(),
                request.gpa(),
                trimToNull(request.note()),
                OffsetDateTime.now(clock));
        return toResponse(educationRepository.save(education));
    }

    @Transactional(rollbackFor = Exception.class)
    public void delete(Long userId, Long id) {
        educationRepository.delete(requireOwned(userId, id));
    }

    private Education requireOwned(Long userId, Long id) {
        return educationRepository
                .findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND_MESSAGE));
    }

    private static void validateDates(LocalDate fromDate, LocalDate toDate) {
        if (fromDate != null && toDate != null && toDate.isBefore(fromDate)) {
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

    private static EducationResponse toResponse(Education education) {
        return new EducationResponse(
                education.getId(),
                education.getSchool(),
                education.getMajor(),
                education.getFromDate(),
                education.getToDate(),
                education.getGpa(),
                education.getNote());
    }
}
