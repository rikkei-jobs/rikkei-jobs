package com.rikkei.jobs.recruitment.model;

import java.util.Collections;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

/**
 * Encapsulates strict non-backward recruitment status transitions for UT-02.
 *
 * <p>Transition to OFFER from INTERVIEW is deliberately disallowed via manual transition and
 * reserved exclusively for UT-07's offer creation flow.
 */
public final class ApplicationStatusTransitionMatrix {

    private static final Map<ApplicationStatus, Set<ApplicationStatus>> VALID_TRANSITIONS;

    static {
        Map<ApplicationStatus, Set<ApplicationStatus>> map = new EnumMap<>(ApplicationStatus.class);
        map.put(
                ApplicationStatus.SUBMITTED,
                EnumSet.of(ApplicationStatus.SCREENING, ApplicationStatus.REJECTED));
        map.put(
                ApplicationStatus.SCREENING,
                EnumSet.of(ApplicationStatus.INTERVIEW, ApplicationStatus.REJECTED));
        map.put(ApplicationStatus.INTERVIEW, EnumSet.of(ApplicationStatus.REJECTED));
        map.put(ApplicationStatus.OFFER, Collections.emptySet());
        map.put(ApplicationStatus.HIRED, Collections.emptySet());
        map.put(ApplicationStatus.REJECTED, Collections.emptySet());
        map.put(ApplicationStatus.WITHDRAWN, Collections.emptySet());
        VALID_TRANSITIONS = Collections.unmodifiableMap(map);
    }

    private ApplicationStatusTransitionMatrix() {}

    public static boolean isValidTransition(ApplicationStatus from, ApplicationStatus to) {
        if (from == null || to == null) {
            return false;
        }
        Set<ApplicationStatus> allowed = VALID_TRANSITIONS.get(from);
        return allowed != null && allowed.contains(to);
    }

    public static Set<ApplicationStatus> getAllowedNextStatuses(ApplicationStatus from) {
        if (from == null) {
            return Collections.emptySet();
        }
        return VALID_TRANSITIONS.getOrDefault(from, Collections.emptySet());
    }
}
