/**
 * Internship IOC Module. Responsible for syncing and serving IOC internship batches, accepted
 * tasks, and STAFF/HR internship placement workflows (`TT-01`, `TT-02`). Table ownership:
 * internships, internship_tasks, internship_placements. Cross-module FKs and JOINs are strictly
 * prohibited (`user_id`, `job_id`, `application_id`, `placed_by` are stored as scalar BIGINTs).
 * Cross-module contracts: consumes `IdentityPublicService`, `CandidatePublicService`,
 * `JobQueryService`, and `RecruitmentPublicService`.
 */
package com.rikkei.jobs.internship;
