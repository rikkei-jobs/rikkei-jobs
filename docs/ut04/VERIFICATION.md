# UT-04 (`T023784`) Verification Evidence

- **Branch**: `feature/UT-04-kanban-board` (merged with `origin/develop` `3ea32f8`, uncommitted)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, `@dnd-kit/core` `6.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status Summary**:
  - **M1 (Backend, Flyway `V67`/`V68` & Tests)**: **PASS** (`157` classes / `1,907/1,907` tests in `17:38 min`, Spotless `742` clean, `-Xlint:all -Werror` `582` main + `160` test `0` warnings, SpotBugs `0/0`, SQLFluff `0`, Hibernate Statistics `O(1)` `N=1 == N=5` / `<= 5` no-skills / `8` with-skills, Real `redhat.java` JDT.LS `1.59.0` `14/0/0` & `vmware.vscode-spring-boot` `2.5.0` `14/0/0`, OpenAPI `111` paths / `129` ops + `4/4` `public-jobs`)
  - **M2 (Frontend Direction A & CSS Budget)**: **PASS** (`84/84` files / `1,030/1,030` tests x3 `0 act()`, CSS `dist/assets/index-*.css` `31,738 B` Node `zlib -9` / `31,601 B` GNU `gzip -9 <= 31,744 B`, Entry JS `dist/assets/index-*.js` `90,722 B` Node / `90,571 B` GNU `<= 105,000 B`, Contrast `149/149`, ESLint `0` / `tsc 0` / Prettier `0`)
  - **M3-Docs (Bilingual Docs, Version Drift, Dictionary & Agent Config Sync)**: **PASS** (`0` errors across all doc/config/version linters)
  - **M3-E2E (Opaque-Box Fresh Docker E2E `:00`)**: **PASS** (`43/43` suites, `436` test cases, `3,901` assertions, `77.33s`; including `test_recruitment_board.test.mjs` `TC-T1-UT04-01..06` `6/6` `103` asserts, `test_openapi_docs.test.mjs` `6/6` `205` asserts `111`/`129` + `4/4`, `test_company_features.test.mjs` `27/27`, `test_company_scenarios.test.mjs` `6/6`, `mock/data.json` clean)
  - **Final Gate 1 (`.\check.ps1`, `./check.sh`)**: **PASS** (`.\check.ps1`: `26/26 PASS` | `./check.sh`: `26/26 PASS`)
  - **Final Gate 2 (Cold-Start Reviewer & Empirical Challenger)**: **PASS** (Reviewer `5318696a` & Challenger `9884c0c6`: `0 defects`)
  - **Host `/browser` Verification**: **`HOST-VERIFIED PASS (3 Batches: eb3be882, b28de390, e6181fa2)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## 1. Backend, Flyway (`V67`/`V68`), Rule 13/14 & Real LSP (M1 + Final Gate 1) — PASS

- **Flyway (`V67` / `V68`) & Conflict Cleanup**:
  - Deleted colliding legacy migrations `V21__applications_job_status_index.sql` and `V22__dev_kanban_board_seed.sql`, plus obsolete `RecruitmentMapper.java` and `CompanyJobSummaryResponse.java`.
  - Created `V67__applications_job_status_index.sql` (`27` prod migrations total: `CREATE INDEX IF NOT EXISTS idx_applications_job_status ON applications (job_id, status, created_at DESC)`) and `V68__dev_kanban_board_seed.sql` (`50` dev migrations total: `ANALYZE applications;` + `SELECT setval(...)`, preserving `7` applications and `candidate2 = 0`).
  - Restored `origin/develop` baseline on `CompanyProfileController` (removed duplicate `/api/v1/companies/me/jobs`), `UserRepository`, `IdentityPublicServiceImpl`, `RecruitmentProcessServiceImpl`, and `JobRepository`; kept single 7-parameter constructor on `CompanyServiceImpl` while adding 1-based `listCompaniesForStaff(page, size)`.
  - Updated all migration, OpenAPI (`111` paths / `129` ops + `4/4` `public-jobs`), and RBAC tests (`DefaultProfileIntegrationTest`, `ProfileSeparationIntegrationTest`, `AiGovernanceIntegrationTest`, `OpenApiCoverageIntegrationTest`, `RbacPermissionMatrixIntegrationTest`, plus `RecruitmentBoardServiceTest` & `RecruitmentBoardIntegrationTest`).
- **Measured Final Gate 1 Backend Results**:
  - Maven suite (`.\mvnw.cmd spotless:check clean test-compile spotbugs:check test`): **`157` test classes, `1,907/1,907` Surefire tests PASS** (`17:38 min`).
  - Spotless AOSP: **PASS** (`742` Java files clean, `0` violations).
  - Java Compiler (`-Xlint:all -Werror`): **PASS** (`582` main + `160` test files, `0` warnings).
  - SpotBugs (`Max`/`Medium`): **PASS** (`0` bugs / `0` errors).
  - SQLFluff (`V67__applications_job_status_index.sql`): **PASS** (`0` errors).
  - Hibernate Statistics (`RecruitmentBoardIntegrationTest`): **PASS** (`queryCount(N=1) == queryCount(N=5)` invariant; `<= 5` prepared statements when `jobSkills` is empty; `8` statements total with skills — zero N+1).
  - Real Language Servers: `redhat.java` JDT.LS `1.59.0` (**`files=14, errors=0, warnings=0`**) and `vmware.vscode-spring-boot` `2.5.0` (**`files=14, errors=0, warnings=0`**).

---

## 2. Frontend Direction A, `@dnd-kit/core` `6.3.1` & CSS Budget (M2 + Final Gate 1) — PASS

- **Direction A Implementation**:
  - Deleted obsolete `HrApplicationsPage.tsx` and restored `CandidateInterviewsPage.tsx` / `StaffApplicationsPage.tsx` cleanly to `origin/develop`.
  - Pinned `"@dnd-kit/core": "6.3.1"` in `frontend/package.json` and `frontend/package-lock.json`.
  - Implemented `RecruitmentBoardPage.tsx` (lazy-loaded via `lazyRoute`, `/hr/board` & `/staff/board`, `36` protected routes, `{ toStatus, note }` transition payload, `inFlightRef` guard, optimistic move + rollback, `STAFF` read-only) and `BoardApplicationDrawer.tsx` (portaled, `useScrollLock`, Bearer Blob CV download via `downloadApplicationProcessCvSnapshot`, `detail.canSendOffer`, `ApplicationTimeline showStepper={false}`, nested modal `Escape`/backdrop guard).
  - Added secondary `"Bảng Kanban"` CTAs (`.rj-btn-secondary`) on `HrHomePage.tsx` and `StaffHomePage.tsx`, and `"Bảng Kanban"` navigation items in `roleMenuConfig.ts` (`'sliders'` icon).
- **Measured Final Gate 1 Frontend Results**:
  - ESLint (`npm run lint --prefix frontend`), TypeScript (`npm run typecheck --prefix frontend` / `tsc`), Prettier (`prettier --check`): **PASS** (`0` errors).
  - Vitest (`3` consecutive runs): **`84/84` test files, `1,030/1,030` tests x3 PASS (`0` `act()` warnings)**.
  - Production CSS (`dist/assets/index-*.css`): **`31,738 B`** Node `zlib -9` / **`31,601 B`** GNU `gzip -9` (`<= 31,744 B` ceiling, **PASS**).
  - Entry JS (`dist/assets/index-*.js`): **`90,722 B`** Node `zlib -9` / **`90,571 B`** GNU `gzip -9` (`<= 105,000 B` ceiling, **PASS**).
  - `node scripts/compute-contrast.mjs`: **`149/149` pairs PASS**.

---

## 3. Bilingual Docs, Version Drift, Final Gate 1 & Final Gate 2 (M3-Docs + Final Gates) — PASS

- **Quality Gate Runners (`Final Gate 1`)**:
  - `.\check.ps1`: **`26/26 PASS`** (exit `0`).
  - `./check.sh`: **`26/26 PASS`** (exit `0`).
- **Final Gate 2**:
  - Cold-Start Reviewer (`5318696a`): **PASS (`0 defects`)**.
  - Empirical Challenger (`9884c0c6`): **PASS (`0 defects`)**.
- **Doc, Version Drift & Config Sync (`M3-Docs`)** executed from repository root (`rikkei-jobs`):

```text
node scripts/sync-agent-config.mjs --check    -> PASS: Verified 175 files across .claude, .gemini, and root entrypoints, exit 0
node scripts/validate-agent-config.mjs        -> Checks 1 through 10: ALL GREEN (223 canonical+mirror artifacts, 315 markdown files), exit 0
node scripts/check-gate-sync.mjs              -> [PASS] Quality Gates are 100% synchronized: 29 unique gate definitions (26 active runtime gates + 3 missing-file fallbacks), 23 CI pipeline checks, 25 Docker CI harness gates, exit 0
node scripts/check-version-drift.mjs        -> [PASS] All 35 monitored manifest versions (including @dnd-kit/core 6.3.1) match docs/03-version-table.md cleanly across both English and Vietnamese sections, exit 0
npx markdownlint-cli2 "**/*.md" "!**/node_modules/**" "!backend/target/**" "!frontend/dist/**" -> Linting: 321 files, Summary: 0 issues in 0 files, exit 0
npx cspell "**/*.{ts,tsx,java,md,yml,yaml,mjs}" -> Files checked: 1309, Issues found: 0 in 0 files, exit 0
git diff --check -- docs scripts agent-config .claude .gemini -> exit 0
```

---

## 4. Fresh Docker Stack E2E (`M3-E2E` + Final Gate 1) — PASS

- **Opaque-Box Docker E2E (`:00` stack)**: **`43/43` suites PASS, `436` test cases, `3,901` assertions (`77.33s`)** (`TC-T1-UT01-15` skipped awaiting Phase 2 `CvPort` adapter).
  - `e2e/tier1-features/test_recruitment_board.test.mjs`: **`6/6` cases (`TC-T1-UT04-01..06`), `103` assertions PASS**.
  - `e2e/tier1-features/test_openapi_docs.test.mjs`: **`6/6` cases, `205` assertions PASS** (`111` paths / `129` operations + `4/4` `public-jobs`).
  - `e2e/tier1-features/test_company_features.test.mjs`: **`27/27` cases PASS**.
  - `e2e/tier1-features/test_company_scenarios.test.mjs`: **`6/6` cases PASS**.
  - `mock/data.json`: verified clean (`0` leftover test mutations).

---

## 5. Host `/browser` Verification — `HOST-VERIFIED PASS (3 Batches: eb3be882, b28de390, e6181fa2)`

- **Global Telemetry**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`** across all 3 batches on live Docker Compose stack (`http://127.0.0.1:3000`):
  - **Batch 1 (`eb3be882`)**: Unauthenticated `/hr/board` & `/staff/board` redirected cleanly to `/login`; `hr2` `/hr/board` rendered Direction A (`131` `.rj-*` classes, `0` emojis, 6 columns); search & match-score filter; rapid JD switch `JD 2 -> 8 -> 2`; drag/transition `SUBMITTED -> OFFER` returned `409` with immediate rollback + alert; valid `SUBMITTED -> SCREENING` returned `200` and persisted across reload & re-login; `BoardApplicationDrawer` opened and downloaded `cv-snapshot` PDF (`200`); `ProposeSlotsModal` `Escape` closed only the child modal and restored focus inside the Drawer (`focusInsideDrawer=true`); verified UT-02/UT-06/UT-07 actions directly from the Drawer.
  - **Batch 2 (`b28de390`)**: `staff1` `/staff/board` switched Company 1 / JD 1 (`app #3` `INTERVIEW` with `nextInterviewAt`) -> Company 2 / JD 2 (`app #1` consistent), strict read-only (`0` `[draggable="true"]`, `0` transition/write buttons, `Escape` closes Drawer), `6/6` Staff responsive checks (`0` overflow, `0` overlap); `hr2` `/hr/board` live interaction + **`16/16` responsive/non-overlap matrix** (`320..1920` + `640x450` at `200%` zoom, Light/Dark: `0` horizontal overflow, `0` overlap) + `4/4` Mobile Drawer checks (`0` overflow, `0` overlap).
  - **Batch 3 (`e6181fa2`)**: Cross-role regression checks (`hr2` `/hr/applications/1`, `/hr/interviews`; `staff1` `/staff/applications/3`; `candidate1` `/candidate/offers`, `/candidate/skills`) all passed with `0` overlap / `0` errors; Swagger UI `/api/docs` exposed all 3 UT-04 endpoints with `/api/api-docs` = `111` paths / `129` ops and `/api/api-docs/public-jobs` = `4/4`.
