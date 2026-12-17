/**
 * Recruitment & Application Module (MOD-06, Rounds UT-01, UT-02, UT-03, UT-04, UT-05, UT-06 &
 * UT-07).
 *
 * <p>Responsible for candidate job applications, immutable CV PDF snapshot capture and download,
 * 7-state application lifecycle validation, Kanban recruitment board, recruitment effectiveness
 * reporting and 3-sheet Excel export (UT-05), transition audit history, interview rounds, interview
 * slot proposals and Rikkei Meet schedules with 24h/1h reminders, job offers, employment records,
 * UT-03 candidate contact protection / unlock requests / audit logs, and post-commit HR/candidate
 * email notifications.
 *
 * <p>Table ownership: {@code applications}, {@code application_status_history}, {@code
 * application_cv_snapshots}, {@code interview_rounds}, {@code interview_slots}, {@code
 * interview_schedules}, {@code offers}, {@code employment_records}, {@code contact_requests},
 * {@code contact_access_logs}. Cross-module foreign keys and SQL JOINs are strictly prohibited;
 * references to external module entities ({@code job_id}, {@code company_id}, {@code user_id},
 * {@code cv_id}, {@code actor_id}, {@code hr_id}, {@code requested_by}, {@code reviewed_by}) are
 * stored as plain scalar {@code BIGINT} IDs.
 *
 * <p>Inter-module contracts (Rule 14): consumes {@code IdentityPublicService} (HR/candidate
 * recipients), {@code JobQueryService} via {@code JobVerificationClient} (JD eligibility, batch
 * summaries, and company ownership), {@code JobViewQueryService} (UT-05 report metadata and {@code
 * job_views} aggregations), {@code CompanyService} (company display summaries), {@code
 * CandidatePublicService} (verified skill scores, course cohorts, and contact-masked candidate
 * summaries), and owns {@code CvPort}. Publishes {@code ApplicationSubmittedEvent}, {@code
 * CandidateTransitionNotificationEvent}, {@code OfferSentNotificationEvent}, {@code
 * InterviewConfirmedNotificationEvent}, and {@code InterviewRescheduledNotificationEvent} for
 * {@code AFTER_COMMIT} async notification dispatch.
 */
package com.rikkei.jobs.recruitment;
