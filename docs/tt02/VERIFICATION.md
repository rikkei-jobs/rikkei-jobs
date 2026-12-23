# TT-02 (`T023A49`) Verification Evidence

- **Branch**: `feature/t023a49-thuc-tap-ioc` (merged with `origin/develop` `f6ef1a6`, uncommitted)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status Summary**:
  - **M1 & Final Gate 1 (Backend, Flyway `V69`/`V70` & Tests)**: **PASS** (`160` classes / `1,939/1,939` Maven Surefire tests in `18m27s`, Spotless `760/760` clean, `-Xlint:all -Werror` `597` main + `163` test `0` warnings, SpotBugs `0/0`, SQLFluff `0` on `V69`, Hibernate Statistics `O(1)` `<= 5` on `getInternshipDemands` and `<= 6` across `>= 22` placed interns on `getCompanyInterns`, Real `redhat.java` JDT.LS `1.59.0` `0/0` & `vmware.vscode-spring-boot` `2.5.0` `0/0` across `26` `TT-02` Java files with `0` Eclipse debris, OpenAPI `115` paths / `133` ops + `4/4` `public-jobs`)
  - **M2 & Final Gate 1 (Frontend Direction A & CSS Budget)**: **PASS** (`86/86` files / `1,047/1,047` tests x3 `0 act()` in `31.35s / 30.65s / 30.31s`, CSS `dist/assets/index-*.css` `208,509 B` raw / `31,738 B` Node `zlib -9` / `31,601 B` GNU `gzip -9 <= 31,744 B`, Entry JS `dist/assets/index-*.js` `307,315 B` raw / `90,913 B` Node / `90,746 B` GNU `<= 105,000 B`, Contrast `149/149`, ESLint `0` / `tsc 0` / Prettier `0`)
  - **M3-Docs (Bilingual Docs, Config Sync & Linters)**: **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, and `git diff --check` all exit `0`)
  - **M3-E2E & Final Gate 1 (`.\check.ps1`, `./check.sh`, Docker E2E `44/44`)**: **PASS** (`.\check.ps1`: `26/26 PASS` in `27m34s` | `./check.sh`: `26/26 PASS` in `27m25s` | Docker E2E `:00`: `44/44` suites, `443` cases, `4,016` assertions, `24,263` lines, `75.54s`)
  - **Final Gate 2 (Cold-Start `Reviewer` & Empirical `Challenger`)**: **PASS** (Reviewer `2e275196` & Challenger `389f4d78`: `0 defects`)
  - **Host `/browser` Verification**: **`HOST-VERIFIED PASS (2 Batches: ed0811e0, d836d0b1)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## 1. Backend, Flyway (`V69`/`V70`), Rule 13/14 & Real LSP (M1 + Final Gate 1) — PASS

- **Flyway (`V69` / `V70`) & Conflict Resolution**:
  - Deleted colliding legacy migrations `V33__internship_placements.sql` and `V34__dev_internship_placement_seed.sql`.
  - Created `V69__internship_placements.sql` (`28` prod migrations total: adds `jobs.type`, `jobs.preferred_batch`, `jobs.duration_weeks`, `chk_jobs_type`, `chk_jobs_duration_weeks`, `idx_jobs_type_status`, and `internship_placements` with `chk_internship_placements_status`, `idx_internship_placements_{job,user,batch}_status`, `uq_internship_placements_active_application`, `uq_internship_placements_active_user_batch`, zero cross-module FKs) and `V70__dev_internship_placement_seed.sql` (`52` dev migrations total: `job 13..14` on `company_id = 1`, `application 8..9` on `candidate3`, `internship_placement 1`, preserving `candidate1 = 7`, `candidate2 = 0`, `application_cv_snapshots = 7`, `internships = 1`, `internship_tasks = 0`, `users = 9`, `hr1` `must_change_password = TRUE`, `hr2` `[2, 8, 12]`).
  - Resolved `UU` conflicts on `RoutePolicyRegistry.java` (registered `GET /api/v1/companies/me/interns` before `/api/v1/companies/{id}` plus `3` `STAFF` `TT-02` endpoints), `JobRepository.java` (kept `origin/develop` `PublicJobService` queries + added `findByTypeAndStatusOrderByCreatedAtDescIdDesc`), and `ApplicationRepository.java` (removed illegal cross-module `countHiredApplicationsWaitingPlacement` JPQL join; added intra-module `findByJobIdAndUserIdAndStatus` & `findByJobIdInAndStatus`).
  - Implemented `InternshipPlacementTxService` (`Propagation.NOT_SUPPORTED` in `InternshipPlacementServiceImpl#createPlacement` with striped `ReentrantLock[256]` per `applicationId`, `ExternalApiClient#postPmBatchMember` outside TX with `401 -> 503`, `409` eligibility/duplicate guards, and `@EntityGraph(attributePaths = "tasks")` `O(1)` queries).
- **Measured Final Gate 1 Backend Results**:
  - Maven suite (`.\mvnw.cmd spotless:check clean test-compile spotbugs:check test`): **`160` `*Test.java` classes, `1,939/1,939` Surefire tests PASS** (`18m27s`), including `InternshipPlacementServiceTest`, `InternshipPlacementControllerIntegrationTest`, and `InternshipPlacementMigrationIntegrationTest`.
  - Spotless AOSP: **PASS** (`760/760` Java files clean, `0` violations).
  - Java Compiler (`-Xlint:all -Werror`): **PASS** (`597` main + `163` test files, `0` warnings).
  - SpotBugs (`Max`/`Medium`): **PASS** (`0/0`).
  - SQLFluff (`V69__internship_placements.sql`): **PASS** (`0` errors).
  - Hibernate `Statistics` (`InternshipPlacementControllerIntegrationTest`): **PASS** (`<= 5` prepared statements for `getInternshipDemands`, `<= 6` prepared statements across `>= 22` placed interns with tasks for `getCompanyInterns` — zero N+1).
  - Real Language Servers (`26` `TT-02` Java files): `redhat.java` JDT.LS `1.59.0` (**`0/0`**) and `vmware.vscode-spring-boot` `2.5.0` (**`0/0`**), with `0` Eclipse workspace debris.
  - OpenAPI (`OpenApiCoverageIntegrationTest`): **`115` paths / `133` operations** on `/api/api-docs` + **`4/4`** on `/api/api-docs/public-jobs`.

---

## 2. Frontend Direction A & CSS Budget (M2 + Final Gate 1) — PASS

- **Direction A Implementation & Conflict Resolution**:
  - Resolved all 6 frontend `UU` conflicts taking `origin/develop` `DG-03` (`BadgeStrip.tsx`, `SkillProfilePage.tsx`) + `UT-04/06/07` (`App.tsx`, `routePolicies.ts`, `roleUtils.test.ts`, `SharedAppLayout.test.tsx`), bringing `PROTECTED_ROUTE_POLICIES` to **`38` protected routes** (`/hr/interns`, `/staff/internship-placements`).
  - Deleted `frontend/src/features/internship/styles/internshipPlacement.css`; updated `features/internship/index.ts` barrel and removed deep re-exports from `features/index.ts`.
  - Rebuilt `StaffInternshipPlacementsPage.tsx` and `CompanyInternsPage.tsx` on 100% existing `.rj-*` primitives (`components.css` + `identity.css`), `<Select />`, `<EmptyState />`, `<ErrorState />` (initial load only), `.rj-alert-success`/`.rj-alert-danger` (inline form errors), `<ListSkeleton />`, portaled `.rj-dialog` Cancel modal (`dialogFocusUtils` + `useScrollLock`), `formatDisplayDate`, and multi-page `HIRED` candidate fetching (`size: 100`, filtered by `!placedApplicationIds.has(app.id)`).
- **Measured Final Gate 1 Frontend Results**:
  - Vitest (`3` consecutive runs): **`86/86` test files, `1,047/1,047` tests x3 PASS (`0` `act()` warnings; `31.35s / 30.65s / 30.31s`)**, including `CompanyInternsPage.test.tsx` and `StaffInternshipPlacementsPage.test.tsx`.
  - Production CSS (`dist/assets/index-*.css`, `208,509 B` raw): **`31,738 B`** Node `zlib -9` / **`31,601 B`** GNU `gzip -9` (`<= 31,744 B` ceiling, **PASS**).
  - Entry JS (`dist/assets/index-*.js`, `307,315 B` raw): **`90,913 B`** Node `zlib -9` / **`90,746 B`** GNU `gzip -9` (`<= 105,000 B` ceiling, **PASS**).
  - `node scripts/compute-contrast.mjs`: **`149/149` pairs PASS**.
  - ESLint (`0`) / TypeScript `tsc` (`0`) / Prettier (**PASS**).

---

## 3. Docs, Config Sync & Linters (M3-Docs) — PASS

- Executed from repository root (`rikkei-jobs`):
  - `node scripts/sync-agent-config.mjs --check`: **PASS** (exit `0`).
  - `node scripts/validate-agent-config.mjs`: **PASS** (`Checks 1..10` green, exit `0`).
  - `node scripts/check-version-drift.mjs`: **PASS** (exit `0`).
  - `npx --yes "markdownlint-cli2@0.24.0" "**/*.md" "!**/node_modules/**" "!backend/target/**" "!frontend/dist/**" "!**/.agents/**"`: **PASS** (`0` issues, exit `0`).
  - `npx --yes --package "cspell@10.4.1" --package "@cspell/dict-vi-vn@3.0.7" cspell --no-progress "**/*.{ts,tsx,java,md,yml,yaml,mjs}"`: **PASS** (`0` issues, exit `0`).

---

## 4. Final Gate 1 (`check.ps1`, `check.sh`, Docker E2E `44/44`) — PASS

- **Quality Gate Runners (`Final Gate 1`)**:
  - `.\check.ps1`: **`26/26 PASS`** (`27m34s`, exit `0`).
  - `./check.sh`: **`26/26 PASS`** (`27m25s`, exit `0`).
- **Opaque-Box Docker E2E (`M3-E2E` + Final Gate 1, `:00` stack)**: **`44/44` suites PASS, `443` test cases, `4,016` assertions, `24,263` lines (`75.54s`)** (`TC-T1-UT01-15` skipped awaiting Phase 2 `CvPort` adapter):
  - `e2e/tier1-features/test_internship_placements.test.mjs`: **`7/7` cases (`TC-T1-TT02-01..07`), `108` assertions (`5,698ms`) PASS**.
  - `e2e/tier1-features/test_openapi_docs.test.mjs`: **`6/6` cases, `212` assertions (`824ms`) PASS** (`115` paths / `133` operations + `4/4` `public-jobs`).
  - `mock/data.json`: verified clean (`0` leftover test mutations).

---

## 5. Final Gate 2 (`Reviewer`, `Challenger`) & Host `/browser` — PASS

- **Final Gate 2 (`5bc27a31` -> `2e275196` / `389f4d78`)**:
  - Cold-Start `Reviewer` (`2e275196`): **PASS (`0 defects`)**.
  - Empirical `Challenger` (`389f4d78`): **PASS (`0 defects`)**.
- **Host `/browser` Verification (`HOST-VERIFIED PASS`, `2` Batches: `ed0811e0`, `d836d0b1`)**:
  - **Global Telemetry**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`** across both batches on live Docker Compose stack (`http://127.0.0.1:3000`).
  - **Batch 1 (`ed0811e0`)**: Unauthenticated `/staff/internship-placements` & `/hr/interns` redirected cleanly to `/login`; `staff1` rendered Direction A (`1` `<main>`, `0` emoji, full Vietnamese); inspected `job 14` & `job 13`, re-clicked `job 13` preserving candidate list; submitted `IOC-NONEXISTENT-999 -> 404` showing inline `.rj-alert-danger` without hiding the form; submitted `IOC-JB-2026-12 -> 201` showing `.rj-alert-success` persisting across reload & re-login; tested `.rj-dialog` `Escape` restoring focus to `"Hủy ghép"` button, then confirmed cancellation -> `200` + focus moved to `.rj-alert-success`; `hr2` `/hr/interns` returned `200 []` rendering Direction A `<EmptyState>` (`0` Company 1 leakage); `hr1` redirected cleanly to `/change-password`.
  - **Batch 2 (`d836d0b1`)**: `staff1` & `hr2` **`16/16` responsive/non-overlap matrix** (`320..1920` + `640x450` at `200%` zoom, Light/Dark: `0` horizontal overflow, `0` overlap) + **`4/4` Mobile Cancel Dialog** (`320`/`375`, `withinVp=true`, `Escape`); cross-role regression checks (`staff1` `/staff/board`, `/staff/profile-reviews`; `hr2` `/hr/board`, `/hr/applications/1`, `/hr/interviews`; `candidate1` `/candidate/skills` + `BadgeStrip`, `/candidate/offers`, `/candidate/learning`); Swagger UI `/api/docs` verified all `4` `TT-02` endpoints and `115/133` + `4/4`.
