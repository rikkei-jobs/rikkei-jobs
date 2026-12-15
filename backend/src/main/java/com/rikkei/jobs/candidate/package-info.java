/**
 * Candidate Profile Module. Responsible for Skill Profile, composite competency scoring, verified
 * badges, manual score adjustments, verified evidence, Rikkei standard CV, portfolios, target
 * positions and skill gap analysis. Table ownership: candidate_profiles, profile_reviews,
 * profile_edits, external_records, skill_mappings, skill_evidences, skill_scores, manual_overrides,
 * sync_runs, cvs, cv_sections, portfolios, target_positions, position_skills, candidate_targets,
 * gap_results, score_weights, badges, user_badges, score_adjustments. Cross-module FKs and JOINs
 * are strictly prohibited. Cross-module contracts: `CandidatePublicService` exposes profile
 * visibility (`isProfilePublic`), skill score queries, mentor evidence recording, and idempotent PM
 * internship result recording (`recordPmInternshipResults`, preserving omitted historical records
 * locally).
 */
package com.rikkei.jobs.candidate;
