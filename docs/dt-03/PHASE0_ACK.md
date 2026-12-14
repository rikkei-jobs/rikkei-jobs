# Phase 0 Acknowledgment - DT-03 (T023D55) Milestone M1

## 1. Files Read Prior to Any Modification

- Base rules: `PROMPT_BASE_RULES_EN.txt` (R0-R3)
- Repository entrypoints: `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`
- Enterprise rules: `.claude/rules/01-project-context.md` through `.claude/rules/16-backend-integrations.md` (with deep focus on Rules `05`, `06`, `07`, `10`, `12`, `13`, `14`)
- Task specifications: `lms_specs/DT-03_T023D55.md` and orchestrator `SPEC.md`
- Applied skills:
  - `using-rikkei-skills`: Bootstrap, rule precedence over skills, progressive disclosure.
  - `backend-module-feature`: Layered Modular Monolith architecture, immutable Java Records for DTOs, entity isolation, `@Valid`, `GlobalExceptionHandler`.
  - `backend-module-boundaries`: Single-module table ownership, zero cross-module FKs or SQL joins, public service interfaces with immutable DTOs, domain events via `ApplicationEventPublisher` and `@EventListener`.
  - `backend-persistence-performance`: `open-in-view: false`, `@Transactional(readOnly = true)` / `@Transactional(rollbackFor = Exception.class)`, zero HTTP inside `@Transactional`, `@Version` optimistic locking with no-op guards, batch lookups to prevent N+1 queries.
  - `flyway-migration-authoring`: Production DDL in `db/migration/` (odd versions, `V59__learning_paths.sql`), dev seeds in `db/migration-dev/` (even versions, `V60__dev_learning_path_seed.sql`), `BIGSERIAL`, `TIMESTAMPTZ DEFAULT NOW()`, `ON CONFLICT DO NOTHING`, `setval(...)`, SQLFluff 4.5.0 compliance.
  - `spring-security-rbac-endpoint`: Deny-by-default `RoutePolicyRegistry`, `CANDIDATE` role scoping for `GET/POST /api/v1/me/learning-path`, `401`/`403` error contracts, OpenAPI parity.
  - `test-driven-development`: Strict RED -> GREEN -> REFACTOR discipline, hermetic Testcontainers `postgres:18.6-alpine`, zero `Thread.sleep()`, injectable `java.time.Clock`.

## 2. Rule and Skill Constraint Matrix & Verification Plan

| Rule / Skill | Concrete Binding Constraint | Verification Proof |
|---|---|---|
| R0 / Rule 02 | Git strictly read-only; leave all edits uncommitted; never run `scripts/run-ci-in-docker.*`. | `git status -s` shows uncommitted edits only within `backend/**` and `docs/dt-03/PHASE0_ACK.md`. |
| R1 / Rule 03 | Zero real secrets, zero emoji, zero machine-specific paths, zero temp leaks inside repo. | `check.ps1` leak scans (`Machine-Specific Paths`, `Secret Leak`) + `CONFLICT_MARKER_COUNT=0` + `git diff --check`. |
| Rule 04 | Honest verification: report only executed commands and raw outputs; injectable `java.time.Clock`. | Raw Maven, SQLFluff, drift check, and Language Server outputs in report. |
| Rule 05 | Java 25 LTS, `-Xlint:all -Werror`, Spotless AOSP, SpotBugs `Max`, immutable DTO records, no JPA entities in controllers. | `.\mvnw.cmd spotless:check spotbugs:check clean test`. |
| Rule 06 / `flyway-migration-authoring` | `V59__learning_paths.sql` (`23` prod, odd, zero cross-module FK, `version BIGINT NOT NULL DEFAULT 0`, partial unique index `1 ACTIVE per user`) and `V60__dev_learning_path_seed.sql` (`42` dev, even, conflict-free seeds for `candidate1`/`candidate2`, `setval`). | `LearningPathMigrationIntegrationTest` + all migration tests (`23/42`) + SQLFluff `4.5.0`. |
| Rule 07 / `spring-security-rbac-endpoint` | Register `GET` and `POST /api/v1/me/learning-path` for `CANDIDATE` in `RoutePolicyRegistry`; preserve deny-by-default. | `RoutePolicyRegistryTest`, `RbacPermissionMatrixIntegrationTest`, `OpenApiCoverageIntegrationTest` (`93` paths / `109` ops). |
| Rule 10 / `test-driven-development` | Write failing tests first (RED), implement minimal clean code (GREEN), run full Testcontainers & unit suites. | TDD RED -> GREEN evidence + `.\mvnw.cmd clean test` 100% pass. |
| Rule 12 | Keep `check-version-drift.mjs` (`34/34`), no `TODO`/`FIXME` in production source (`LearningPathStepStatus.PENDING`). | `node scripts/check-version-drift.mjs` + grep scan. |
| Rule 13 / `backend-persistence-performance` | Zero `@Transactional` on `LearningService`; HTTP `fetchLiveLmsCatalog()` outside TX; all DB ops and `getGapSnapshot` inside `acquireCandidateSkillLock` in `LearningPersistenceService`; `LearningPathStep.syncWithEnrollment` `@Version` no-op guard; no `@Repository` on JPA interfaces. | `LearningServiceTest#architectureBoundariesHold` + `LearningControllerIntegrationTest`. |
| Rule 14 / `backend-module-boundaries` | Zero cross-module FKs/JOINs; `CandidatePublicService.getTargetEvaluation` & `getTargetSummaries` avoid `getGapSnapshot` 404 in `GET`; `GapAnalysisService.chooseTarget` publishes `CandidateTargetChangedEvent` handled by `LearningTargetChangeListener`. | `LearningControllerIntegrationTest` + module boundary tests. |

## 3. Mandatory Working Method (Verbatim Note)

"Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

## 4. Change Group Re-Read Log

- Re-read: Rules 05, 06, 07, 10, 12, 13, 14 and skills using-rikkei-skills, backend-module-feature, backend-module-boundaries, backend-persistence-performance, flyway-migration-authoring, spring-security-rbac-endpoint, test-driven-development before Change Group M1 (Backend & Flyway V59/V60)
- Re-read: Rules 04, 08, 09, 10 and skills using-rikkei-skills, test-driven-development, frontend-feature-slice, frontend-visual-design, frontend-accessibility-audit, frontend-taste-anti-slop before Change Group M2 (Frontend Direction A LearningPathSection & CandidateLearningPage, delete learning.css, 31,737 B CSS gzip <= 31,744 B, 994 Vitest tests across 80 files)
- Re-read: Rules 01, 02, 03, 04, 10, 11, 12, 16 and skills using-rikkei-skills, docs-bilingual-update, verification-before-completion, handoff-to-team-lead before Change Group M3-Docs (delete 2 legacy dt-03 screenshots, clean PR_DESCRIPTION.md without emoji/secrets/legacy links, update docs/01-architecture-overview.md and agent-config/rules/10-testing-strategy.md + sync 175/175, create docs/dt-03/{README,VERIFICATION,ROUND_REPORT}.md, update cspell.json if needed, and verify sync/validate/gate-sync/version-drift/markdownlint/cspell/git diff --check)
- Re-read: Rules 04, 10, 11, 12 and skills using-rikkei-skills, docs-bilingual-update, verification-before-completion before Change Group M3-Docs-E2ESync (sync M3-E2E verified counts 39 suites / 406 test cases / 3331 assertions / 19882 lines and TC-T1-DT03-01..06 6 tests / 130 asserts into agent-config/rules/10-testing-strategy.md + mirrors and docs/dt-03/{PR_DESCRIPTION,README,VERIFICATION,ROUND_REPORT}.md while keeping `[PENDING HOST /browser]`)
- Re-read: Rules 05, 10, 13 and skills backend-persistence-performance, test-driven-development before Change Group M1-ChallengerFix (acquireCandidateSkillLock(userId) in LearningPersistenceService#saveNewEnrollment with InOrder verification in LearningServiceTest, remove Eclipse/JDT artifacts backend/.classpath, .project, .settings/)
- Re-read: Rules 04, 08, 09, 10 and skills frontend-visual-design, frontend-accessibility-audit, frontend-taste-anti-slop before Change Group M2-ChallengerFix (flex 1 1 16rem / 13rem against 320/375px badge squeeze/overlap, split selectedRadarSkillId / hoveredRadarSkillId / focusedRadarSkillId against onFocus + onClick conflict, update label to `Thiếu X điểm`)
- Re-read: Rules 04, 10, 11, 12 and skills using-rikkei-skills, docs-bilingual-update, verification-before-completion before Change Group M3-Docs-ChallengerSync (record Gate 2 Challenger fixes into docs/dt-03/{VERIFICATION,ROUND_REPORT}.md while keeping `[PENDING HOST /browser]`)
- Re-read: Rules 01, 02, 03, 04, 10, 11, 12 and skills using-rikkei-skills, docs-bilingual-update, verification-before-completion, handoff-to-team-lead before Change Group M3-Docs-BrowserPass (record `HOST-VERIFIED PASS (2 Batches: 29b928bf, d44ab485)` across docs/dt-03/{PR_DESCRIPTION,README,VERIFICATION,ROUND_REPORT}.md and run final doc/config gates)
