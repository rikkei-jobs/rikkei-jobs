# Phase 0 Acknowledgement — TT-03 (`T023AB8`)

- **Branch**: `feature/t023ab8-tt-03` (`d1ced6d90a76a6d3423072713b30cbbfdd03167f`, merging `origin/develop` baseline `1d5ce85fdcab2442b9d7c8f98408b8a93c9d721`)
- **Task Code**: `T023AB8` (`TT-03`)

## Mandatory Working Method

"Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

## Files Read

- `../.agents/PROMPT_BASE_RULES_EN.txt`
- `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`
- `.claude/rules/01-project-context.md` through `.claude/rules/16-backend-integrations.md` (`01..16`)
- `.claude/skills/using-rikkei-skills/SKILL.md`
- `.claude/skills/test-driven-development/SKILL.md`
- `.claude/skills/backend-module-feature/SKILL.md`
- `.claude/skills/backend-module-boundaries/SKILL.md`
- `.claude/skills/backend-persistence-performance/SKILL.md`
- `.claude/skills/flyway-migration-authoring/SKILL.md`
- `.claude/skills/spring-security-rbac-endpoint/SKILL.md`
- `.claude/skills/api-contract-and-errors/SKILL.md`
- `.claude/skills/frontend-feature-slice/SKILL.md`
- `.claude/skills/frontend-visual-design/SKILL.md`
- `.claude/skills/frontend-iconography/SKILL.md`
- `.claude/skills/frontend-accessibility-audit/SKILL.md`
- `.claude/skills/frontend-taste-anti-slop/SKILL.md`
- `.claude/skills/docs-bilingual-update/SKILL.md`
- `.claude/skills/verification-before-completion/SKILL.md`
- `.claude/skills/handoff-to-team-lead/SKILL.md`
- `<appDataDir>/brain/78f066ff-a6a7-442b-bf5b-339bf74900c5/scratch/lms_specs/TT-03_T023AB8.md`
- `<appDataDir>/scratch/teamwork/d531253d-3e6a-442b-bf5b-339bf74900c5/.agents/teamwork/orchestrator_1/SPEC.md`
- `docs/tt02/PHASE0_ACK.md` (format reference)

## Concrete Constraints & Verification Plan

### Rules (`01..16`)

- **Rule 01 (`01-project-context`)**: Maintain Modular Monolith domain boundaries (`internship`, `candidate`, `assessment`, `company`, `identity`, `common`) and pinned versions (Java 25, Spring Boot 4.2.0, PostgreSQL 18.6, React 19.3.1, TypeScript 6.0.3). **Proof**: `./mvnw clean test-compile test`, `npm run typecheck --prefix frontend`, `node scripts/check-version-drift.mjs`.
- **Rule 02 (`02-git-and-delivery`)**: Keep Git strictly READ-ONLY (never run commit, push, stage, rebase, reset, stash, tag, switch, or restore); leave all edits uncommitted on `feature/t023ab8-tt-03`. **Proof**: Read-only command audit and `git status --short`.
- **Rule 03 (`03-safety-and-secrets`)**: Zero secrets, tokens, passwords, emojis, or machine-specific user paths; never open `.env` or `first-key.pem`; write only inside `rikkei-jobs` per milestone ownership. **Proof**: `check.ps1` / `check.sh` Gate 8 path/secret scan and `git status --short`.
- **Rule 04 (`04-honest-verification`)**: Report `PASS` only for checks actually run in the active session with verbatim raw output and exit code `0`, keeping unexecuted gates `PENDING`. **Proof**: Raw Maven, Vitest, Docker E2E, `check.ps1`, `check.sh`, and `/browser` logs in `docs/tt03/VERIFICATION.md`.
- **Rule 05 (`05-backend-java`)**: Use immutable Java 25 `record` DTOs (`InternshipDetailResponse`, `CompanyInternDetailResponse`, `ProfileEvaluationDto`), zero-warning `-Xlint:all -Werror`, Spotless AOSP formatting, SpotBugs (`effort=Max`, `failOnError=true`), and `open-in-view: false`. **Proof**: `./mvnw spotless:check clean test-compile spotbugs:check test`.
- **Rule 06 (`06-database-flyway`)**: Keep `V1..V70` strictly immutable; add only even dev seed `V72__dev_tt03_internship_detail_seed.sql` in `db/migration-dev/` preserving `users = 9`, `evaluations = 3`, and `candidate2 = 0` internships with `ON CONFLICT DO NOTHING` + `setval`. **Proof**: SQLFluff lint, `FlywayMigrationIntegrationTest`, `ProfileSeparationIntegrationTest`, and all `14` `52 -> 53` migration integration tests.
- **Rule 07 (`07-security-rbac`)**: Register `GET /api/v1/profiles/{userId}/internships/{id}` (`CANDIDATE`, `HR`) and `GET /api/v1/companies/me/interns/{userId}` (`HR`, strictly before `GET /api/v1/companies/{id}`) in `RoutePolicyRegistry`, pairing `@PreAuthorize` with `OwnershipGuard` (`404` on cross-tenant or private-profile IDOR) and `MUST_CHANGE_PASSWORD` `403`. **Proof**: `RoutePolicyRegistryTest`, `InternshipProfileControllerTest`, `InternshipPlacementControllerIntegrationTest`, and E2E `hr2 -> 404` checks.
- **Rule 08 (`08-frontend-engineering`)**: Confine frontend changes to feature slices (`internship/`, `candidate/`, `recruitment/`, `identity/`) with strict TypeScript (`strict: true`, zero `any`), `httpClient.ts` (`apiFetch`) only, memory-only JWT, barrel `index.ts` exports, and WCAG 2.2 AA semantics. **Proof**: `npm run typecheck --prefix frontend`, `npm run lint --prefix frontend`, and Vitest suites.
- **Rule 09 (`09-frontend-design-bar`)**: Follow Direction A (`--rj-*` tokens only, zero raw hex/rgb/hsl literals outside `design-tokens.css`, zero emojis, curated `<Icon name="..." />` 24px icons, `"Đang thực tập"` badge/text, `internshipPlacement.css` kept deleted, and `dist/assets/index-*.css <= 31,744 B` on both Node `zlib -9` and GNU `gzip -9`). **Proof**: `npm run build --prefix frontend`, Node/GNU gzip size check, `node scripts/compute-contrast.mjs` (`149/149`), and `/browser` Light/Dark audit.
- **Rule 10 (`10-testing-strategy`)**: Author deterministic Testcontainers PostgreSQL 18.6 integration tests and Vitest specs (using injected `Clock`, zero `Thread.sleep`), updating all `14` migration counts (`52 -> 53`), OpenAPI assertions (`115/133 -> 117/135`), affected Vitest mocks, and E2E `e2e/tier1-features/test_internship_detail.test.mjs`. **Proof**: `./mvnw test`, `npm run test --prefix frontend`, and `node e2e/run-all.mjs`.
- **Rule 11 (`11-docs-and-bilingual`)**: Maintain `docs/tt03/` documentation with full Vietnamese diacritics, UTF-8 without BOM, LF line endings, and zero `markdownlint-cli2` or `cspell` errors (registering only legitimate domain terms in `cspell.json`). **Proof**: `npx markdownlint-cli2`, `npx cspell`, and `node scripts/check-version-drift.mjs`.
- **Rule 12 (`12-ci-and-quality-gates`)**: Never modify `check.sh`, `check.ps1`, or `.github/workflows/ci.yml` gate definitions (`26` active / `29` defined); verify full parity and pass locally before handoff. **Proof**: `node scripts/check-gate-sync.mjs`, `.\check.ps1`, and `./check.sh`.
- **Rule 13 (`13-backend-data-access-performance`)**: Eliminate N+1 queries using `@EntityGraph(attributePaths = "tasks")` on `InternshipRepository`, bulk `JobQueryService.findInternshipJobsByIds`, single `getSubmittedEvaluationsForProfile(userId)`, and `IdentityPublicService.getUsersByIds` (`<= 6` SQL statements `O(1)`), with `@Transactional(readOnly = true)` and `Clock` normalized to `Asia/Ho_Chi_Minh`. **Proof**: Hibernate `Statistics` `O(1)` query-count integration test (`>= 20` tasks across multiple batches).
- **Rule 14 (`14-backend-module-boundaries`)**: Keep `InternshipPlacementService` as an interface implemented by `InternshipPlacementServiceImpl` consuming `JobQueryService`, `IdentityPublicService`, and `EvaluationPublicService` (zero `JobRepository` or `EvaluationRepository` imports, zero cross-module SQL joins or physical FKs). **Proof**: Code/import inspection and `./mvnw clean test-compile test`.
- **Rule 15 (`15-backend-observability-ops`)**: Use parameterized SLF4J logging without PII or secrets, and never include `"email"` JSON keys or `@` addresses in `PublicProfileResponse.InternshipItem`. **Proof**: Code inspection, backend integration tests, and `e2e/tier1-features/test_cv_builder.test.mjs`.
- **Rule 16 (`16-backend-integrations`)**: Document new endpoints with complete SpringDoc `@Operation` and `@ApiResponses` (`200`, `400`, `401`, `403` with roles + `MUST_CHANGE_PASSWORD`, `404`), keeping `/api/api-docs` at `117/135` and `/api/api-docs/public-jobs` at `4/4` with zero public schema leaks. **Proof**: `OpenApiCoverageIntegrationTest` and `e2e/tier1-features/test_openapi_docs.test.mjs`.

### Applicable Skills

- **`using-rikkei-skills`**: Load only phase-relevant skills (`M0` ack/docs, `M1` backend/DB/security, `M2` frontend/a11y/design, `M3` E2E/docs/verification) while ensuring Rules `01..16` always supersede skills. **Proof**: `PHASE0_ACK.md` skill mapping and Re-read Log entries before every change group.
- **`test-driven-development`**: Observe failing Red tests first for `TT-03` detail endpoints, `O(1)` query behavior, `V72` seed invariants, and UI detail/chart/public-card flows before implementing minimal Green fixes and refactoring. **Proof**: JUnit 5/Testcontainers and Vitest test runs.
- **`backend-module-feature`**: Keep `InternshipProfileController`, `CompanyInternshipController`, `InternshipServiceImpl`, and `InternshipPlacementServiceImpl` strictly layered with immutable `record` DTOs, `@Transactional(readOnly = true)`, and typed `ApiException` errors. **Proof**: Spotless, SpotBugs, `-Xlint:all -Werror`, and backend unit/IT suites.
- **`backend-module-boundaries`**: Remove PR `#44` `JobRepository` violation in `internship` by calling `JobQueryService.findInternshipJobsByIds` and consuming `EvaluationPublicService` (keeping `ProfileEvaluationDto` 7-arg backward compatibility) + `IdentityPublicService` records. **Proof**: Clean module compile, `ProfileEvaluationServiceTest`, and `InternshipPlacement*Test`.
- **`backend-persistence-performance`**: Enforce `@EntityGraph(attributePaths = "tasks")`, bulk cross-module reads, and Java `Asia/Ho_Chi_Minh` ISO-week bucketing (`<= 6` SQL queries `O(1)` in `getCompanyInternDetail`). **Proof**: Hibernate `Statistics` assertions in integration tests.
- **`flyway-migration-authoring`**: Author `V72__dev_tt03_internship_detail_seed.sql` solely in `db/migration-dev/` with idempotent `ON CONFLICT DO NOTHING` and `setval` sequence sync, keeping `V1..V70` untouched. **Proof**: SQLFluff and all `14` migration/Flyway integration tests.
- **`spring-security-rbac-endpoint`**: Enforce `RoutePolicyRegistry` route order, `@PreAuthorize`, `OwnershipGuard` (`404` on cross-company or private-profile IDOR), `400` on invalid numeric path IDs, and `DRAFT` evaluation exclusion. **Proof**: Security/controller integration tests and E2E `hr2 -> 404` test.
- **`api-contract-and-errors`**: Return standard `ErrorResponse` (`400 VALIDATION_ERROR`, `401`, `403`, `404 NOT_FOUND`) and SpringDoc OpenAPI `3.2.0` annotations matching `/api/api-docs` (`117/135`) and `/api/api-docs/public-jobs` (`4/4`). **Proof**: `OpenApiCoverageIntegrationTest` and `e2e/tier1-features/test_openapi_docs.test.mjs`.
- **`frontend-feature-slice`**: Implement all 4 async states (`ListSkeleton`, `ErrorState`, `EmptyState`, real data), `AbortSignal` cleanup, `apiFetch` calls, and clean `frontend/src/features/internship/index.ts` exports across profile, HR, and public slices. **Proof**: Vitest 4-state tests and `npm run typecheck --prefix frontend`.
- **`frontend-visual-design`**: Build `WeeklyTasksChart` SVG, `InternshipDetailPanel`, `CompanyInternDetailPage`, and updated cards using existing `.rj-*` primitives and `--rj-*` tokens (`<= 31,744 B` CSS gzip, `"Đang thực tập"` when `finalScore == null`, `"Đã xác thực từ lms-pm"` badge). **Proof**: Vite build CSS size check, `compute-contrast.mjs` (`149/149`), and `/browser` Light/Dark audit.
- **`frontend-iconography`**: Render all UI icons (`badge-check`, `alert-circle`, etc.) exclusively via `<Icon name="..." />` on a `24x24` `strokeWidth="2"` `currentColor` grid with zero emojis or inline feature SVG icons. **Proof**: `Icon.test.tsx`, ESLint, and JSX audit.
- **`frontend-accessibility-audit`**: Preserve single `<h1>` + sequential `<h2>`/`<h3>` (`headingLevel` sync across `SkillProfilePage` and `CandidateProfilePage`), keyboard focus/Escape/Tab order, `>= 44x44px` mobile / `>= 24x24px` desktop targets, `>= 12px` text/SVG floor, and `<figcaption>` / `aria-label` on `WeeklyTasksChart`. **Proof**: Vitest accessibility tests and `/browser` keyboard + `375/768/1024/1440` checks.
- **`frontend-taste-anti-slop`**: Enforce authentic Vietnamese diacritics, `<= 2` box nesting levels, zero invented metrics or dead controls, and calm `"Ứng viên chưa công khai hồ sơ"` / `"Đang thực tập"` states across `/candidate/profile`, `/candidate/skills`, `/hr/applications/:id`, `/hr/interns/:userId`, and `/p/:token`. **Proof**: Vitest and `/browser` end-to-end verification.
- **`docs-bilingual-update`**: Author/update `docs/tt03/` (`README.md`, `README.vi.md`, `VERIFICATION.md`, `PHASE0_ACK.md`) with UTF-8 LF encoding, full Vietnamese diacritics, and zero `markdownlint-cli2`, `cspell`, or `check-version-drift.mjs` failures. **Proof**: Linter and version-drift CLI outputs.
- **`verification-before-completion`**: Execute real targeted tests, `.\check.ps1`, `./check.sh`, fresh Docker Compose E2E (`docker compose up -d --build --wait` -> `node e2e/run-all.mjs` -> `docker compose down -v`), and Host `/browser` walkthroughs before claiming completion. **Proof**: Verbatim command outputs with exit code `0`.
- **`handoff-to-team-lead`**: Leave all changes uncommitted on `feature/t023ab8-tt-03`, remove temporary artifacts and Docker stacks, disclose host `.agents/teamwork/` logs if present, and propose atomic English commit messages for the Team Lead. **Proof**: `git status --short`, `docker ps -a`, `docker volume ls`, and handoff summary.

### Re-read Log

<!-- M1, M2, and M3 change groups must append: - Re-read: <rules and skills>, before <change group>. -->

- Re-read: Rules `01`, `02`, `03`, `04`, `05`, `06`, `07`, `08`, `09`, `10`, `11`, `12`, `13`, `14`, `15`, `16` and skills `using-rikkei-skills`, `test-driven-development`, `backend-module-feature`, `backend-module-boundaries`, `backend-persistence-performance`, `flyway-migration-authoring`, `spring-security-rbac-endpoint`, `api-contract-and-errors`, `frontend-feature-slice`, `frontend-visual-design`, `frontend-iconography`, `frontend-accessibility-audit`, `frontend-taste-anti-slop`, `docs-bilingual-update`, `verification-before-completion`, `handoff-to-team-lead`, before `M0` (authoring `docs/tt03/PHASE0_ACK.md`).
- Re-read: Rules 01..07, 10, 12..16 and skills using-rikkei-skills, test-driven-development, backend-module-feature, backend-module-boundaries, backend-persistence-performance, flyway-migration-authoring, spring-security-rbac-endpoint, api-contract-and-errors, verification-before-completion, before M1 Backend TT-03.
- Re-read: Rules 01..04, 08..12 and skills using-rikkei-skills, test-driven-development, frontend-feature-slice, frontend-visual-design, frontend-iconography, frontend-accessibility-audit, frontend-taste-anti-slop, verification-before-completion, before M2 Frontend TT-03.
- Re-read: Rules 01..04, 10, 12 and skills using-rikkei-skills, test-driven-development, verification-before-completion, before M3-E2E TT-03.
- Re-read: Rules `01`, `02`, `03`, `04`, `11`, `12` and skill `docs-bilingual-update`, before `M3-Docs` (authoring `docs/tt03/{README.md,VERIFICATION.md,PR_DESCRIPTION.md,ROUND_REPORT.md}` and updating `cspell.json` if needed).
- Re-read: Rules `01..07`, `10`, `13`, `14` and skills `using-rikkei-skills`, `test-driven-development`, `backend-persistence-performance`, `verification-before-completion`, before M1 DEFECT-01 fix (`InternshipServiceImpl` `allUserBatchIds`).
- Re-read: Rules 01..04, 08, 10 and skills using-rikkei-skills, verification-before-completion, before M2 Gate-1 test timeout fix (`StaffDataSyncPage.test.tsx`, `StaffProfileReviewPage.test.tsx`).
- Re-read: Rules `01`, `02`, `03`, `04`, `11`, `12` and skills `using-rikkei-skills`, `docs-bilingual-update`, `verification-before-completion`, `handoff-to-team-lead`, before `M3-Docs-Final` (updating `docs/tt03/{README.md,VERIFICATION.md,ROUND_REPORT.md,PR_DESCRIPTION.md}` with Final Gate 1, Final Gate 2, and Host `/browser` verification results).
