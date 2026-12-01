package com.rikkei.jobs.internship.service;

import com.rikkei.jobs.internship.dto.MentorInternshipAssignmentDto;
import com.rikkei.jobs.internship.dto.MentorInternshipTaskDto;
import java.util.List;
import java.util.Optional;

/**
 * Public service contract of the internship module exposed to other modules according to Rule 14.
 */
public interface InternshipPublicService {

    List<MentorInternshipAssignmentDto> findAssignmentsForMentor(
            String mentorEmail, String batchId);

    boolean isMentorAssignedToBatch(Long candidateUserId, String batchId, String mentorEmail);

    Optional<List<MentorInternshipTaskDto>> getTasksForMentorBatch(
            Long candidateUserId, String batchId, String mentorEmail);
}
