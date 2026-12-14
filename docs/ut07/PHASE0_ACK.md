# UT-07 (T02364F) — Phase 0 Acknowledgment

## 1. Starting Git State and Immutable Migration Checksums

### 1.1 Starting Git State (`D:\GitHub\Rikkei\rikkei-jobs`)

- `git branch --show-current`: `feature/UT-07-offer-onboarding`
- `HEAD`: `38167dd8ab262eb31347c72d67f4be69f972773b`
- `MERGE_HEAD`: `6874c881d9fac8cf0befa7c651942ff3ed5fd9ee` (`origin/develop`, uncommitted merge in progress)
- Remaining `UU` conflicts in `backend/**`: `6` files (`RoutePolicyRegistry.java`, `recruitment/package-info.java`, `ApplicationProcessDetailResponse.java`, `ApplicationRepository.java`, `RecruitmentProcessServiceImpl.java`, `ProfileSeparationIntegrationTest.java`)
- Superseded prototype `UT-02` backend files from `38167dd` already removed from disk (`V15`, `V17`, `V18`, `JobRecruitmentInfoDto`, `JobRecruitmentQueryService`, `RecruitmentPageResponse`, `ApplicationStatusTransitionMatrix`, `ApplicationStatusTransitionMatrixTest`, `OfferEligibilityEvaluator`, `RecruitmentMailService`, `RecruitmentMapper`)
- `RikkeiJobsApplication.java`: matches `origin/develop` (`0` diff)

### 1.2 Immutable Baseline Migrations

All `44` pre-existing Flyway migrations (`24` production in `backend/src/main/resources/db/migration/` through `V61`, `20` dev seeds in `backend/src/main/resources/db/migration-dev/` through `V62`) remain strictly unmodified. New UT-07 migrations are strictly `V63__offers_and_employment_records.sql` (prod, odd) and `V64__dev_offers_and_employment_seed.sql` (dev, even).

---

## 2. Files Read Before Any Edit

- Entrypoints: `CLAUDE.md`
- Base prompt & specs: `D:\GitHub\Rikkei\.agents\PROMPT_BASE_RULES_EN.txt`, `UT-07_T02364F.md`, `SPEC.md`
- All 16 rules in `.claude/rules/`: `01-project-context.md` through `16-backend-integrations.md`
- Applicable backend & verification skills in `.claude/skills/<skill-name>/SKILL.md`:
  - `using-rikkei-skills`
  - `backend-module-feature`
  - `backend-module-boundaries`
  - `backend-persistence-performance`
  - `flyway-migration-authoring`
  - `spring-security-rbac-endpoint`
  - `api-contract-and-errors`
  - `verification-before-completion`

---

## 3. Rules Compliance Matrix (Rules 01 to 16, M1 Scope)

| Rule | Concrete Constraint for M1 (UT-07 Backend, DB & Merge) | Verification / Proof Method |
|---|---|---|
| `01-project-context` | Keep `recruitment` (`MOD-06`) bounded; preserve pinned versions (`Java 25`, `Spring Boot 4.2.0`, `Flyway 12.11.0`, `Postgres 18.6-alpine`); no new dependencies in `pom.xml`. | `git diff origin/develop -- backend/pom.xml` empty; build passes. |
| `02-git-and-delivery` | Git is strictly READ-ONLY (`git show` / `status` / `diff` only); never run `git commit`, `git push`, `git add`, `git reset`, `git checkout`, `git stash`. Leave uncommitted on `feature/UT-07-offer-onboarding`. | `git branch --show-current` and `MERGE_HEAD` intact at completion. |
| `03-safety-and-secrets` | Write only inside `rikkei-jobs` M1-owned files; never open `.env` or `*.pem`; zero secrets/PII in code, logs, or docs; clean up OS temp LSP files. | Code audit + PII-free log assertions + `$env:TEMP` cleanup verified. |
| `04-honest-verification` | PASS only for commands actually run with exit code `0` and raw output; deterministic `java.time.Clock` for all time logic; zero `Thread.sleep` or `System.out.println`. | Raw outputs from SQLFluff, Spotless, SpotBugs, Maven test, and JDT.LS/SpringBoot.LS. |
| `05-backend-java` | Java 25 (`-Xlint:all -Werror -Xlint:-processing`), immutable `record` DTOs/events, no JPA entities in controllers, Spotless AOSP, SpotBugs `Max`/`Medium` `0` warnings. | `mvnw spotless:check spotbugs:check clean test` exit `0`. |
| `06-database-flyway` | `V63__offers_and_employment_records.sql` (25th prod, odd, DDL-only) + `V64__dev_offers_and_employment_seed.sql` (46th dev, even, DML-only; 0 inserts into `applications`/`interview_rounds`). | SQLFluff `0` errors; `OfferMigrationIntegrationTest` + 14 updated migration tests PASS. |
| `07-security-rbac` | Register 7 endpoints in `RoutePolicyRegistry` (`/api/v1/me/*` literals before `/{id}`), `@PreAuthorize`, `OwnershipGuard` `404` on IDOR, `STAFF` `403` on mutations. | `RbacEndpointPolicyCoverageIntegrationTest` + `OfferFlowIntegrationTest` PASS. |
| `08-frontend-engineering` | Out of M1 ownership (`frontend/**` untouched by M1). | `git status` confirms M1 touched no `frontend/**` files. |
| `09-frontend-design-bar` | Email listener mirrors `HrNotificationListener` hex tokens, HTML-escapes all user text (`HtmlUtils.htmlEscape`), zero emoji. | `OfferNotificationListenerTest` XSS & token checks PASS. |
| `10-testing-strategy` | Unit + Testcontainers integration tests covering eligibility, AB-BA deadlock lock order, expiry (`Clock`), IDOR `404`, `14` migration tests + `OfferMigrationIntegrationTest` + `OpenApiCoverageIntegrationTest` (`104`/`121`). | `mvnw clean test` 100% PASS. |
| `11-docs-and-bilingual` | `docs/ut07/PHASE0_ACK.md` clean (no secrets/passwords/emojis); code/comments in English; M1 report in Vietnamese. | Content audit of `PHASE0_ACK.md` and report. |
| `12-ci-and-quality-gates` | Do not modify quality gates or run `scripts/run-ci-in-docker.*`. | Gate files untouched. |
| `13-backend-data-access-performance` | `@SequenceGenerator(allocationSize=1)` + `@Version` on `Offer` & `EmploymentRecord`; zero `@Repository` on Spring Data interfaces; batch `JobVerificationClient.getJobSummaries`; no mail inside `@Transactional`; `OfferExpirationTxService` `REQUIRES_NEW`; explicit `app.setUpdatedAt(now)`. | `OfferServiceTest`, `OfferFlowIntegrationTest`, SpotBugs PASS. |
| `14-backend-module-boundaries` | Zero cross-module FKs in `V63`; zero cross-module imports (`JobVerificationClient` & `IdentityPublicService` only); async `OfferSentNotificationEvent` (`AFTER_COMMIT`); do not expose `employment_records` via `PublicProfileService`. | `OfferMigrationIntegrationTest` (`0` cross-module FKs) + compile check PASS. |
| `15-backend-observability-ops` | Parameterized SLF4J only; zero PII (candidate email/name/reason/note) in logs. | Log capture assertions in `OfferNotificationListenerTest` & `OfferFlowIntegrationTest`. |
| `16-backend-integrations` | `OfferNotificationListener` uses `@Async("notificationTaskExecutor")` + `@TransactionalEventListener(AFTER_COMMIT)` + `JavaMailSender` (CTA `/candidate/offers`); OpenAPI `@Tag`/`@Operation`/`@ApiResponses` on all 7 endpoints; `additional-spring-configuration-metadata.json` for `app.recruitment.offer-expiration-*`. | `OpenApiCoverageIntegrationTest` (`104` paths / `121` ops) + SpringBoot.LS `0` warnings. |

---

## 4. Applicable Skills (M1)

| # | Skill | Why It Applies | Concrete Constraint | Proof Method |
|---|---|---|---|---|
| 1 | `using-rikkei-skills` | Bootstrap & rule precedence | Rules 01-16 supersede skills; append `Re-read:` before each change group. | `PHASE0_ACK.md` Re-read log. |
| 2 | `flyway-migration-authoring` | Authoring `V63` and `V64` | Odd prod DDL `V63`, even dev DML `V64`, `TIMESTAMPTZ`, intra-module FKs only, `setval`, SQLFluff clean. | SQLFluff + `OfferMigrationIntegrationTest`. |
| 3 | `backend-module-feature` | Models, repos, DTOs, services, controllers, scheduler, listener | Immutable Java `record`s, `@Valid`, `@SequenceGenerator(allocationSize=1)`, `@Version`, zero `@Repository`, injected `Clock`. | `mvnw spotless:check spotbugs:check clean test`. |
| 4 | `backend-module-boundaries` | Replacing `JobRecruitmentQueryService` & `RecruitmentMailService` | Consume `JobVerificationClient` & `IdentityPublicService`; publish `OfferSentNotificationEvent` `AFTER_COMMIT`. | Compile & `OfferMigrationIntegrationTest`. |
| 5 | `backend-persistence-performance` | Concurrency, N+1, locking | AB-BA lock order (`Application` then `Offer`), `OfferExpirationTxService` (`REQUIRES_NEW`), `pg_try_advisory_lock`, O(1) batch hydration. | Concurrency & batch tests in `OfferFlowIntegrationTest`. |
| 6 | `spring-security-rbac-endpoint` | Securing 7 UT-07 endpoints | `RoutePolicyRegistry` ordering, `@PreAuthorize`, `OwnershipGuard` `404` IDOR, `STAFF` `403`. | `RbacEndpointPolicyCoverageIntegrationTest` + `OfferFlowIntegrationTest`. |
| 7 | `api-contract-and-errors` | OpenAPI & `ErrorResponse` | `ErrorResponse(code, message)` on `400`/`401`/`403`/`404`/`409`; `@Tag`/`@Operation`/`@ApiResponse`; `104`/`121` OpenAPI counts. | `OpenApiCoverageIntegrationTest`. |
| 8 | `verification-before-completion` | Final M1 quality verification | Raw evidence for SQLFluff, Spotless, SpotBugs, Maven test, and real JDT.LS/SpringBoot.LS diagnostics. | Included in M1 handoff report. |

---

## 5. Mandatory R1 Working Method (Verbatim)

"Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

---

## 6. Re-Read Log

Re-read: 05-backend-java, 06-database-flyway, 13-backend-data-access-performance, 14-backend-module-boundaries, flyway-migration-authoring, backend-module-boundaries, before Change Group 1 (Flyway V63/V64 migrations, metadata, and migration integration tests)
Re-read: 05-backend-java, 07-security-rbac, 13-backend-data-access-performance, 14-backend-module-boundaries, 15-backend-observability-ops, 16-backend-integrations, backend-module-feature, backend-module-boundaries, backend-persistence-performance, spring-security-rbac-endpoint, api-contract-and-errors, before Change Group 2 (Resolve remaining 5 UU backend files and implement UT-07 models, repos, mapper, event/listener, services, scheduler, and controllers)
Re-read: 05-backend-java, 07-security-rbac, 10-testing-strategy, 13-backend-data-access-performance, 15-backend-observability-ops, 16-backend-integrations, test-driven-development, verification-before-completion, before Change Group 3 (OfferServiceTest, OfferNotificationListenerTest, OfferFlowIntegrationTest, OpenApiCoverageIntegrationTest, Spotless/SpotBugs/Maven/LSP verification)
Re-read: 01-project-context, 02-git-and-delivery, 03-safety-and-secrets, 04-honest-verification, 05-backend-java, 06-database-flyway, 10-testing-strategy, 11-docs-and-bilingual, 12-ci-and-quality-gates, using-rikkei-skills, docs-bilingual-update, verification-before-completion, handoff-to-team-lead, before Change Group M3-Docs (author docs/ut07/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md, update docs/01-architecture-overview.md, docs/conventions.md, docs/nt02/permission-matrix.md, docs/erd/README.md, agent-config/rules/{05-backend-java,06-database-flyway,10-testing-strategy}.md + sync mirrors to .claude/.gemini, update cspell.json if needed, and run sync/validate/gate-sync/version-drift/markdownlint/cspell)
Re-read: 05-backend-java, 10-testing-strategy, 13-backend-data-access-performance, backend-persistence-performance, test-driven-development, verification-before-completion, before Change Group 4 (Fix JPA 1st-level cache stale Offer read before pessimistic lock in OfferServiceImpl acceptMyOffer/declineMyOffer using scalar findApplicationIdById projection + TDD concurrency regression tests)
Re-read: 04-honest-verification, 10-testing-strategy, 11-docs-and-bilingual, 12-ci-and-quality-gates, using-rikkei-skills, docs-bilingual-update, verification-before-completion, before Change Group M3-Docs-E2ESync (resolve Gate 2 Reviewer LOW #1 by updating agent-config/rules/10-testing-strategy.md + mirrors to 41 suites / 422 cases / 3617 assertions with `test_offer_onboarding.test.mjs`, update M3-E2E status in docs/ut07/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md while keeping Final Gate 1 & Host /browser PENDING, and re-run sync/validate/gate-sync/version-drift/markdownlint/cspell)
Re-read: 01-project-context, 02-git-and-delivery, 03-safety-and-secrets, 04-honest-verification, 05-backend-java, 10-testing-strategy, 11-docs-and-bilingual, 12-ci-and-quality-gates, using-rikkei-skills, docs-bilingual-update, verification-before-completion, handoff-to-team-lead, before Change Group M3-Docs-BrowserPass (author docs/ut07/BROWSER_OBSERVATIONS.md, update docs/ut07/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md removing all PENDING markers with Final Gate 1, Final Gate 2 Reviewer+Challenger, and Host /browser 3 batches 2c585fe9/bbd88847/c2f17580 PASS evidence, sync agent-config/rules/{05-backend-java,10-testing-strategy}.md to 1856/1012, and re-run all static doc/config linters)
