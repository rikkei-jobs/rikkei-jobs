package com.rikkei.jobs.company.service;

import com.rikkei.jobs.company.model.JobView;
import com.rikkei.jobs.company.repository.JobViewRepository;
import java.time.Clock;
import java.time.OffsetDateTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Records one row per opened job detail (DN-04), read by the recruitment report (UT-05). */
@Service
public class JobViewRecorder {

    private final JobViewRepository jobViewRepository;
    private final Clock clock;

    public JobViewRecorder(JobViewRepository jobViewRepository, Clock clock) {
        this.jobViewRepository = jobViewRepository;
        this.clock = clock;
    }

    /** viewerUserId is null for guests. */
    @Transactional
    public void record(Long jobId, Long viewerUserId) {
        JobView view = new JobView();
        view.setJobId(jobId);
        view.setViewerUserId(viewerUserId);
        view.setViewedAt(OffsetDateTime.now(clock));
        jobViewRepository.save(view);
    }
}
