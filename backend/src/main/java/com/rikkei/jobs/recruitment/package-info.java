/**
 * Recruitment & Application Module (MOD-06, Rounds UT-01, UT-02, UT-06 & UT-07).
 *
 * <p>Responsible for candidate job applications, immutable CV PDF snapshot capture and download,
 * 7-state application lifecycle validation, transition audit history, interview rounds, interview
 * slot proposals and Rikkei Meet schedules with 24h/1h reminders, job offers, employment records,
 * and post-commit HR/candidate email notifications.
 *
 * <p>Table ownership: {@code applications}, {@code application_status_history}, {@code
 * application_cv_snapshots}, {@code interview_rounds}, {@code interview_slots}, {@code
 * interview_schedules}, {@code offers}, {@code employment_records}, {@code match_scores}, {@code
 * shortlists}, {@code job_invitations}. Cross-module foreign keys and SQL JOINs are strictly
 * prohibited; references to external module entities ({@code job_id}, {@code company_id}, {@code
 * user_id}, {@code cv_id}, {@code actor_id}) are stored as plain scalar {@code BIGINT} IDs.
 *
 * <p>Inter-module contracts (Rule 14): consumes {@code IdentityPublicService} (HR/candidate
 * recipients, active candidate checks, and role checks), {@code JobQueryService} via {@code
 * JobVerificationClient}, {@code JobMatchService}, {@code HrSourcingService}, and {@code
 * CandidateInvitationService} (JD eligibility, skill requirements, skill ID resolution, batch
 * summaries, and company ownership), {@code CandidatePublicService} (verified skill scores, HS-05
 * public summaries, profile visibility, and HS-04 owned CV PDF snapshots), and owns {@code CvPort}
 * and {@code JobMatchPublicService}. Listens synchronously to {@code JobSkillsChangedEvent} and
 * {@code CandidateSkillsChangedEvent} to invalidate {@code match_scores}, and publishes {@code
 * ApplicationSubmittedEvent}, {@code CandidateTransitionNotificationEvent}, {@code
 * OfferSentNotificationEvent}, {@code InterviewConfirmedNotificationEvent}, {@code
 * InterviewRescheduledNotificationEvent}, and {@code JobInvitationSentEvent} for {@code
 * AFTER_COMMIT} async notification dispatch.
 */
package com.rikkei.jobs.recruitment;
