package com.rikkei.jobs.company.service;

import com.rikkei.jobs.company.repository.JobRepository;
import java.time.Clock;
import java.time.OffsetDateTime;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Daily job that closes approved JDs whose deadline has passed (DN-07). */
@Component
public class JobExpiryJob {

    private static final Logger log = LoggerFactory.getLogger(JobExpiryJob.class);

    private final JobRepository jobRepository;
    private final Clock clock;

    public JobExpiryJob(JobRepository jobRepository, Clock clock) {
        this.jobRepository = jobRepository;
        this.clock = clock;
    }

    @Scheduled(cron = "${app.jobs.expiry-cron:0 10 0 * * *}", zone = "Asia/Ho_Chi_Minh")
    @Transactional
    public void closeExpiredJobs() {
        int closed = jobRepository.closeExpiredApproved(OffsetDateTime.now(clock));
        if (closed > 0) {
            log.info("Closed {} expired job descriptions", closed);
        }
    }
}
