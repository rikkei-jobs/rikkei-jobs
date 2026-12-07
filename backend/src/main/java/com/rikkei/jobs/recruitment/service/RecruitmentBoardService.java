package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.JobBoardResponse;

/** Service building the 6-column Kanban recruitment board for a Job Description (UT-04). */
public interface RecruitmentBoardService {

    JobBoardResponse getJobBoard(Long jobId, UserPrincipal principal);
}
