package com.rikkei.jobs.learning.service;

import com.rikkei.jobs.candidate.dto.CandidateGapSnapshotDto;
import com.rikkei.jobs.candidate.dto.CandidateMissingSkillDto;
import com.rikkei.jobs.candidate.dto.CandidatePublicSummaryDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.learning.dto.LearningPathResponse;
import com.rikkei.jobs.learning.dto.StaffUpskillingCandidateDto;
import com.rikkei.jobs.learning.dto.StaffUpskillingEnrollmentDto;
import com.rikkei.jobs.learning.dto.StaffUpskillingSummaryDto;
import com.rikkei.jobs.learning.dto.StaffUpskillingSummaryDto.TopMissingSkillDto;
import com.rikkei.jobs.learning.model.Enrollment;
import com.rikkei.jobs.learning.model.EnrollmentStatus;
import com.rikkei.jobs.learning.model.SkillCourseMapping;
import com.rikkei.jobs.learning.repository.EnrollmentRepository;
import com.rikkei.jobs.learning.repository.SkillCourseMappingRepository;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * DT-04: STAFF monitoring of supplementary training grouped by class/course. One cohort load
 * batch-fetches DT-01 gap snapshots, enrollments and course names, then applies the status /
 * missing-skill filters and paginates in memory so list, summary and Excel export always share the
 * exact same filtered population.
 */
@Service
@Transactional(readOnly = true)
public class StaffUpskillingService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final int TOP_MISSING_LIMIT = 5;

    private final CandidatePublicService candidatePublicService;
    private final EnrollmentRepository enrollmentRepository;
    private final SkillCourseMappingRepository mappingRepository;
    private final LearningPersistenceService persistenceService;

    public StaffUpskillingService(
            CandidatePublicService candidatePublicService,
            EnrollmentRepository enrollmentRepository,
            SkillCourseMappingRepository mappingRepository,
            LearningPersistenceService persistenceService) {
        this.candidatePublicService = candidatePublicService;
        this.enrollmentRepository = enrollmentRepository;
        this.mappingRepository = mappingRepository;
        this.persistenceService = persistenceService;
    }

    /** One cohort row before DTO mapping: profile summary + DT-01 snapshot + enrollments. */
    private record CohortRow(
            CandidatePublicSummaryDto candidate,
            CandidateGapSnapshotDto snapshot,
            List<Enrollment> enrollments) {}

    /**
     * Paginated cohort after class/course, enrollment-status and missing-skill filters.
     *
     * @param page 1-based page number
     * @param size page size, {@code 1..100}
     */
    public PageResponse<StaffUpskillingCandidateDto> listUpskilling(
            String courseName,
            String classCode,
            EnrollmentStatus status,
            Integer skillId,
            int page,
            int size) {
        if (page < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new ValidationException(
                    "Tham số phân trang không hợp lệ (page >= 1, 1 <= size <= 100)");
        }
        validateSkillId(skillId);
        List<CohortRow> filtered = filterRows(loadCohort(courseName, classCode), status, skillId);
        int total = filtered.size();
        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        int from = Math.min((page - 1) * size, total);
        int to = Math.min(from + size, total);
        Map<String, String> courseNames = courseNamesOf(filtered);
        List<StaffUpskillingCandidateDto> items =
                filtered.subList(from, to).stream()
                        .map(row -> toCandidateDto(row, courseNames))
                        .toList();
        return new PageResponse<>(items, page, size, total, totalPages);
    }

    /** Every filtered row (no pagination) — the exact population the Excel export must match. */
    public List<StaffUpskillingCandidateDto> listAllForExport(
            String courseName, String classCode, EnrollmentStatus status, Integer skillId) {
        validateSkillId(skillId);
        List<CohortRow> filtered = filterRows(loadCohort(courseName, classCode), status, skillId);
        Map<String, String> courseNames = courseNamesOf(filtered);
        return filtered.stream().map(row -> toCandidateDto(row, courseNames)).toList();
    }

    /** Cohort totals; optional class/course filters narrow the scanned population. */
    public StaffUpskillingSummaryDto summarize(String courseName, String classCode) {
        List<CohortRow> rows = loadCohort(courseName, classCode);
        long inProgress = rows.stream().filter(StaffUpskillingService::isStudying).count();
        long completed = rows.stream().filter(StaffUpskillingService::hasCompleted).count();
        long totalEnrollments = rows.stream().mapToLong(row -> row.enrollments().size()).sum();

        Map<Integer, TopMissingSkillDto> bySkill = new LinkedHashMap<>();
        Map<Integer, Long> counts = new HashMap<>();
        for (CohortRow row : rows) {
            if (row.snapshot() == null) {
                continue;
            }
            Map<Integer, CandidateMissingSkillDto> distinctBySkill = new LinkedHashMap<>();
            for (CandidateMissingSkillDto missing : row.snapshot().missingSkills()) {
                distinctBySkill.putIfAbsent(missing.skillId(), missing);
            }
            for (CandidateMissingSkillDto missing : distinctBySkill.values()) {
                counts.merge(missing.skillId(), 1L, Long::sum);
                bySkill.putIfAbsent(
                        missing.skillId(),
                        new TopMissingSkillDto(
                                missing.skillId(), missing.skillCode(), missing.skillName(), 0));
            }
        }
        List<TopMissingSkillDto> top =
                bySkill.values().stream()
                        .map(
                                skill ->
                                        new TopMissingSkillDto(
                                                skill.skillId(),
                                                skill.skillCode(),
                                                skill.skillName(),
                                                counts.getOrDefault(skill.skillId(), 0L)))
                        .sorted(
                                Comparator.comparingLong(TopMissingSkillDto::candidateCount)
                                        .reversed()
                                        .thenComparing(TopMissingSkillDto::skillCode))
                        .limit(TOP_MISSING_LIMIT)
                        .toList();
        return new StaffUpskillingSummaryDto(
                rows.size(), inProgress, completed, totalEnrollments, top);
    }

    /**
     * DT-03 ACTIVE learning path of one candidate, for the row drill-down. Throws {@code 404
     * NOT_FOUND} (via {@link LearningPersistenceService#getLearningPath}) when the candidate has no
     * path yet.
     */
    public LearningPathResponse getCandidateLearningPath(long candidateId) {
        if (candidateId <= 0) {
            throw new ValidationException("ID ứng viên phải là số dương");
        }
        return persistenceService.getLearningPath(candidateId);
    }

    private List<CohortRow> loadCohort(String courseName, String classCode) {
        List<CandidatePublicSummaryDto> candidates =
                candidatePublicService.findCandidateSummariesByClassAndCourse(
                        courseName, classCode);
        if (candidates.isEmpty()) {
            return List.of();
        }
        List<Long> userIds = candidates.stream().map(CandidatePublicSummaryDto::userId).toList();
        Map<Long, List<Enrollment>> enrollmentsByUser = new HashMap<>();
        for (Enrollment enrollment :
                enrollmentRepository.findByUserIdInOrderByEnrolledAtDescIdDesc(userIds)) {
            enrollmentsByUser
                    .computeIfAbsent(enrollment.getUserId(), key -> new ArrayList<>())
                    .add(enrollment);
        }
        Map<Long, CandidateGapSnapshotDto> snapshots =
                candidatePublicService.getGapSnapshotsByUserIds(userIds);
        return candidates.stream()
                .map(
                        candidate ->
                                new CohortRow(
                                        candidate,
                                        snapshots.get(candidate.userId()),
                                        enrollmentsByUser.getOrDefault(
                                                candidate.userId(), List.of())))
                .toList();
    }

    private List<CohortRow> filterRows(
            List<CohortRow> rows, EnrollmentStatus status, Integer skillId) {
        return rows.stream()
                .filter(
                        row ->
                                status == null
                                        || row.enrollments().stream()
                                                .anyMatch(
                                                        enrollment ->
                                                                enrollment.getStatus() == status))
                .filter(
                        row ->
                                skillId == null
                                        || (row.snapshot() != null
                                                && row.snapshot().missingSkills().stream()
                                                        .anyMatch(
                                                                missing ->
                                                                        skillId.equals(
                                                                                missing
                                                                                        .skillId()))))
                .toList();
    }

    private Map<String, String> courseNamesOf(List<CohortRow> rows) {
        List<Integer> skillIds =
                rows.stream()
                        .flatMap(row -> row.enrollments().stream())
                        .map(Enrollment::getSkillId)
                        .distinct()
                        .toList();
        Map<String, String> names = new HashMap<>();
        if (!skillIds.isEmpty()) {
            for (SkillCourseMapping mapping : mappingRepository.findBySkillIdIn(skillIds)) {
                names.putIfAbsent(mapping.getLmsCourseId(), mapping.getCourseName());
            }
        }
        return names;
    }

    private StaffUpskillingCandidateDto toCandidateDto(
            CohortRow row, Map<String, String> courseNames) {
        List<StaffUpskillingEnrollmentDto> enrollments =
                row.enrollments().stream()
                        .map(
                                enrollment ->
                                        new StaffUpskillingEnrollmentDto(
                                                enrollment.getLmsCourseId(),
                                                courseNames.get(enrollment.getLmsCourseId()),
                                                enrollment.getSkillId(),
                                                enrollment.getStatus().name(),
                                                enrollment.getProgress(),
                                                enrollment.getScore()))
                        .toList();
        return new StaffUpskillingCandidateDto(
                row.candidate().userId(),
                row.candidate().fullName(),
                row.candidate().classCode(),
                row.candidate().courseName(),
                row.snapshot() == null ? null : row.snapshot().target(),
                row.snapshot() == null ? List.of() : row.snapshot().missingSkills(),
                enrollments,
                row.snapshot() == null ? null : row.snapshot().readiness());
    }

    private static boolean isStudying(CohortRow row) {
        return row.enrollments().stream()
                .anyMatch(
                        enrollment ->
                                enrollment.getStatus() == EnrollmentStatus.ENROLLED
                                        || enrollment.getStatus() == EnrollmentStatus.IN_PROGRESS);
    }

    private static boolean hasCompleted(CohortRow row) {
        return row.enrollments().stream()
                .anyMatch(enrollment -> enrollment.getStatus() == EnrollmentStatus.COMPLETED);
    }

    private static void validateSkillId(Integer skillId) {
        if (skillId != null && skillId <= 0) {
            throw new ValidationException("ID kỹ năng phải là số dương");
        }
    }
}
