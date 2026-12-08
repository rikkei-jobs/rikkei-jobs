
package com.rikkei.jobs.candidate.model;

import java.io.Serializable;
import java.time.OffsetDateTime;
import java.util.Objects;

public class UserBadgeId implements Serializable {

    private static final long serialVersionUID = 1L;

    private Long userId;
    private Long badgeId;
    private OffsetDateTime grantedAt;

    public UserBadgeId() {
    }

    public UserBadgeId(
        Long userId,
        Long badgeId,
        OffsetDateTime grantedAt) {
        this.userId = userId;
        this.badgeId = badgeId;
        this.grantedAt = grantedAt;
    }

    @Override
    public boolean equals(Object object) {
        if (this == object) {
            return true;
        }

        if (!(object instanceof UserBadgeId that)) {
            return false;
        }

        return Objects.equals(userId, that.userId)
            && Objects.equals(badgeId, that.badgeId)
            && Objects.equals(grantedAt, that.grantedAt);
    }

    @Override
    public int hashCode() {
        return Objects.hash(userId, badgeId, grantedAt);
    }
}
