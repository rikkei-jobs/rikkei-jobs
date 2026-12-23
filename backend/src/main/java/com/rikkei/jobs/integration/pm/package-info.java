/**
 * PM Integration Module (`TT-04`). Responsible for issuing and resolving signed-in mentor
 * evaluation links requested by the external `lms-pm` service. Table ownership: `evaluation_links`.
 * Cross-module FKs and JOINs are strictly prohibited (`user_id` and `evaluation_id` are stored as
 * scalar BIGINTs). Cross-module contracts: consumes `IdentityPublicService`,
 * `InternshipPublicService`, `EvaluationService`, and `EvaluationTemplateService`.
 */
package com.rikkei.jobs.integration.pm;
