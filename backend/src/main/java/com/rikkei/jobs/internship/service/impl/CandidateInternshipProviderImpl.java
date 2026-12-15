package com.rikkei.jobs.internship.service.impl;

import com.rikkei.jobs.candidate.dto.CandidateInternshipView;
import com.rikkei.jobs.candidate.service.CandidateInternshipProvider;
import com.rikkei.jobs.internship.model.Internship;
import com.rikkei.jobs.internship.repository.InternshipRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * HS-04 provider: exposes stored internship batches to the candidate module through the
 * dependency-inverted {@link CandidateInternshipProvider} seam declared in candidate.
 */
@Service
@Transactional(readOnly = true)
public class CandidateInternshipProviderImpl implements CandidateInternshipProvider {

    private final InternshipRepository internshipRepository;

    public CandidateInternshipProviderImpl(InternshipRepository internshipRepository) {
        this.internshipRepository = internshipRepository;
    }

    @Override
    public List<CandidateInternshipView> findInternships(Long candidateUserId) {
        if (candidateUserId == null || candidateUserId <= 0) {
            return List.of();
        }
        List<Internship> internships =
                internshipRepository.findAllByUserIdOrderBySyncedAtDesc(candidateUserId);
        return internships.stream()
                .map(
                        internship ->
                                new CandidateInternshipView(
                                        internship.getBatchId(),
                                        internship.getBatchName(),
                                        internship.getGroupName(),
                                        internship.getTopicName(),
                                        internship.getStartDate(),
                                        internship.getEndDate(),
                                        internship.getFinalScore()))
                .toList();
    }
}
