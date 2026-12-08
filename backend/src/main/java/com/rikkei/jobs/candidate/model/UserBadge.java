
package com.rikkei.jobs.candidate.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;

@Entity
@Table(name = "user_badges")
@IdClass(UserBadgeId.class)
public class UserBadge {

    @Id
    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Id
    @Column(name = "badge_id", nullable = false)
    private Long badgeId;

    @Id
    @Column(name = "granted_at", nullable = false)
    private OffsetDateTime grantedAt;

    @Column(name = "revoked_at")
    private OffsetDateTime revokedAt;

    public UserBadge() {
    }

    public UserBadge(
        Long userId,
        Long badgeId,
        OffsetDateTime grantedAt) {
        this.userId = userId;
        this.badgeId = badgeId;
        this.grantedAt = grantedAt;
    }

    public Long getUserId() {
        return userId;
    }

    public Long getBadgeId() {
        return badgeId;
    }

    public OffsetDateTime getGrantedAt() {
        return grantedAt;
    }

    public OffsetDateTime getRevokedAt() {
        return revokedAt;
    }

    public void revoke(OffsetDateTime now) {
        this.revokedAt = now;
    }

    public boolean isActive() {
        return revokedAt == null;
    }
}
