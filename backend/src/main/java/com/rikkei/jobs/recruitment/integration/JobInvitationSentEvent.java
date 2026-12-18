package com.rikkei.jobs.recruitment.integration;

/**
 * Post-commit domain event triggering async Mailpit/SMTP email notification to a candidate invited
 * by HR (Option 2A, Rule 14 & Rule 16).
 */
public record JobInvitationSentEvent(
        Long invitationId,
        Long jobId,
        String jobTitle,
        String companyName,
        Long candidateUserId,
        String candidateEmail,
        String candidateName,
        String message) {}
