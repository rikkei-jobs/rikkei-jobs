package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.recruitment.dto.HiredApplicationDto;
import com.rikkei.jobs.recruitment.dto.MentorInterviewRoundDto;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.InterviewRound;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.InterviewRoundRepository;
import com.rikkei.jobs.recruitment.service.RecruitmentPublicService;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Public service implementation for recruitment module boundaries (Rule 14). */
@Service
@Transactional(readOnly = true)
public class RecruitmentPublicServiceImpl implements RecruitmentPublicService {

    private final InterviewRoundRepository interviewRoundRepository;
    private final ApplicationRepository applicationRepository;

    public RecruitmentPublicServiceImpl(
            InterviewRoundRepository interviewRoundRepository,
            ApplicationRepository applicationRepository) {
        this.interviewRoundRepository = interviewRoundRepository;
        this.applicationRepository = applicationRepository;
    }

    @Override
    public List<MentorInterviewRoundDto> findInterviewRoundsForMentor(String interviewerEmail) {
        if (interviewerEmail == null || interviewerEmail.isBlank()) {
            return List.of();
        }
        List<InterviewRound> rounds =
                interviewRoundRepository.findAllByInterviewerEmailIgnoreCase(
                        interviewerEmail.trim());
        if (rounds.isEmpty()) {
            return List.of();
        }

        Set<Long> applicationIds =
                rounds.stream().map(round -> round.getApplicationId()).collect(Collectors.toSet());
        Map<Long, Application> applicationMap =
                applicationRepository.findAllById(applicationIds).stream()
                        .collect(Collectors.toMap(app -> app.getId(), Function.identity()));

        List<MentorInterviewRoundDto> result = new ArrayList<>(rounds.size());
        for (InterviewRound round : rounds) {
            Application application = applicationMap.get(round.getApplicationId());
            if (application == null) {
                continue;
            }
            result.add(
                    new MentorInterviewRoundDto(
                            round.getId(),
                            application.getUserId(),
                            round.getRoundNo(),
                            round.getName(),
                            round.getScheduledAt()));
        }
        return List.copyOf(result);
    }

    @Override
    public boolean isInterviewerAssignedToRound(
            Long interviewRoundId, Long candidateUserId, String interviewerEmail) {
        if (interviewRoundId == null
                || interviewRoundId <= 0
                || candidateUserId == null
                || candidateUserId <= 0
                || interviewerEmail == null
                || interviewerEmail.isBlank()) {
            return false;
        }
        Optional<InterviewRound> roundOpt = interviewRoundRepository.findById(interviewRoundId);
        if (roundOpt.isEmpty()) {
            return false;
        }
        InterviewRound round = roundOpt.get();
        if (round.getInterviewerEmail() == null
                || !round.getInterviewerEmail().trim().equalsIgnoreCase(interviewerEmail.trim())) {
            return false;
        }
        return applicationRepository.existsByIdAndUserId(round.getApplicationId(), candidateUserId);
    }

    @Override
    public List<HiredApplicationDto> findHiredApplicationsByJobIds(Set<Long> jobIds) {
        if (jobIds == null || jobIds.isEmpty()) {
            return List.of();
        }
        return applicationRepository
                .findByJobIdInAndStatus(jobIds, ApplicationStatus.HIRED)
                .stream()
                .map(app -> new HiredApplicationDto(app.getId(), app.getJobId(), app.getUserId()))
                .toList();
    }

    @Override
    public Optional<Long> findHiredApplicationId(Long jobId, Long userId) {
        if (jobId == null || jobId <= 0 || userId == null || userId <= 0) {
            return Optional.empty();
        }
        return applicationRepository
                .findByJobIdAndUserIdAndStatus(jobId, userId, ApplicationStatus.HIRED)
                .map(Application::getId);
    }
}
