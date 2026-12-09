package com.rikkei.jobs.learning.service;

import com.rikkei.jobs.learning.config.LearningProperties;
import com.rikkei.jobs.learning.model.EnrollmentStatus;
import com.rikkei.jobs.learning.repository.EnrollmentRepository;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Daily refresh of tracked LMS enrollment progress (DT-02). Uses a PostgreSQL session advisory lock
 * so clustered instances never run concurrently, and pages over the distinct candidates holding an
 * unfinished enrollment.
 */
@Service
public class EnrollmentRefreshJob {

    public static final long ADVISORY_LOCK_KEY = 3129045721886341201L;
    private static final Logger log = LoggerFactory.getLogger(EnrollmentRefreshJob.class);
    private static final List<EnrollmentStatus> PENDING_STATUSES =
            List.of(EnrollmentStatus.ENROLLED, EnrollmentStatus.IN_PROGRESS);

    private final DataSource dataSource;
    private final EnrollmentRepository enrollmentRepository;
    private final LearningService learningService;
    private final LearningProperties learningProperties;

    public EnrollmentRefreshJob(
            DataSource dataSource,
            EnrollmentRepository enrollmentRepository,
            LearningService learningService,
            LearningProperties learningProperties) {
        this.dataSource = dataSource;
        this.enrollmentRepository = enrollmentRepository;
        this.learningService = learningService;
        this.learningProperties = learningProperties;
    }

    @Scheduled(
            cron = "${app.learning.refresh-cron:0 30 1 * * *}",
            zone = "${app.learning.refresh-zone:Asia/Ho_Chi_Minh}")
    public void scheduledRefresh() {
        try {
            runRefresh();
        } catch (RuntimeException ex) {
            log.error(
                    "Daily LMS enrollment refresh job failed unexpectedly: exceptionType={}",
                    ex.getClass().getName(),
                    ex);
        }
    }

    public void runRefresh() {
        try (Connection connection = dataSource.getConnection()) {
            if (!tryAcquireAdvisoryLock(connection)) {
                log.debug(
                        "Skipping enrollment refresh; advisory lock {} held by another instance",
                        ADVISORY_LOCK_KEY);
                return;
            }
            try {
                refreshPendingCandidates();
            } finally {
                releaseAdvisoryLock(connection);
            }
        } catch (SQLException ex) {
            throw new IllegalStateException(
                    "Failed to manage PostgreSQL advisory lock for enrollment refresh", ex);
        }
    }

    private void refreshPendingCandidates() {
        int pageSize = Math.max(1, Math.min(100, learningProperties.getRefreshPageSize()));
        int page = 0;
        int totalPages = 1;

        while (page < totalPages) {
            Page<Long> userIds =
                    enrollmentRepository.findDistinctUserIdsByStatusIn(
                            PENDING_STATUSES, PageRequest.of(page, pageSize));
            totalPages = userIds.getTotalPages();
            for (Long userId : userIds.getContent()) {
                try {
                    learningService.refresh(userId);
                } catch (RuntimeException ex) {
                    log.warn(
                            "Enrollment refresh failed for candidate userId={}: {}",
                            userId,
                            ex.getClass().getSimpleName());
                }
            }
            page++;
        }
    }

    private boolean tryAcquireAdvisoryLock(Connection connection) throws SQLException {
        try (PreparedStatement stmt =
                connection.prepareStatement("SELECT pg_try_advisory_lock(?)")) {
            stmt.setLong(1, ADVISORY_LOCK_KEY);
            try (ResultSet rs = stmt.executeQuery()) {
                return rs.next() && rs.getBoolean(1);
            }
        }
    }

    private void releaseAdvisoryLock(Connection connection) {
        try (PreparedStatement stmt = connection.prepareStatement("SELECT pg_advisory_unlock(?)")) {
            stmt.setLong(1, ADVISORY_LOCK_KEY);
            stmt.execute();
        } catch (SQLException ex) {
            log.warn(
                    "Failed to release PostgreSQL advisory lock {} after enrollment refresh",
                    ADVISORY_LOCK_KEY,
                    ex);
        }
    }
}
