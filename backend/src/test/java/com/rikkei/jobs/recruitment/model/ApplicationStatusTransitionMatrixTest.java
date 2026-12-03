package com.rikkei.jobs.recruitment.model;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("UT-02 ApplicationStatusTransitionMatrix Unit Tests")
class ApplicationStatusTransitionMatrixTest {

    @Test
    @DisplayName("SUBMITTED transitions strictly to SCREENING or REJECTED")
    void submittedTransitions() {
        assertTrue(
                ApplicationStatusTransitionMatrix.isValidTransition(
                        ApplicationStatus.SUBMITTED, ApplicationStatus.SCREENING));
        assertTrue(
                ApplicationStatusTransitionMatrix.isValidTransition(
                        ApplicationStatus.SUBMITTED, ApplicationStatus.REJECTED));
        assertFalse(
                ApplicationStatusTransitionMatrix.isValidTransition(
                        ApplicationStatus.SUBMITTED, ApplicationStatus.INTERVIEW));
        assertFalse(
                ApplicationStatusTransitionMatrix.isValidTransition(
                        ApplicationStatus.SUBMITTED, ApplicationStatus.OFFER));
    }

    @Test
    @DisplayName("SCREENING transitions strictly to INTERVIEW or REJECTED (no backward)")
    void screeningTransitions() {
        assertTrue(
                ApplicationStatusTransitionMatrix.isValidTransition(
                        ApplicationStatus.SCREENING, ApplicationStatus.INTERVIEW));
        assertTrue(
                ApplicationStatusTransitionMatrix.isValidTransition(
                        ApplicationStatus.SCREENING, ApplicationStatus.REJECTED));
        assertFalse(
                ApplicationStatusTransitionMatrix.isValidTransition(
                        ApplicationStatus.SCREENING, ApplicationStatus.SUBMITTED));
        assertFalse(
                ApplicationStatusTransitionMatrix.isValidTransition(
                        ApplicationStatus.SCREENING, ApplicationStatus.OFFER));
    }

    @Test
    @DisplayName("INTERVIEW can only transition manually to REJECTED (OFFER reserved for UT-07)")
    void interviewTransitions() {
        assertTrue(
                ApplicationStatusTransitionMatrix.isValidTransition(
                        ApplicationStatus.INTERVIEW, ApplicationStatus.REJECTED));
        assertFalse(
                ApplicationStatusTransitionMatrix.isValidTransition(
                        ApplicationStatus.INTERVIEW, ApplicationStatus.OFFER));
        assertFalse(
                ApplicationStatusTransitionMatrix.isValidTransition(
                        ApplicationStatus.INTERVIEW, ApplicationStatus.SCREENING));
    }

    @Test
    @DisplayName("Terminal and OFFER states allow no manual transitions via UT-02")
    void terminalAndOfferManualTransitionsBlocked() {
        assertEquals(
                Set.of(),
                ApplicationStatusTransitionMatrix.getAllowedNextStatuses(ApplicationStatus.OFFER));
        assertEquals(
                Set.of(),
                ApplicationStatusTransitionMatrix.getAllowedNextStatuses(ApplicationStatus.HIRED));
        assertEquals(
                Set.of(),
                ApplicationStatusTransitionMatrix.getAllowedNextStatuses(
                        ApplicationStatus.REJECTED));
        assertEquals(
                Set.of(),
                ApplicationStatusTransitionMatrix.getAllowedNextStatuses(
                        ApplicationStatus.WITHDRAWN));
    }
}
