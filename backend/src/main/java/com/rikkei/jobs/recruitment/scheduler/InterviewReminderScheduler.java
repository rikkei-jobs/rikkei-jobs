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
 * Scheduled job running every 15 minutes to dispatch 24h and 1h interview reminders (UT-06). Uses a
 * PostgreSQL session advisory lock matching {@link OfferExpirationScheduler} so clustered instances
 * never emit duplicate reminders.
 */
@Component
public class InterviewReminderScheduler {

    public static final long ADVISORY_LOCK_KEY = 7391846205193847261L;
    private static final Logger log = LoggerFactory.getLogger(InterviewReminderScheduler.class);

    private final DataSource dataSource;
    private final InterviewScheduleService interviewScheduleService;

    public InterviewReminderScheduler(
            DataSource dataSource, InterviewScheduleService interviewScheduleService) {
        this.dataSource = dataSource;
        this.interviewScheduleService = interviewScheduleService;
    }

    @Scheduled(
            cron = "${app.recruitment.interview-reminder-cron:0 */15 * * * *}",
            zone = "${app.recruitment.interview-reminder-zone:UTC}")
    public void sendInterviewRemindersEvery15Minutes() {
        try {
            runWithAdvisoryLock();
        } catch (RuntimeException ex) {
            log.error(
                    "Interview reminder scheduled job failed unexpectedly: exceptionType={}",
                    ex.getClass().getName(),
                    ex);
        }
    }

    public int runWithAdvisoryLock() {
        try (Connection connection = dataSource.getConnection()) {
            if (!tryAcquireAdvisoryLock(connection)) {
                log.debug(
                        "Skipping interview reminders; advisory lock {} held by another instance",
                        ADVISORY_LOCK_KEY);
                return 0;
            }
            try {
                return interviewScheduleService.sendScheduledReminders();
            } finally {
                releaseAdvisoryLock(connection);
            }
        } catch (SQLException ex) {
            throw new IllegalStateException(
                    "Failed to manage PostgreSQL advisory lock for interview reminders", ex);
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
                    "Failed to release PostgreSQL advisory lock {} after interview reminders",
                    ADVISORY_LOCK_KEY,
                    ex);
        }
    }
}
