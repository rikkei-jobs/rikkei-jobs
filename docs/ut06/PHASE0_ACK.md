# UT-06 (T0236BB) — Phase 0 Acknowledgment

## 1. Starting Git State and Immutable Migration Checksums

### 1.1 Starting Git State (`D:\GitHub\Rikkei\rikkei-jobs`)

- `git branch --show-current`: `feature/UT-06-interview-schedule`
- `HEAD`: `00d27fe71db2e42340fe349a300134896fc1b582`
- `MERGE_HEAD`: `a58c2d9c01c54f80b8071f8fe35da34e1baa54aa` (`origin/develop`, uncommitted merge in progress)
- Remaining `UU` conflicts in `backend/**`: `6` files on disk (`RoutePolicyRegistry.java`, `recruitment/package-info.java`, `InterviewRoundResponse.java`, `RecruitmentProcessServiceImpl.java`, `DefaultProfileIntegrationTest.java`, `ProfileSeparationIntegrationTest.java`) plus `2` deleted-in-origin/develop files already removed from disk (`RecruitmentMailService.java`, `RecruitmentMapper.java`)
- Superseded conflicting migrations `V19__interview_slots_and_schedules.sql` and `V20__dev_interview_schedules_seed.sql` already removed from disk; renumbering cleanly to `V65__interview_slots_and_schedules.sql` (prod) and `V66__dev_interview_schedules_seed.sql` (dev)

### 1.2 Immutable Baseline Migrations

All `46` pre-existing Flyway migrations (`25` production in `backend/src/main/resources/db/migration/` through `V63`, `21` dev seeds in `backend/src/main/resources/db/migration-dev/` through `V64`) remain strictly unmodified. New UT-06 migrations are strictly `V65__interview_slots_and_schedules.sql` (prod, odd) and `V66__dev_interview_schedules_seed.sql` (dev, even).

---

## 2. Files Read Before Any Edit

- Entrypoints: `CLAUDE.md`, `GEMINI.md`, `AGENTS.md`
- Base prompt & specs: `D:\GitHub\Rikkei\.agents\PROMPT_BASE_RULES_EN.txt`, `UT-06_T0236BB.md`, `SPEC.md`
- All 16 rules in `.claude/rules/`: `01-project-context.md` through `16-backend-integrations.md`
- Applicable backend & verification skills in `.claude/skills/<skill-name>/SKILL.md`:
  - `using-rikkei-skills`
  - `flyway-migration-authoring`
  - `backend-module-feature`
  - `backend-module-boundaries`
  - `backend-persistence-performance`
  - `spring-security-rbac-endpoint`
  - `api-contract-and-errors`
  - `external-system-integration-and-mock`
  - `security-review-checklist`
  - `test-driven-development`
  - `verification-before-completion`

---

## 3. Rules Compliance Matrix (Rules 01 to 16, M1 Scope)

| Rule | Concrete Constraint for M1 (UT-06 Backend, DB & Merge) | Verification / Proof Method |
|---|---|---|
| `01-project-context` | Keep `recruitment` (`MOD-06`) bounded; preserve pinned versions (`Java 25`, `Spring Boot 4.2.0`, `Flyway 12.11.0`, `Postgres 18.6-alpine`); no new dependencies in `pom.xml`. | `backend/pom.xml` unchanged from `origin/develop`; build passes. |
| `02-git-and-delivery` | Git is strictly READ-ONLY (`git show` / `status` / `diff` only); never run `git commit`, `git push`, `git add`, `git reset`, `git checkout`, `git stash`. Leave uncommitted on `feature/UT-06-interview-schedule`. | `git branch --show-current` and `MERGE_HEAD` intact at completion. |
| `03-safety-and-secrets` | Write only inside `rikkei-jobs` M1-owned files; never open `.env` or `*.pem`; zero secrets/PII in code, logs, or docs; clean up OS temp LSP files. | Code audit + PII-free log assertions + `$env:TEMP` cleanup verified. |
| `04-honest-verification` | PASS only for commands actually run with exit code `0` and raw output; deterministic `java.time.Clock` for all time logic; zero `Thread.sleep` or `System.out.println`. | Raw outputs from SQLFluff, Spotless, SpotBugs, Maven test, and JDT.LS/SpringBoot.LS. |
| `05-backend-java` | Java 25 (`-Xlint:all -Werror -Xlint:-processing`), immutable `record` DTOs/events, no JPA entities in controllers, Spotless AOSP, SpotBugs `Max`/`Medium` `0` warnings. | `mvnw spotless:check clean test-compile spotbugs:check test` exit `0`. |
| `06-database-flyway` | `V65__interview_slots_and_schedules.sql` (26th prod, odd, DDL-only) + `V66__dev_interview_schedules_seed.sql` (48th dev, even, DML-only; 0 inserts into `applications`/`interview_rounds`). | SQLFluff `0` errors; `InterviewScheduleMigrationIntegrationTest` + 15 updated migration/governance tests PASS. |
| `07-security-rbac` | Register 5 UT-06 endpoints in `RoutePolicyRegistry` (`GET /api/v1/companies/me/interviews` before `/{id}`), `@PreAuthorize`, `OwnershipGuard` `404` on IDOR, `403` `MUST_CHANGE_PASSWORD`. | `RbacEndpointPolicyCoverageIntegrationTest` + `RbacPermissionMatrixIntegrationTest` + `InterviewScheduleIntegrationTest` PASS. |
| `08-frontend-engineering` | Out of M1 ownership (`frontend/**` untouched by M1). | `git status` confirms M1 touched no `frontend/**` files. |
| `09-frontend-design-bar` | Email listener mirrors `OfferNotificationListener` hex tokens, HTML-escapes all user text (`HtmlUtils.htmlEscape`), zero emoji. | `InterviewNotificationListener` unit/integration assertions PASS. |
| `10-testing-strategy` | Unit + Testcontainers integration tests covering Meet mock call, `.ics` both attendees & CWE-93 escaping, 24h/1h once-only reminders (`Clock`), reschedule email, concurrency race `409`, 15 migration/governance tests + `InterviewScheduleMigrationIntegrationTest` + `OpenApiCoverageIntegrationTest` (`109`/`126`). | `mvnw test` 100% PASS. |
| `11-docs-and-bilingual` | `docs/ut06/PHASE0_ACK.md` clean (no secrets/passwords/emojis); code/comments in English; M1 report in Vietnamese. | Content audit of `PHASE0_ACK.md` and report. |
| `12-ci-and-quality-gates` | Do not modify quality gates or run `scripts/run-ci-in-docker.*`. | Gate files untouched. |
| `13-backend-data-access-performance` | `@SequenceGenerator(allocationSize=1)` + `@Version` on `InterviewSlot` & `InterviewSchedule`; zero `@Repository` on Spring Data interfaces; `createMeetRoom` & mail outside `@Transactional` (`Propagation.NOT_SUPPORTED`); `InterviewScheduleTxService` + `InterviewReminderTxService` (`REQUIRES_NEW`); AB-BA lock order (`Application -> InterviewRound -> InterviewSlot`); batch `O(1)` hydration. | `InterviewScheduleServiceTest`, `InterviewScheduleIntegrationTest`, SpotBugs PASS. |
| `14-backend-module-boundaries` | Zero cross-module FKs in `V65`; zero cross-module imports (`JobVerificationClient` & `IdentityPublicService` only); intra-module JPQL queries; async `InterviewConfirmedNotificationEvent` & `InterviewRescheduledNotificationEvent` (`AFTER_COMMIT`). | `InterviewScheduleMigrationIntegrationTest` (`0` cross-module FKs) + compile check PASS. |
| `15-backend-observability-ops` | Parameterized SLF4J only; zero PII (candidate/interviewer email, name, URLs with tokens) in logs. | Code audit + test assertions. |
| `16-backend-integrations` | `ExternalApiClient.createMeetRoom` outside `@Transactional`; `InterviewNotificationListener` uses `@Async("notificationTaskExecutor")` + `@TransactionalEventListener(AFTER_COMMIT)` + `JavaMailSender`; OpenAPI `@Tag`/`@Operation`/`@ApiResponses` on all 5 endpoints; `additional-spring-configuration-metadata.json` for `app.recruitment.interview-reminder-*`. | `OpenApiCoverageIntegrationTest` (`109` paths / `126` ops) + `YamlConfigurationMetadataTest` (`10`) + SpringBoot.LS `0` warnings. |

---

## 4. Applicable Skills (M1)

| # | Skill | Why It Applies | Concrete Constraint | Proof Method |
|---|---|---|---|---|
| 1 | `using-rikkei-skills` | Bootstrap & rule precedence | Rules 01-16 supersede skills; append `Re-read:` before each change group. | `PHASE0_ACK.md` Re-read log. |
| 2 | `flyway-migration-authoring` | Authoring `V65` and `V66` | Odd prod DDL `V65`, even dev DML `V66`, `TIMESTAMPTZ`, intra-module FKs only, partial unique indexes, `setval`, SQLFluff clean. | SQLFluff + `InterviewScheduleMigrationIntegrationTest`. |
| 3 | `backend-module-feature` | Models, repos, DTOs, services, scheduler, listener, controller | Immutable Java `record`s, `@Valid`, `@Positive`, `@SequenceGenerator(allocationSize=1)`, `@Version`, zero `@Repository`, injected `Clock`. | `mvnw spotless:check clean test-compile spotbugs:check test`. |
| 4 | `backend-module-boundaries` | Cross-module lookups & events | Consume `JobVerificationClient` & `IdentityPublicService`; intra-module JPQL; publish `AFTER_COMMIT` events. | Compile & `InterviewScheduleMigrationIntegrationTest`. |
| 5 | `backend-persistence-performance` | Concurrency, N+1, locking, Rule 13 §5 | `pickSlot` `NOT_SUPPORTED` calling Meet outside TX, AB-BA lock order, `REQUIRES_NEW` reminder claim, `pg_try_advisory_lock`, `O(1)` batching. | Concurrency & batch tests in `InterviewScheduleIntegrationTest`. |
| 6 | `spring-security-rbac-endpoint` | Securing 5 UT-06 endpoints | `RoutePolicyRegistry` ordering, `@PreAuthorize`, `OwnershipGuard` `404` IDOR, `403 MUST_CHANGE_PASSWORD`. | `RbacEndpointPolicyCoverageIntegrationTest` + `InterviewScheduleIntegrationTest`. |
| 7 | `api-contract-and-errors` | OpenAPI & `ErrorResponse` | `ErrorResponse(code, message)` on `400`/`401`/`403`/`404`/`409`/`503`; `@Tag`/`@Operation`/`@ApiResponse`; `109`/`126` OpenAPI counts. | `OpenApiCoverageIntegrationTest`. |
| 8 | `external-system-integration-and-mock` | Meet room creation via `ExternalApiClient` | Route `POST /meet/rooms` through `ExternalApiClient.createMeetRoom`, handle `503 EXTERNAL_UNAVAILABLE` cleanly outside TX. | `InterviewScheduleServiceTest` + `InterviewScheduleIntegrationTest`. |
| 9 | `security-review-checklist` | CWE-93 ICS injection & HTML XSS | Strip `\r\n\t`, control chars, `:`, `;`, `"` from `CN`/`MAILTO`; RFC 5545 text escaping; `HtmlUtils.htmlEscape`; zero PII in logs. | `IcsCalendarBuilder` & listener unit/integration tests. |
| 10 | `test-driven-development` | Tests for new & repaired flows | Deterministic `Clock`, Testcontainers Postgres 18.6, no `Thread.sleep`. | `mvnw test` 100% PASS. |
| 11 | `verification-before-completion` | Final M1 quality verification | Raw evidence for SQLFluff, Spotless, SpotBugs, Maven test, and real JDT.LS/SpringBoot.LS diagnostics. | Included in M1 handoff report. |

---

## 5. Mandatory R1 Working Method (Verbatim)

"Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

---

## 6. Re-Read Log

Re-read: 05-backend-java, 06-database-flyway, 13-backend-data-access-performance, 14-backend-module-boundaries, flyway-migration-authoring, backend-module-boundaries, before Change Group 1 (Flyway V65/V66 migrations, metadata, and 15+1 migration integration tests)
Re-read: 05-backend-java, 07-security-rbac, 13-backend-data-access-performance, 14-backend-module-boundaries, 15-backend-observability-ops, 16-backend-integrations, backend-module-feature, backend-module-boundaries, backend-persistence-performance, spring-security-rbac-endpoint, api-contract-and-errors, external-system-integration-and-mock, security-review-checklist, before Change Group 2 (Resolve remaining 4 UU backend production files and implement/repair UT-06 recruitment/** models, repos, DTOs, mappers, events/listeners, ICS builder, services, scheduler, and controller)
Re-read: 05-backend-java, 07-security-rbac, 10-testing-strategy, 13-backend-data-access-performance, 15-backend-observability-ops, 16-backend-integrations, test-driven-development, verification-before-completion, before Change Group 3 (Update RecruitmentProcessServiceTest, OpenApiCoverageIntegrationTest, RbacPermissionMatrixIntegrationTest, and rewrite InterviewScheduleServiceTest and InterviewScheduleIntegrationTest, then run SQLFluff, Spotless, SpotBugs, Maven tests, and real JDT.LS/SpringBoot.LS verification)
Re-read: 01-project-context, 02-git-and-delivery, 03-safety-and-secrets, 04-honest-verification, 05-backend-java, 06-database-flyway, 10-testing-strategy, 11-docs-and-bilingual, 12-ci-and-quality-gates, using-rikkei-skills, docs-bilingual-update, verification-before-completion, handoff-to-team-lead, before Change Group M3-Docs (author docs/ut06/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md, update docs/01-architecture-overview.md, docs/conventions.md, docs/nt02/permission-matrix.md, docs/erd/README.md, agent-config/rules/{05-backend-java,06-database-flyway,10-testing-strategy}.md + sync mirrors via sync-agent-config.mjs, update cspell.json if needed, and run sync/validate/gate-sync/version-drift/markdownlint/cspell/git-diff-check)
Re-read: 04-honest-verification, 10-testing-strategy, 11-docs-and-bilingual, 12-ci-and-quality-gates, using-rikkei-skills, docs-bilingual-update, verification-before-completion, before Change Group M3-Docs-E2ESync (update agent-config/rules/10-testing-strategy.md + mirrors to 42 suites / 430 cases / 3793 assertions including e2e/tier1-features/test_interview_schedule.test.mjs, update M3-E2E PASS status in docs/ut06/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md while keeping Final Gate 1/2 and Host /browser PENDING, and re-run sync/validate/gate-sync/markdownlint/cspell)
Re-read: 04-honest-verification, 10-testing-strategy, 11-docs-and-bilingual, 12-ci-and-quality-gates, using-rikkei-skills, docs-bilingual-update, verification-before-completion, before Change Group M3-Docs-FESync (update FE baseline 1021 -> 1023 across 83 files and Entry JS 90,561 B in agent-config/rules/10-testing-strategy.md + mirrors and docs/ut06/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md while keeping Final Gate 1/2 and Host /browser PENDING, then re-run sync-agent-config, validate-agent-config, markdownlint-cli2, cspell)
Re-read: 01-project-context, 02-git-and-delivery, 03-safety-and-secrets, 04-honest-verification, 08-frontend-engineering, 09-frontend-design-bar, 10-testing-strategy, 11-docs-and-bilingual, 12-ci-and-quality-gates, using-rikkei-skills, docs-bilingual-update, verification-before-completion, handoff-to-team-lead, before Change Group M3-Docs-BrowserPass (author docs/ut06/BROWSER_OBSERVATIONS.md, update docs/ut06/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md removing all PENDING markers with Final Gate 1, Final Gate 2 Reviewer+Challenger 0 defects, and Host /browser 3 batches f4bc25c1/e28f153b/e1113e92 PASS evidence, and re-run all static doc/config linters)
