# Phase 0 Acknowledgement — UT-04 M1 (Backend, DB & Merge Resolution)

## Mandatory Working Method

"Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

## Files Read

- `D:\GitHub\Rikkei\.agents\PROMPT_BASE_RULES_EN.txt`
- `D:\GitHub\Rikkei\rikkei-jobs\CLAUDE.md`, `AGENTS.md`, `GEMINI.md`
- `D:\GitHub\Rikkei\rikkei-jobs\.claude\rules\01-project-context.md` through `16-backend-integrations.md`
- `D:\GitHub\Rikkei\rikkei-jobs\.claude\skills\using-rikkei-skills\SKILL.md`
- `D:\GitHub\Rikkei\rikkei-jobs\.claude\skills\backend-module-feature\SKILL.md`
- `D:\GitHub\Rikkei\rikkei-jobs\.claude\skills\backend-module-boundaries\SKILL.md`
- `D:\GitHub\Rikkei\rikkei-jobs\.claude\skills\backend-persistence-performance\SKILL.md`
- `D:\GitHub\Rikkei\rikkei-jobs\.claude\skills\flyway-migration-authoring\SKILL.md`
- `D:\GitHub\Rikkei\rikkei-jobs\.claude\skills\spring-security-rbac-endpoint\SKILL.md`
- `D:\GitHub\Rikkei\rikkei-jobs\.claude\skills\api-contract-and-errors\SKILL.md`
- `D:\GitHub\Rikkei\rikkei-jobs\.claude\skills\test-driven-development\SKILL.md`
- `D:\GitHub\Rikkei\rikkei-jobs\.claude\skills\verification-before-completion\SKILL.md`
- `<appDataDir>/brain/78f066ff-a6a7-442b-bf5b-339bf74900c5/scratch/lms_specs/UT-04_T023784.md`
- `<appDataDir>/brain/843b7da9-f9de-4dba-b1c2-033627add7f6/scratch/.agents/teamwork/orchestrator/SPEC.md`

## Concrete Constraints & Verification Plan

### Rules (01..16)

- Rule 01 (`01-project-context`): Keep Modular Monolith package isolation (`recruitment`, `company`, `identity`, `common`), Java 25, Spring Boot 4.2.0, PostgreSQL 18.6. Proved via `mvnw clean test-compile test`.
- Rule 02 (`02-git-and-delivery`): Git strictly READ-ONLY (no commit/push/add/reset/checkout/stash). Leave changes uncommitted. Proved via command history and `git status`.
- Rule 03 (`03-safety-and-secrets`): Zero secrets/passwords/tokens in code, tests, migrations, or docs; write only inside assigned `backend/**` and `docs/ut04/PHASE0_ACK.md`. Proved via `git status` and content review.
- Rule 04 (`04-honest-verification`): Report only raw verified command results (`PASS` only on exit code 0). Proved via raw Maven, SQLFluff, and LSP output.
- Rule 05 (`05-backend-java`): Use Java 25 `record` DTOs, zero-warning `-Xlint:all -Werror`, Spotless AOSP formatting, SpotBugs (`effort=Max`, `failOnError=true`), `open-in-view: false`, no `@Repository` on Spring Data interfaces. Proved via `spotless:check clean test-compile spotbugs:check test` and JDT.LS/SpringBoot.LS.
- Rule 06 (`06-database-flyway`): Odd prod `V67` (`db/migration/`) and even dev `V68` (`db/migration-dev/`), idempotent DDL (`CREATE INDEX IF NOT EXISTS`), `V68` preserves `7` applications and `candidate2 = 0`, SQLFluff clean. Proved via SQLFluff lint and Flyway/migration Testcontainers tests.
- Rule 07 (`07-security-rbac`): Declarative `RoutePolicyRegistry` (literal `GET /api/v1/staff/companies` before parameterized `/hr-accounts` and `/jobs`), `@PreAuthorize`, `OwnershipGuard` (`404` on cross-company HR IDOR), `MUST_CHANGE_PASSWORD` documented in `@ApiResponse(403)`. Proved via `RoutePolicyRegistryTest`, `RbacPermissionMatrixIntegrationTest`, `RecruitmentBoardIntegrationTest`.
- Rule 08/09/11: Not touching frontend code; `PHASE0_ACK.md` has zero emojis and follows Markdownlint/CSpell hygiene.
- Rule 10 (`10-testing-strategy`): Update all migration counts (`26 -> 27` prod, `48 -> 50` dev), OpenAPI counts (`109 -> 112` paths, `126 -> 129` ops), add `RecruitmentBoardServiceTest` and `RecruitmentBoardIntegrationTest` using Testcontainers + `Clock`. Proved via full `mvnw test`.
- Rule 12 (`12-ci-and-quality-gates`): Do not modify `check.sh`, `check.ps1`, or CI gate counts.
- Rule 13 (`13-backend-data-access-performance`): No unpaginated `findAll()` (`listCompaniesForStaff` validates `page >= 1, 1 <= size <= 100` with `PageRequest`), `@Transactional(readOnly = true)` on read services, DTO/interface projections, `O(1)` board query count (`queryCount(N=1) == queryCount(N=5)`), index `idx_applications_job_status`. Proved via Hibernate Statistics assertions in `RecruitmentBoardIntegrationTest`.
- Rule 14 (`14-backend-module-boundaries`): Zero cross-module SQL joins or cross-module repository injections (`recruitment` joins only `applications`, `interview_rounds`, `interview_schedules`, `interview_slots`; cross-module enrichment via `JobVerificationClient`, `IdentityPublicService`, `CandidatePublicService`). Proved via code inspection and integration tests.
- Rule 15 (`15-backend-observability-ops`): Parameterized SLF4J logging without PII or secrets. Proved via code inspection.
- Rule 16 (`16-backend-integrations`): Complete SpringDoc `@Tag`, `@Operation`, `@ApiResponse` annotations including `403` with roles and `MUST_CHANGE_PASSWORD`. Proved via `OpenApiCoverageIntegrationTest`.

### Applicable Skills

- `using-rikkei-skills`: Discovered and loaded applicable backend, security, migration, API, TDD, and verification skills before editing.
- `flyway-migration-authoring`: Applies to deleting invalid `V21`/`V22` and authoring `V67` (DDL index) and `V68` (safe `ANALYZE` + `setval` only).
- `backend-module-feature`: Applies to `RecruitmentBoardController`, `RecruitmentBoardServiceImpl`, `StaffCompanyController`, `CompanyServiceImpl`, and DTO records.
- `backend-module-boundaries`: Applies to eliminating `RecruitmentMapper` / `JobRecruitmentQueryService` and keeping cross-module enrichment through public module services.
- `backend-persistence-performance`: Applies to `findBoardRowsByJobId` single intra-module SQL query, skipping `getVerifiedSkillScoresByUserIds` when `jobSkills` is empty, and 1-based pagination in `listCompaniesForStaff`.
- `spring-security-rbac-endpoint`: Applies to `RoutePolicyRegistry` route ordering, `@PreAuthorize`, and `OwnershipGuard` IDOR `404` checks.
- `api-contract-and-errors`: Applies to 1-based `PageResponse`, `ErrorResponse`, `@Validated`, and `@ApiResponse(403)` OpenAPI specs.
- `test-driven-development`: Applies to updating contract/migration tests and writing deterministic `RecruitmentBoardServiceTest` and `RecruitmentBoardIntegrationTest` with injected `Clock`.
- `verification-before-completion`: Applies to running SQLFluff, Spotless, SpotBugs, full Maven Testcontainers suite, and real JDT.LS / SpringBoot.LS checks before reporting.

Re-read: Rules 02, 03, 05, 06, 07, 13, 14, 16 and skills flyway-migration-authoring, backend-module-boundaries, backend-persistence-performance, backend-module-feature, spring-security-rbac-endpoint, api-contract-and-errors, before Group 1 (conflict inspection, merge resolution, and Flyway V67/V68).
Re-read: Rules 05, 07, 13, 14, 15, 16 and skills backend-module-feature, backend-module-boundaries, backend-persistence-performance, spring-security-rbac-endpoint, api-contract-and-errors, before Group 2 (Company alignment, RoutePolicyRegistry, ApplicationRepository, RecruitmentBoardService, RecruitmentBoardController).
Re-read: Rules 04, 05, 06, 07, 10, 13, 14, 16 and skills test-driven-development, backend-persistence-performance, verification-before-completion, before Group 3 (unit tests, integration tests, and migration/OpenAPI/RBAC count updates).
Re-read: Rules 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 16 and skills using-rikkei-skills, docs-bilingual-update, verification-before-completion, before Change Group M3-Docs (update docs/03-version-table.md and scripts/check-version-drift.mjs for @dnd-kit/core 6.3.1, author docs/ut04/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md, update docs/01-architecture-overview.md, docs/conventions.md, docs/nt02/permission-matrix.md, docs/erd/README.md, agent-config/rules/{05-backend-java,06-database-flyway,10-testing-strategy}.md + sync mirrors via sync-agent-config.mjs, update cspell.json if needed, and run check-version-drift, check-gate-sync, sync-agent-config --check, validate-agent-config, markdownlint-cli2, cspell, and git diff --check).
Re-read: Rules 02, 03, 04, 05, 07, 10 and skills test-driven-development, spring-security-rbac-endpoint, verification-before-completion, before Group 4 (IDOR 404 anti-oracle fix on RecruitmentBoardServiceImpl + TDD RED/GREEN test in RecruitmentBoardIntegrationTest).
Re-read: Rules 01, 02, 03, 04, 10, 11, 12 and skills docs-bilingual-update, verification-before-completion, before Change Group M3-Docs-FESync (sync M2 Gate 2 regression update 84 files / 1,030 tests PASS, CSS 31,738 B Node / 31,601 B GNU, Entry JS 90,722 B Node / 90,571 B GNU into agent-config/rules/10-testing-strategy.md + mirrors, docs/01-architecture-overview.md, and docs/ut04/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md while keeping M3-E2E, Final Gate 1/2, Host /browser PENDING).
Re-read: Rules 01, 02, 03, 04, 08, 09, 10, 11, 12 and skills using-rikkei-skills, docs-bilingual-update, verification-before-completion, handoff-to-team-lead, before Change Group M3-Docs-BrowserPass (update agent-config/rules/10-testing-strategy.md + mirrors to 43 E2E suites / 436 cases / 3901 assertions including e2e/tier1-features/test_recruitment_board.test.mjs, replace all PENDING markers in docs/ut04/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md with Final Gate 1, Final Gate 2, M3-E2E, and Host /browser 3-batch eb3be882/b28de390/e6181fa2 PASS evidence, and run sync-agent-config, validate-agent-config, check-version-drift, markdownlint-cli2, cspell).
