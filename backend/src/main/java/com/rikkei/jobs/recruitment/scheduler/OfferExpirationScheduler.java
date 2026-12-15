package com.rikkei.jobs.recruitment.scheduler;

import com.rikkei.jobs.recruitment.service.OfferService;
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
 * Hourly scheduled job that expires overdue {@code SENT} offers and rejects their applications
 * (UT-07). Uses a PostgreSQL session advisory lock matching {@code EnrollmentRefreshJob} so
 * clustered instances never collide.
 */
@Component
public class OfferExpirationScheduler {

    public static final long ADVISORY_LOCK_KEY = 4829103847192045123L;
    private static final Logger log = LoggerFactory.getLogger(OfferExpirationScheduler.class);

    private final DataSource dataSource;
    private final OfferService offerService;

    public OfferExpirationScheduler(DataSource dataSource, OfferService offerService) {
        this.dataSource = dataSource;
        this.offerService = offerService;
    }

    @Scheduled(
            cron = "${app.recruitment.offer-expiration-cron:0 0 * * * *}",
            zone = "${app.recruitment.offer-expiration-zone:UTC}")
    public void expireOverdueOffersHourly() {
        try {
            runWithAdvisoryLock();
        } catch (RuntimeException ex) {
            log.error(
                    "Hourly offer expiration job failed unexpectedly: exceptionType={}",
                    ex.getClass().getName(),
                    ex);
        }
    }

    public int runWithAdvisoryLock() {
        try (Connection connection = dataSource.getConnection()) {
            if (!tryAcquireAdvisoryLock(connection)) {
                log.debug(
                        "Skipping offer expiration; advisory lock {} held by another instance",
                        ADVISORY_LOCK_KEY);
                return 0;
            }
            try {
                return offerService.expireOverdueOffers();
            } finally {
                releaseAdvisoryLock(connection);
            }
        } catch (SQLException ex) {
            throw new IllegalStateException(
                    "Failed to manage PostgreSQL advisory lock for offer expiration", ex);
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
                    "Failed to release PostgreSQL advisory lock {} after offer expiration",
                    ADVISORY_LOCK_KEY,
                    ex);
        }
    }
}
