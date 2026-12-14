# DG-03 (T023BE4) Phase 0 Acknowledgement — Milestone M1 (Backend, Flyway V61/V62 & Backend Tests)

Task Prefix: `T023BE4:`
Round / Milestone: PR #33 (`DG-03` / `T023BE4`) — Milestone M1 (Backend, Flyway V61/V62 & Backend Tests)
Owned Scope: `backend/**` and initialization of `docs/dg-03/PHASE0_ACK.md`

## Mandatory Working Method (R1)

"Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

## Files Read Before Any Edits

- `PROMPT_BASE_RULES_EN.txt` (R0, R1, R2, R3)
- `CLAUDE.md`
- `.claude/rules/01-project-context.md`, `02-git-and-delivery.md`, `03-safety-and-secrets.md`, `04-honest-verification.md`, `05-backend-java.md`, `06-database-flyway.md`, `07-security-rbac.md`, `10-testing-strategy.md`, `12-ci-and-quality-gates.md`, `13-backend-data-access-performance.md`, `14-backend-module-boundaries.md`, `15-backend-observability-ops.md`
- `.claude/skills/using-rikkei-skills/SKILL.md`, `backend-module-feature/SKILL.md`, `backend-module-boundaries/SKILL.md`, `backend-persistence-performance/SKILL.md`, `flyway-migration-authoring/SKILL.md`, `spring-security-rbac-endpoint/SKILL.md`, `api-contract-and-errors/SKILL.md`, `test-driven-development/SKILL.md`
- Official LMS specification `DG-03_T023BE4.md` and orchestrator `SPEC.md`

## Concrete Constraints & Verification Plan per Rule and Skill

### Rules

- `R0/R1 & Rule 02 (Git & Delivery)`: Keep git strictly read-only (no `git add`, `git commit`, `git push`, `git reset`, `git stash`). Leave all edits uncommitted in `backend/**` and `docs/dg-03/PHASE0_ACK.md`. Proof: `git status` and `git diff --check`.
- `Rule 01 (Project Context)`: Follow 9-module Modular Monolith, 5 canonical RBAC roles, 20 standardized skill codes, and 4 proficiency bands (`0-39`, `40-69`, `70-84`, `85-100`). Proof: integration tests & code review.
- `Rule 03 (Safety & Secrets)`: Zero real secrets, zero personal machine paths in tracked files, zero `.env`/`*.pem` reads, zero `scripts/run-ci-in-docker.*` runs, clean `$env:TEMP` after JDT.LS/SpringBoot.LS runs. Proof: path/secret scans & `LEFTOVER_TEMP_COUNT=0`.
- `Rule 04 (Honest Verification)`: Only report PASS for commands actually executed with exit code 0 and raw terminal output; inject `java.time.Clock` for deterministic time logic. Proof: raw Maven/SQLFluff/LSP outputs.
- `Rule 05 (Backend Java)`: Target Java 25 LTS & Spring Boot 4.2.0; use immutable Java `record` DTOs, zero JPA entities in controllers, `-Xlint:all -Werror`, Spotless AOSP, SpotBugs clean, clean Maven build after deleting/renaming files. Proof: `mvnw spotless:check spotbugs:check clean test`.
- `Rule 06 (Database & Flyway)`: Replace conflicting `V31`/`V32` with `V61__create_composite_competency_and_badges.sql` (24 prod) and `V62__dev_composite_competency_seed.sql` (44 dev total), `TIMESTAMPTZ`, `BIGSERIAL`, `NUMERIC(5,2)`, zero cross-module FKs, SQLFluff 4.5.0 clean, update all 13 migration tests and add migration test for V61/V62. Proof: SQLFluff lint & Testcontainers migration tests.
- `Rule 07 (Security & RBAC)`: Enforce deny-by-default in `RoutePolicyRegistry` (literal `/me/competency` before `/{userId}/competency`, all 5 DG-03 routes), `@PreAuthorize` on controllers, `HS-05` Two-Key Door `existsByUserIdAndPublicProfileTrueAndVisibility(..., ProfileVisibility.PUBLIC)` in both `SkillProfileService` and `CandidateBadgeService`. Proof: `OpenApiCoverageIntegrationTest` (`97/114` + `4/4`) and `RbacPermissionMatrixIntegrationTest`.
- `Rule 10 (Testing Strategy)`: Follow TDD Red -> Green -> Refactor, update 6 HS-01 tests to DG-03 values (`80.33`, `84.07`, `83.67`, `11.67`, `-25.33`, `GapAnalysisIntegrationTest`), add comprehensive unit & Testcontainers integration tests for DG-03. Proof: Maven test suite 100% PASS.
- `Rule 12 (CI & Quality Gates)`: Do not modify `check.sh`, `check.ps1`, `.github/workflows/ci.yml`, or `pom.xml` dependencies; ensure `check-version-drift.mjs`, `CONFLICT_MARKER_COUNT=0`, `TODO_FIXME_COUNT=0`, `BACKEND_JUNK_COUNT=0`. Proof: CLI gate commands.
- `Rule 13 (Data Access Performance)`: Eliminate N+1 queries (batch load before loops in `BadgeEvaluationService` and `CompositeCompetencyService`, `saveAll`/`deleteAll`), `CandidateSkillLockService.acquireUserLock(userId)` + `saveAndFlush` before re-inserting active adjustment, remove `@Repository` from `candidate/repository/` interfaces (`0/22`), keep `open-in-view: false`. Proof: `CompositeCompetencyIntegrationTest` & SpringBoot.LS `0` diagnostics.
- `Rule 14 (Module Boundaries)`: Remove direct cross-module Entity/Repository imports (`Skill`, `SkillRepository`, `JobSkill`, `JobSkillRepository`), use `SkillCatalogService`, `JobQueryService`, `IdentityPublicService#existsById`, and extend `CandidateInternshipProvider` / `CandidateInternshipView` (+ `BigDecimal finalScore` with delegating 6-arg constructor) + `CandidateInternshipProviderImpl`. Proof: clean compilation & unit/integration tests.
- `Rule 15 (Observability & Ops)`: Use SLF4J parameterized logging without PII or secrets. Proof: code inspection.

### Applicable Skills

- `using-rikkei-skills`: Applied at task start to discover and sequence backend/Flyway/security/TDD skills under Rule precedence.
- `flyway-migration-authoring`: Governs `V61` (prod DDL + reference catalog/weights/badges) and `V62` (dev seed preserving HS-01/DT-01/DT-02/DT-03 baseline), PostgreSQL 18.6 types, indexes, and SQLFluff compliance.
- `backend-module-feature`: Governs `candidate` DTO records, `UserBadge` PK (`BIGSERIAL`), `ScoreAdjustment` (`BigDecimal`, `Integer skillId`), `Badge` JSONB `String` + `ObjectMapper`, services, and controllers.
- `backend-module-boundaries`: Governs Rule 14 seams (`CandidateInternshipProvider`, `SkillCatalogService`, `JobQueryService`, `IdentityPublicService`) with immutable DTO records and zero cross-module FKs/entities.
- `backend-persistence-performance`: Governs batch loading, eliminating N+1 queries, advisory lock + `saveAndFlush` for partial unique index `uq_score_adjustments_active`, and orphan `skill_scores` cleanup on `DELETE`.
- `spring-security-rbac-endpoint`: Governs `RoutePolicyRegistry`, `@PreAuthorize`, `HS-05` Two-Key Door privacy (`404` for HR on non-PUBLIC profiles), and `400`/`401`/`403`/`404` status semantics.
- `api-contract-and-errors`: Governs OpenAPI `@Operation`/`@ApiResponse` (with role names and `MUST_CHANGE_PASSWORD`), `ValidationException` (`400`) & `ResourceNotFoundException` (`404`), and `DELETE .../score` (`204`).
- `test-driven-development`: Governs Red -> Green -> Refactor for `V61`/`V62` migration tests, unit tests, and Testcontainers integration tests.

Re-read: Rules 05, 06, 07, 10, 12, 13, 14, 15 and skills using-rikkei-skills, backend-module-feature, backend-module-boundaries, backend-persistence-performance, flyway-migration-authoring, spring-security-rbac-endpoint, api-contract-and-errors, test-driven-development before Change Group M1 (Backend, V61/V62, and Tests)
Re-read: Rules 04, 08, 09, 10 and skills using-rikkei-skills, test-driven-development, frontend-feature-slice, frontend-visual-design, frontend-accessibility-audit, frontend-taste-anti-slop before Change Group M2 (Frontend Direction A BadgeStrip, SkillItem, SkillProfilePage, restore skillProfile.css 471 lines, CSS gzip 31,737 B <= 31,744 B, 1001 Vitest tests across 81 files)
Re-read: Rules 01, 02, 03, 04, 10, 11, 12 and skills using-rikkei-skills, docs-bilingual-update, verification-before-completion, handoff-to-team-lead before Change Group M3-Docs (update PHASE0_ACK.md, docs/01-architecture-overview.md V61 + 4.12 EN/VI, agent-config/rules/10-testing-strategy.md + sync 175/175, author docs/dg-03/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md with 3-source JAVA=80.33 example & `[PENDING M3-E2E]`/`[PENDING HOST /browser]`, update cspell.json if needed, and run sync/validate/gate-sync/version-drift/markdownlint/cspell/git diff --check)
Re-read: Rules 05, 07, 10, 13, 14 and skills backend-module-feature, test-driven-development before Change Group M1-Hs06ParityFix (`StaffProfileReviewService` `TC-T1-HS06-02` parity verification/fix during M3-E2E run)
Re-read: Rules 04, 10, 11, 12 and skills using-rikkei-skills, docs-bilingual-update, verification-before-completion before Change Group M3-Docs-E2ESync (sync M3-E2E verified counts 40 suites / 413 test cases / 3460 assertions / 20677 lines, `test_composite_competency_badges.test.mjs` 6 tests / 114 asserts `TC-T1-DG03-01..06`, `TC-T1-DOCS-01..06`, `TC-T2-RBAC-17` into `agent-config/rules/10-testing-strategy.md` + mirrors and `docs/dg-03/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md` while keeping `[PENDING FINAL GATE & HOST /browser]`)
Re-read: Rules 05, 10, 13 and skills backend-module-feature, test-driven-development before Change Group M1-ReviewerPolish (add `StaffProfileReviewIntegrationTest#previewSkillsMatchHrSkillsIncludingSourceContributionsAndManuallyAdjusted` bringing backend total to `1,833` tests across `148` classes, and align 2 `LOW` test comment notes)
Re-read: Rules 04, 08, 09, 10 and skills frontend-feature-slice, frontend-accessibility-audit, test-driven-development before Change Group M2-ChallengerFix (`SkillProfilePage` calls `fetchUserSkills` and hides recompute button when `userId` prop targets another user, verified in `SkillProfilePage.test.tsx`)
Re-read: Rules 01, 02, 03, 04, 10, 11, 12 and skills using-rikkei-skills, docs-bilingual-update, verification-before-completion, handoff-to-team-lead before Change Group M3-Docs-FinalSync (sync `1,833` backend tests across `148` classes, `M1-ReviewerPolish`, and `M2-ChallengerFix` into `agent-config/rules/10-testing-strategy.md` + mirrors and `docs/dg-03/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md` while keeping `[PENDING HOST /browser]`, and re-run all doc/config gates)
Re-read: Rules 01, 02, 03, 04, 10, 11, 12 and skills using-rikkei-skills, docs-bilingual-update, verification-before-completion, handoff-to-team-lead before Change Group M3-Docs-BrowserPass (record `HOST-VERIFIED PASS (2 Batches: 5ff07e97, fc657dcc)` across `docs/dg-03/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md` and run final doc/config gates)
