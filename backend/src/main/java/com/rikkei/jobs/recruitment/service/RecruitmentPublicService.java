package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.recruitment.dto.HiredApplicationDto;
import com.rikkei.jobs.recruitment.dto.MentorInterviewRoundDto;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Public service contract of the recruitment module exposed to other modules according to Rule 14.
 */
public interface RecruitmentPublicService {

    List<MentorInterviewRoundDto> findInterviewRoundsForMentor(String interviewerEmail);

    boolean isInterviewerAssignedToRound(
            Long interviewRoundId, Long candidateUserId, String interviewerEmail);

    List<HiredApplicationDto> findHiredApplicationsByJobIds(Set<Long> jobIds);

    Optional<Long> findHiredApplicationId(Long jobId, Long userId);
}
