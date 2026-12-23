package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.candidate.dto.CandidateSkillsChangedEvent;
import com.rikkei.jobs.company.dto.JobSkillsChangedEvent;
import com.rikkei.jobs.recruitment.repository.MatchScoreRepository;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Synchronously invalidates cached {@code match_scores} entries inside the mutating transaction
 * before commit when JD required skills or candidate verified skills change (Rule 13 & Rule 14).
 */
@Component
public class MatchScoreInvalidationListener {

    private final MatchScoreRepository matchScoreRepository;
    private final MatchScoreLockHelper matchScoreLockHelper;

    public MatchScoreInvalidationListener(
            MatchScoreRepository matchScoreRepository, MatchScoreLockHelper matchScoreLockHelper) {
        this.matchScoreRepository = matchScoreRepository;
        this.matchScoreLockHelper = matchScoreLockHelper;
    }

    @EventListener
    public void onJobSkillsChanged(JobSkillsChangedEvent event) {
        if (event == null || event.jobId() == null || event.jobId() <= 0) {
            return;
        }
        matchScoreLockHelper.lockJob(event.jobId());
        matchScoreRepository.markStaleByJobId(event.jobId());
    }

    @EventListener
    public void onCandidateSkillsChanged(CandidateSkillsChangedEvent event) {
        if (event == null || event.userId() == null || event.userId() <= 0) {
            return;
        }
        matchScoreLockHelper.lockScoreChange();
        matchScoreLockHelper.lockUser(event.userId());
        matchScoreRepository.markStaleByUserId(event.userId());
    }
}
