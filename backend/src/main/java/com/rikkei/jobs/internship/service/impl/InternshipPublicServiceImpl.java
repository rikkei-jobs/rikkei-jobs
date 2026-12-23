package com.rikkei.jobs.internship.service.impl;

import com.rikkei.jobs.internship.dto.MentorInternshipAssignmentDto;
import com.rikkei.jobs.internship.dto.MentorInternshipTaskDto;
import com.rikkei.jobs.internship.model.Internship;
import com.rikkei.jobs.internship.repository.InternshipRepository;
import com.rikkei.jobs.internship.repository.InternshipTaskRepository;
import com.rikkei.jobs.internship.service.InternshipPublicService;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Public service implementation for internship module boundaries (Rule 14). */
@Service
@Transactional(readOnly = true)
public class InternshipPublicServiceImpl implements InternshipPublicService {

    private final InternshipRepository internshipRepository;
    private final InternshipTaskRepository internshipTaskRepository;

    public InternshipPublicServiceImpl(
            InternshipRepository internshipRepository,
            InternshipTaskRepository internshipTaskRepository) {
        this.internshipRepository = internshipRepository;
        this.internshipTaskRepository = internshipTaskRepository;
    }

    @Override
    public List<MentorInternshipAssignmentDto> findAssignmentsForMentor(
            String mentorEmail, String batchId) {
        if (mentorEmail == null || mentorEmail.isBlank()) {
            return List.of();
        }
        String normalizedEmail = mentorEmail.trim();
        List<Internship> internships =
                (batchId == null || batchId.isBlank())
                        ? internshipRepository.findAllByMentorEmailIgnoreCase(normalizedEmail)
                        : internshipRepository.findAllByMentorEmailIgnoreCaseAndBatchId(
                                normalizedEmail, batchId.trim());

        return internships.stream()
                .map(
                        i ->
                                new MentorInternshipAssignmentDto(
                                        i.getId(),
                                        i.getUserId(),
                                        i.getBatchId(),
                                        i.getBatchName(),
                                        i.getEndDate()))
                .toList();
    }

    @Override
    public boolean isMentorAssignedToBatch(
            Long candidateUserId, String batchId, String mentorEmail) {
        if (candidateUserId == null
                || candidateUserId <= 0
                || batchId == null
                || batchId.isBlank()
                || mentorEmail == null
                || mentorEmail.isBlank()) {
            return false;
        }
        return internshipRepository.existsByUserIdAndBatchIdAndMentorEmailIgnoreCase(
                candidateUserId, batchId.trim(), mentorEmail.trim());
    }

    @Override
    public Optional<List<MentorInternshipTaskDto>> getTasksForMentorBatch(
            Long candidateUserId, String batchId, String mentorEmail) {
        if (candidateUserId == null
                || candidateUserId <= 0
                || batchId == null
                || batchId.isBlank()
                || mentorEmail == null
                || mentorEmail.isBlank()) {
            return Optional.empty();
        }

        Optional<Internship> internshipOpt =
                internshipRepository.findByUserIdAndBatchId(candidateUserId, batchId.trim());
        if (internshipOpt.isEmpty()) {
            return Optional.empty();
        }

        Internship internship = internshipOpt.get();
        if (internship.getMentorEmail() == null
                || !internship.getMentorEmail().trim().equalsIgnoreCase(mentorEmail.trim())) {
            return Optional.empty();
        }

        List<MentorInternshipTaskDto> tasks =
                internshipTaskRepository.findByInternshipIdOrderByIdAsc(internship.getId()).stream()
                        .map(
                                t ->
                                        new MentorInternshipTaskDto(
                                                t.getId(),
                                                t.getTitle(),
                                                t.getAcceptedScore(),
                                                t.getAcceptedAt()))
                        .toList();
        return Optional.of(tasks);
    }

    @Override
    public Set<String> getCandidateBatchIds(Long candidateUserId) {
        if (candidateUserId == null || candidateUserId <= 0) {
            return Set.of();
        }
        List<String> rawBatchIds = internshipRepository.findBatchIdsByUserId(candidateUserId);
        if (rawBatchIds == null || rawBatchIds.isEmpty()) {
            return Set.of();
        }
        return rawBatchIds.stream()
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(b -> !b.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
    }

    @Override
    public boolean matchesLegacyOrExactBatch(
            String rawBatchId, String targetBatchId, Collection<String> allCandidateBatchIds) {
        return InternshipBatchResolver.matchesLegacyOrExactBatch(
                rawBatchId, targetBatchId, allCandidateBatchIds);
    }

    @Override
    public String resolveCanonicalBatchId(
            Long candidateUserId, String rawBatchId, String mentorEmail) {
        // Zero-query fast path for canonical non-numeric batch identifiers.
        if (rawBatchId != null
                && !rawBatchId.isBlank()
                && !InternshipBatchResolver.isLegacyNumericOrBlank(rawBatchId)) {
            return rawBatchId.trim();
        }
        if (candidateUserId == null || candidateUserId <= 0) {
            return rawBatchId;
        }
        List<Internship> candidateInternships =
                internshipRepository.findAllByUserIdOrderByIdAsc(candidateUserId);
        return InternshipBatchResolver.resolveCanonicalBatchId(
                candidateInternships, rawBatchId, mentorEmail);
    }

    @Override
    public boolean isLegacyBatchIdentifier(String rawBatchId) {
        return InternshipBatchResolver.isLegacyNumericOrBlank(rawBatchId);
    }

    @Override
    public Optional<String> resolveUnambiguousLegacyBatch(
            String rawEvalBatchId, Collection<String> candidateAssignedBatches) {
        return InternshipBatchResolver.resolveUnambiguousLegacyBatch(
                rawEvalBatchId, candidateAssignedBatches);
    }
}
