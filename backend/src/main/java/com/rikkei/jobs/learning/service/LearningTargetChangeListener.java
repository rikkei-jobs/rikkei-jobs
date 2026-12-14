package com.rikkei.jobs.learning.service;

import com.rikkei.jobs.candidate.dto.CandidateTargetChangedEvent;
import java.time.Clock;
import java.time.OffsetDateTime;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Listens for {@link CandidateTargetChangedEvent} across module boundaries (Rule 14) and archives
 * the candidate's previous ACTIVE learning path while regenerating a new path for the updated
 * target using database state only (Rule 13).
 */
@Component
public class LearningTargetChangeListener {

    private final LearningPersistenceService persistenceService;
    private final Clock clock;

    public LearningTargetChangeListener(
            LearningPersistenceService persistenceService, Clock clock) {
        this.persistenceService = persistenceService;
        this.clock = clock;
    }

    @EventListener
    public void onTargetChanged(CandidateTargetChangedEvent event) {
        if (event == null || event.userId() == null) {
            return;
        }
        persistenceService.archiveAndRegenerateIfTargetDiffers(
                event.userId(), event.targetType(), event.targetId(), OffsetDateTime.now(clock));
    }
}
