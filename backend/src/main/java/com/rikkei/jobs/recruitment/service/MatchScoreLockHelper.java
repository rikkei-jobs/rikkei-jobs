package com.rikkei.jobs.recruitment.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;
import org.springframework.stereotype.Service;

/**
 * Acquires PostgreSQL transaction-scoped advisory locks in a canonical {@code job -> user} order
 * using dedicated 2-argument namespaces distinct from {@code CandidateSkillLockService} ({@code
 * 0x524B534B}), preventing READ COMMITTED stale/upsert races without AB-BA deadlocks.
 */
@Service
public class MatchScoreLockHelper {

    private static final int JOB_LOCK_NAMESPACE = 0x4D534A42;
    private static final int USER_LOCK_NAMESPACE = 0x4D535553;
    private static final int BULK_LOCK_NAMESPACE = 0x4D53424B;

    private final JdbcTemplate jdbcTemplate;

    public MatchScoreLockHelper(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void lockJob(Long jobId) {
        if (jobId == null || jobId <= 0) {
            return;
        }
        acquireLock(JOB_LOCK_NAMESPACE, foldKey(jobId));
    }

    public void lockUser(Long userId) {
        if (userId == null || userId <= 0) {
            return;
        }
        acquireLock(USER_LOCK_NAMESPACE, foldKey(userId));
    }

    /** Held shared by every candidate score change so they never block one another. */
    public void lockScoreChange() {
        acquire("SELECT pg_advisory_xact_lock_shared(?, ?)", BULK_LOCK_NAMESPACE, 0);
    }

    /** Held exclusively while many candidates are scored, so no change slips in unnoticed. */
    public void lockBulkScoring() {
        acquireLock(BULK_LOCK_NAMESPACE, 0);
    }

    public void lockJobAndUser(Long jobId, Long userId) {
        lockJob(jobId);
        lockUser(userId);
    }

    private void acquireLock(int namespace, int key) {
        acquire("SELECT pg_advisory_xact_lock(?, ?)", namespace, key);
    }

    private void acquire(String sql, int namespace, int key) {
        jdbcTemplate.query(
                sql,
                statement -> {
                    statement.setInt(1, namespace);
                    statement.setInt(2, key);
                },
                (ResultSetExtractor<Void>) resultSet -> null);
    }

    private static int foldKey(long id) {
        return (int) (id ^ (id >>> 32));
    }
}
