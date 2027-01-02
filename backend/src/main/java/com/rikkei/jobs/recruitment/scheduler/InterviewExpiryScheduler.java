package com.rikkei.jobs.recruitment.scheduler;

import com.rikkei.jobs.recruitment.service.InterviewScheduleService;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Every 5 minutes, expires unanswered interview slots and marks overdue meetings as no-shows, under
 * a PostgreSQL session advisory lock so clustered instances never double-notify.
 */
@Component
public class InterviewExpiryScheduler {

    public static final long ADVISORY_LOCK_KEY = 7391846205193847262L;
    private static final Logger log = LoggerFactory.getLogger(InterviewExpiryScheduler.class);

    private final DataSource dataSource;
    private final InterviewScheduleService interviewScheduleService;

    public InterviewExpiryScheduler(
            DataSource dataSource, InterviewScheduleService interviewScheduleService) {
        this.dataSource = dataSource;
        this.interviewScheduleService = interviewScheduleService;
    }

    @Scheduled(
            cron = "${app.recruitment.interview-expiry-cron:0 */5 * * * *}",
            zone = "${app.recruitment.interview-expiry-zone:UTC}")
    public void expireOverdueInterviewsEvery5Minutes() {
        try {
            runWithAdvisoryLock();
        } catch (RuntimeException ex) {
            log.error(
                    "Interview expiry scheduled job failed unexpectedly: exceptionType={}",
                    ex.getClass().getName(),
                    ex);
        }
    }

    public int runWithAdvisoryLock() {
        try (Connection connection = dataSource.getConnection()) {
            if (!tryAcquireAdvisoryLock(connection)) {
                log.debug(
                        "Skipping interview expiry; advisory lock {} held by another instance",
                        ADVISORY_LOCK_KEY);
                return 0;
            }
            try {
                return interviewScheduleService.expireOverdueInterviews();
            } finally {
                releaseAdvisoryLock(connection);
            }
        } catch (SQLException ex) {
            throw new IllegalStateException(
                    "Failed to manage PostgreSQL advisory lock for interview expiry", ex);
        }
    }

    private static boolean tryAcquireAdvisoryLock(Connection connection) throws SQLException {
        try (PreparedStatement stmt =
                connection.prepareStatement("SELECT pg_try_advisory_lock(?)")) {
            stmt.setLong(1, ADVISORY_LOCK_KEY);
            try (ResultSet rs = stmt.executeQuery()) {
                return rs.next() && rs.getBoolean(1);
            }
        }
    }

    private static void releaseAdvisoryLock(Connection connection) {
        try (PreparedStatement stmt = connection.prepareStatement("SELECT pg_advisory_unlock(?)")) {
            stmt.setLong(1, ADVISORY_LOCK_KEY);
            stmt.execute();
        } catch (SQLException ex) {
            log.warn(
                    "Failed to release PostgreSQL advisory lock {} after interview expiry",
                    ADVISORY_LOCK_KEY,
                    ex);
        }
    }
}
