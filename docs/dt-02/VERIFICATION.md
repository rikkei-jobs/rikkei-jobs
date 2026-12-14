# DT-02 (`T023D34`) Verification Evidence

- **Branch**: `feature/T023D34-lms-course-enrollment` (replacement PR for auto-closed `#40`; cherry-picked `a220ecf` uncommitted onto `origin/develop` `1dd95a2`)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status**: **ALL GATES PASS** — M1 + M1-Repair, M2 + M2-Repair, M3-E2E, Doc/Config Linters, Gate 2 Challenger fixes, and **`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`**.

---

## 1. Backend, Flyway (`V57`/`V58`), Rule 13 Split & Real LSP (M1)

- **`origin/develop` (`1dd95a2`) Conflict Resolution & Migration Renumber (`V41/V42 -> V57/V58`)**:
  - `origin/develop` (`1dd95a2`) already occupies `V1..V56` (`21` prod / `38` dev migrations) with `spring.flyway.out-of-order: false` and `validate-on-migrate: true`. Keeping `V41/V42` would fail Flyway validation (`FlywayValidateException`).
  - Deleted legacy `V41__learning_course_enrollments.sql` and `V42__dev_learning_enrollment_seed.sql`; created **`V57__learning_course_enrollments.sql`** (**`22` prod migrations**) and **`V58__dev_learning_enrollment_seed.sql`** (**`40` dev migrations**, using `SELECT setval('skill_course_mappings_id_seq', ...)`, `skill_mappings.source_code` matching `V3__skill_profile.sql`, `ON CONFLICT DO NOTHING`, and preserving all `9` dev users).
  - Resolved all `11` backend `UU` / `MM` merge conflicts (`CandidatePublicService`, `GapAnalysisService`, `CandidatePublicServiceImpl` 12-arg `@Autowired` + backward-compatible constructors, `RoutePolicyRegistry` keeping both `HS-06` and `DT-02` routes, `AiGovernanceIntegrationTest`, `CompanyMigrationIntegrationTest`, `DefaultProfileIntegrationTest`, `InternshipMigrationIntegrationTest`, `ProfileSeparationIntegrationTest`, `RecruitmentMigrationIntegrationTest`, `SecurityHardeningIntegrationTest`) and updated `7` non-`UU` tests (`StaffProfileReviewIntegrationTest`, `AiCvDraftMigrationIntegrationTest`, `CvMigrationIntegrationTest`, `SelfAssessmentMigrationIntegrationTest`, `OpenApiCoverageIntegrationTest`, `RoutePolicyRegistryTest`, `CandidatePublicServiceInternshipTest`) plus created `LearningMigrationIntegrationTest` (`3` tests).
- **Rule 13 & Contract Hardening Fixes**:
  - **Persistence Split (`LearningPersistenceService`)**: Removed `@Transactional` from `LearningService` (`suggestCourses`, `enroll`, `refresh`) so all `ExternalApiClient` HTTP calls (`getCourses(null)`, `enrollCourse`, `getEnrollments`) execute outside HikariCP DB connections.
  - **Live LMS Catalog Filtering + Safe Fallback**: `LearningService#suggestCourses` calls `externalApiClient.getCourses(null)` outside `@Transactional` and falls back cleanly (`log.warn`) to local `skill_course_mappings` when `ExternalUnavailableException` occurs (or payload is empty/non-array).
  - **Concurrent Duplicate Race (`409 ALREADY_ENROLLED`)**: `LearningPersistenceService#saveNewEnrollment` uses `saveAndFlush` and catches `DataIntegrityViolationException` on `uq_enrollments_user_course` to throw `ConflictException("ALREADY_ENROLLED", ...)`.
  - **Score Precision, Clamping & Idempotency**: Clamped reported scores to `[0.00, 100.00]` (`max(BigDecimal.ZERO).min(MAX_SCORE)`), increased raw score division precision to `scale = 4` (`85.50 / 10 = 8.5500 -> * 10 = 85.50`), skipped `skill_evidences` for unscored `COMPLETED` rows until `score != null` arrives, and avoided duplicate `recordLmsCourseCompletion` calls when completion score is unchanged.
  - **Atomic Single-TX Advisory-Locked Refresh & No-Op Version Guard (Gate 2 Challenger `M1-Repair`)**: Moved `candidatePublicService.acquireCandidateSkillLock(userId)` (`pg_advisory_xact_lock`), enrollment updates, `candidatePublicService.recordLmsCourseCompletion(...)`, and `SkillScoreDeltaDto` delta computation into one single `@Transactional(rollbackFor = Exception.class)` in `LearningPersistenceService#applySyncedSnapshots`, preventing optimistic locking races and partial commits. Updated `Enrollment#applyProgress(...)` to return `boolean changed` so unchanged refreshes skip `enrollmentRepository.save(enrollment)` and avoid spurious `@Version` increments.
  - **Spring Data & Clock Hygiene**: Removed redundant `@Repository` annotations from `EnrollmentRepository` and `SkillCourseMappingRepository`, and preserved injectable `java.time.Clock` and `EnrollmentRefreshJob` PostgreSQL session advisory lock (`pg_try_advisory_lock`).
- **Backend Test & Static Analysis Results**:
  - Full Maven Suite (`.\mvnw.cmd spotless:check spotbugs:check clean test`): **`142` Surefire test classes, `1,759` tests run, `0` failures, `0` errors, `0` skipped** (`BUILD SUCCESS`), including `LearningServiceTest` (`20` tests), `LearningControllerIntegrationTest` (`10` tests), and `LearningMigrationIntegrationTest` (`3` tests).
  - OpenAPI (`dev` profile only): **`92` paths / `107` operations** on `/api/api-docs` + **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (`3` new paths / `4` new ops for `DT-02`).
  - `spotless:check`: **`640/640` files clean** (`0` violations, `PASS`).
  - `spotbugs:check`: **`0/0` bugs** (`PASS`).
  - SQLFluff (`sqlfluff/sqlfluff:4.5.0` on `V57` and `V58`): **`All Finished!` (`0` issues, `PASS`)**.
  - Real Language Servers: `redhat.java` JDT.LS (**`27` files, `0/0`**) and `vmware.vscode-spring-boot` SpringBoot.LS (**`11` files, `0/0`**).

---

## 2. Frontend Direction A, A11y & Bundle Budgets (M2)

- **Conflict Resolution & Direction A Redesign (`CourseSuggestionsSection.tsx`, `CandidateLearningPage.tsx`)**:
  - Resolved `UU` conflicts in `SharedAppLayout.test.tsx` (retaining `'CV của tôi'`, `'Lộ trình'`, `'Khoá học'`) and `roleUtils.test.ts` (`31` protected routes including `/candidate/learning`).
  - **Deleted `frontend/src/features/learning/learning.css`** (`270` legacy lines removed, removing sub-12px `0.72rem`/`0.78rem` text, Blue legacy palette, and 3-level Paper UI).
  - Rebuilt `CourseSuggestionsSection.tsx` on 100% shared Direction A `.rj-*` primitives: `PageHeader` (`headingLevel={1}`, `subtitle`) / `SectionTitle` (`headingLevel={2}`, `actions`), `ListSkeleton`, `ErrorState`, `EmptyState` linking to `/candidate/gap-analysis`, max 2 card levels (`.rj-surface-card` -> `.rj-surface-card--inset`), `.rj-alert-*` with `<Icon />` and `<span>` + `noticeRef` focus restoration, `.rj-badge-*`, `.rj-progress-track` + `.rj-progress-fill` GPU `scaleX()`, `.rj-btn*`, `formatDisplayDate` (`Asia/Ho_Chi_Minh`).
  - Changed enrollment index key from `${skillId}:${lmsCourseId}` to `lmsCourseId` (matching DB `uq_enrollments_user_course`) so multi-skill courses stay in sync across skills, guarded double-clicks with `enrollInFlightRef`/`refreshInFlightRef`, tracked per-course button loading via `pendingCourseIds` (`ReadonlySet<string>`) while removing unused `.rj-row-between .rj-flex-1` wrapper styling (`M2-Repair`), and rendered `result.skillDeltas` in the status banner.
- **Frontend Build, Contrast & Vitest Results**:
  - ESLint & TypeScript (`npm run lint --prefix frontend`, `npm run typecheck --prefix frontend`): **`0` errors** (`PASS`).
  - Prettier check on touched FE files: **`0` issues** (`PASS`).
  - Vitest (`npm run test --prefix frontend -- --run`, **3 consecutive runs**): **`78/78` test files, `980/980` tests PASS** (`0` `act()` warnings; `CourseSuggestionsSection.test.tsx`: `16` tests).
  - Production CSS `gzip -9` (`index-jxdI5BsX.css`): **`31,737 B`** (`209,687 B` raw; **`<= 31,744 B`** budget, **`+0 B`** vs `origin/develop`, `PASS`).
  - Entry JS `gzip -9` (`index-C03nPx5y.js`): **`90,235 B`** (`303,806 B` raw; `<= 105,000 B` budget, `PASS`).
  - `node scripts/compute-contrast.mjs`: **`149/149` pairs PASS**.

---

## 3. Fresh Docker Stack E2E (`M3-E2E`)

- Resolved `UU` conflicts in `e2e/tier1-features/test_openapi_docs.test.mjs` (**`92` paths / `107` operations** on `/api/api-docs` + **`4/4`** on `/api/api-docs/public-jobs` + `DT-02` endpoint/schema spot-checks) and `e2e/README.md` (`38` suites, `400` test cases, `3,198` assertions, `19,265` lines).
- Hardened `e2e/tier1-features/test_learning_enrollment.test.mjs` (`5` cases: `TC-T1-DT02-01..05`) covering missing-skill mapping suggestions across `:8080` and `:3000`, `docker pause rikkei-mock` (`16.56s`) verifying `503 EXTERNAL_UNAVAILABLE` persistence isolation, `201 ENROLLED` + `409 ALREADY_ENROLLED` single-row guarantee, `400 VALIDATION_ERROR` for unmapped/invalid inputs, and `IN_PROGRESS (50%) -> COMPLETED (9.2)` refresh raising `DOCKER` verified score to `92` and shrinking the gap — with `try/finally` `after()` hook unpausing/resetting mock and cleaning Postgres mutations (`enrollments`, `external_records`, `skill_evidences`, `gap_results`, `candidate_targets`, recomputing `candidate1` skills).
- Verified `e2e/tier2-boundaries/test_rbac_matrix_boundaries.test.mjs` for all `4` `DT-02` endpoints across `:8080` and `:3000`.
- Full Opaque-Box E2E (`node e2e/run-all.mjs` on clean Docker stack, torn down cleanly with `docker compose down -v`):
  - **`38/38` suites, `400/400` test cases, `3,198/3,198` assertions (`19,265` lines) PASS in `72.60s`** (including `16.56s` outage test in `TC-T1-DT02-02`; `TC-T1-UT01-15` skipped awaiting Phase 2 `CvPort` adapter).

---

## 4. Agent Config Sync & Documentation Linters (`M3-Docs`)

- Deleted `6` obsolete Blue/sidebar screenshots (`docs/images/dt-02-{gap-after,gap-before,learning-completed,learning-enrolled,learning-in-progress,learning-suggestions}.png`) and removed dead links from `docs/dt-02/PR_DESCRIPTION.md`.
- Updated `docs/01-architecture-overview.md` (EN & VI module table `V57` + Section `4.10` `DT-02`), `agent-config/rules/10-testing-strategy.md` (synced to `.claude/` and `.gemini/`), `docs/dt-02/PHASE0_ACK.md`, `docs/dt-02/README.md`, `docs/dt-02/VERIFICATION.md`, `docs/dt-02/PR_DESCRIPTION.md`, and `docs/dt-02/ROUND_REPORT.md`.
- Executed from repository root (`rikkei-jobs`):

```text
node scripts/sync-agent-config.mjs --check   -> PASS: Agent config mirrors strictly synchronized (175/175), exit 0
node scripts/validate-agent-config.mjs      -> Checks 1 through 10: ALL GREEN (223 artifacts, 288 markdown files), exit 0
node scripts/check-gate-sync.mjs            -> [PASS] 29 unique gate definitions (26 active + 3 fallbacks), 23 CI checks, 25 Docker CI harness gates, exit 0
node scripts/check-version-drift.mjs        -> [PASS] All 34 monitored manifest versions match docs/03-version-table.md, exit 0
npx --yes "markdownlint-cli2@0.24.0" "**/*.md" "#**/node_modules/**" "#**/target/**" "#**/dist/**" "#**/.agents/**" -> Linting: 294 files, Summary: 0 issues in 0 files, exit 0
npx --yes --package "cspell@10.4.1" --package "@cspell/dict-vi-vn@3.0.7" cspell --no-progress "**/*.{md,java,ts,tsx,js,mjs,sql,yml,json,jsonc}" -> Files checked: 1210, Issues found: 0 in 0 files, exit 0
git diff --check -- docs agent-config .claude .gemini cspell.json -> exit 0
```

---

## 5. Live Antigravity Built-in `/browser` Verification

**`HOST-VERIFIED PASS (2 Batches: 7abedb86, f9685c43)`** — Executed against the live clean Docker stack (`http://127.0.0.1:3000`):

- **Runtime Hygiene**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`**.
- **Batch 1 (`7abedb86` — Unauth Guard, Direction A, EmptyState CTA, Enroll & Refresh Focus)**:
  - Unauthenticated `/candidate/learning` redirected cleanly to `/login`.
  - `candidate1` without saved target rendered Direction A `EmptyState` (`75` `.rj-*` classes, `0` `.learn-*` classes) with CTA link to `/candidate/gap-analysis`; selecting `Java Backend Fresher` triggered `PUT /api/v1/me/target -> 200`.
  - `/candidate/learning` rendered **100% Direction A** (`88` `.rj-*` classes, `0` `.learn-*` classes, full Vietnamese diacritics, `0` emoji), showing missing `DOCKER` (`60 điểm`) with `Docker căn bản` (`LMS-C-DOCKER-01`).
  - Clicking `Ghi danh` (`POST /api/v1/me/enrollments -> 201`) focused the `role="status"` banner, and `Đã ghi danh` persisted cleanly across browser reload and re-login.
  - Clicking `Cập nhật tiến độ` twice consecutively (`POST /api/v1/me/enrollments/refresh -> 200`) retained focus on `role="status"`.
- **Batch 2 (`f9685c43` — R2 Interactions, 16-Point Responsive Matrix, Un-Enrolled Card, Regression & OpenAPI)**:
  - Full R2 interactions (left/right/double click, scroll, keyboard, reload/back/forward): `0` errors.
  - `/candidate/learning` **16/16** viewport+theme matrix (`320..1920 px` + `200%` zoom at `640x450`, Light & Dark): **`16/16` PASS** (`0` horizontal overflow, `0` overlap, `headerB_le_h1T=true`).
  - Switched target to `Frontend ReactJS Fresher` to verify an un-enrolled course card (`LMS-C-REACT-01`) at `320x900` and `375x900`: `0` horizontal overflow and `0` overlap.
  - Cross-feature regression checks on `/candidate/gap-analysis`, `/candidate/skills`, `/candidate/cvs`, and `/candidate/profile`: `0` errors.
  - Swagger UI `/api/docs` rendered **`107` ops**, `/api/api-docs` exposed **`92` paths / `107` operations**, and `/api/api-docs/public-jobs` exposed **`4` paths / `4` operations**.
