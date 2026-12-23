package com.rikkei.jobs.candidate.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;
import org.springframework.stereotype.Service;

/**
 * Acquires a PostgreSQL transaction-scoped advisory lock per candidate user ID using a dedicated
 * 2-argument namespace so concurrent CV creation serializes atomically before checking the 5-CV
 * cap.
 */
@Service
public class CandidateCvLockService {

    private static final int CANDIDATE_CV_LOCK_NAMESPACE = 0x524B4356;

    private final JdbcTemplate jdbcTemplate;

    public CandidateCvLockService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void lockCandidateCvs(Long userId) {
        if (userId == null || userId <= 0) {
            return;
        }
        int userKey = (int) (userId ^ (userId >>> 32));
        jdbcTemplate.query(
                "SELECT pg_advisory_xact_lock(?, ?)",
                statement -> {
                    statement.setInt(1, CANDIDATE_CV_LOCK_NAMESPACE);
                    statement.setInt(2, userKey);
                },
                (ResultSetExtractor<Void>) resultSet -> null);
    }
}
