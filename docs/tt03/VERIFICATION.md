# TT-03 (`T023AB8`) Verification Evidence

- **Branch**: `feature/t023ab8-tt-03` (merged with `origin/develop` `1d5ce85`, uncommitted)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status Summary**:
  - **M1 & Final Gate 1 (Backend, Flyway `V72`, Rule 13/14, Real LSP & Tests)**: **PASS** (`1,949/1,949` Maven Surefire tests PASS, Spotless `767/767` clean, `-Xlint:all -Werror` `0` warnings, SpotBugs `0/0`, SQLFluff `0`, Real `redhat.java` `1.59.0` & `vmware.vscode-spring-boot` `2.5.0` `0/0` across `24` `TT-03` Java files with `0` Eclipse debris, OpenAPI `117` paths / `135` ops + `4/4` `public-jobs`)
  - **M2 & Final Gate 1 (Frontend Direction A & CSS Budget)**: **PASS** (`89/89` files / `1,062/1,062` Vitest tests x3 `0 act()` in `29.40s / 28.97s / 28.64s`, `npm run build` `236` modules in `311ms`, CSS `dist/assets/index-*.css` `207,789 B` raw / `31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`, Entry JS `dist/assets/index-*.js` `307,526 B` raw / `90,973 B` Node / `90,803 B` GNU `<= 105,000 B`, Contrast `149/149`, ESLint `0` / `tsc 0` / Prettier `0`)
  - **M3-Docs (Bilingual Docs, Config Sync & Linters)**: **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `check-gate-sync.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` all exit `0`)
  - **M3-E2E & Final Gate 1 (`.\check.ps1`, `./check.sh`, Docker E2E `45/45`)**: **PASS** (`.\check.ps1`: `26/26 PASS` in `22m5s` | `./check.sh` via Git Bash without `MSYS_NO_PATHCONV`: `26/26 PASS` in `16m47s` | Docker E2E: `45/45` suites, `449` cases, `4,124` assertions, `24,823` lines, `79.61s`, `mock/data.json` clean, `docker compose down -v` -> `0/0/0` `rikkei*`)
  - **Final Gate 2 (Cold-Start `Reviewer` & Empirical `Challenger`)**: **PASS** (`Reviewer` `dc8d32da` `0` defects; `Challenger` `4c15a6d9` found `DEFECT-01` -> fixed + regression test by `M1` `9013dfda` -> re-verified by both `Reviewer` & `Challenger` with **`0` defects**)
  - **Host `/browser` Verification**: **`HOST-VERIFIED PASS (3 Batches: 7bad1b91, 1141ba08, b74fb7c2)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## 1. Backend, Flyway (`V72`), Rule 13/14 & Real LSP (M1 + Final Gate 1) — PASS

- **Flyway (`V72`) & Conflict Resolution**:
  - Added `V72__dev_tt03_internship_detail_seed.sql` (`53` dev migrations total; `0` new prod migrations, keeping `V1..V70` immutable at `28` prod): seeds `3` accepted tasks for `candidate1` (`internship_id = 1`, `IOC-JB-2026-09`) matching `mock/data.json`, plus in-progress `internship_id = 2` (`final_score = NULL`, `mentor_email = 'mentor-ioc@rikkei.edu.vn'`) and `3` accepted tasks across `2` weeks (`12/10`: `2`, `19/10`: `1`) for `candidate3`, preserving `users = 9`, `evaluations = 3` (`DRAFT` excluded), `candidate2 = 0` internships, `hr1` `must_change_password = TRUE`, and `hr2` `0` interns.
  - Resolved `UU` conflicts on `CompanyInternshipController.java`, `InternshipRepository.java` (with `@EntityGraph(attributePaths = "tasks")` on `findByIdAndUserId` and `findAllByUserIdInAndBatchIdIn`), `InternshipTaskRepository.java`, and `InternshipPlacementService.java` / `InternshipPlacementServiceImpl.java` (Rule 14 `JobQueryService`, `IdentityPublicService`, `EvaluationPublicService`, zero `JobRepository` or `EvaluationRepository` imports, `O(1)` `<= 6` SQL statements).
  - Implemented `GET /api/v1/profiles/{userId}/internships/{id}` (`CANDIDATE` owner or `HR` on public profiles only, passing full `allUserBatchIds` post-`DEFECT-01` fix `9013dfda`), `GET /api/v1/companies/me/interns/{userId}` (`HR` only, registered before `/api/v1/companies/{id}` in `RoutePolicyRegistry`, `hr2` on Company 1 intern -> `404 NOT_FOUND`), and sanitized `PublicProfileResponse.InternshipItem` (`mentorDisplay`, zero `"email"` JSON keys or `@` addresses).
  - Updated all `14` backend dev migration count assertions (`52 -> 53`) and `OpenApiCoverageIntegrationTest` (`115/133 -> 117/135`, `public-jobs` preserved at `4/4`).
- **Measured Final Gate 1 Backend Results**:
  - Maven suite (`./mvnw test` inside `./check.sh` & `.\check.ps1`): **`1,949/1,949` Surefire tests PASS** (`Tests run: 1949, Failures: 0, Errors: 0, Skipped: 0`, including `DEFECT-01` multi-batch regression test).
  - Spotless AOSP: **PASS** (`767/767` Java files clean, `0` violations).
  - Java Compiler (`-Xlint:all -Werror`): **PASS** (`0` warnings).
  - SpotBugs (`Max`/`Medium`): **PASS** (`0/0`).
  - SQLFluff (`V72` & all migrations): **PASS** (`0` errors).
  - Real Language Servers (`24` `TT-03` Java files, including `InternshipServiceImpl.java` post-`DEFECT-01`): `redhat.java` `1.59.0` (**`0/0`**) and `vmware.vscode-spring-boot` `2.5.0` (**`0/0`**), with `0` Eclipse workspace debris.
  - OpenAPI (`OpenApiCoverageIntegrationTest`): **`117` paths / `135` operations** on `/api/api-docs` + **`4/4`** on `/api/api-docs/public-jobs`.

---

## 2. Frontend Direction A & CSS Budget (M2 + Final Gate 1) — PASS

- **Direction A Implementation & Conflict Resolution**:
  - Resolved all `10` frontend conflicts against `origin/develop`: kept `internshipPlacement.css` deleted, updated `App.tsx`, `routePolicies.ts` (`39` protected routes including `/hr/interns/:userId`), `SharedAppLayout.tsx` (active highlight for `/hr/interns/`), `roleUtils.test.ts`, `internshipPlacementApi.ts`, `CandidateInternships.tsx`, `InternshipCard.tsx`, `features/internship/index.ts`, `CompanyInternsPage.tsx`, `ApplicationDetailPage.tsx`, `SkillProfilePage.tsx`, and `CandidateProfilePage.tsx`.
  - Built `CompanyInternDetailPage.tsx`, `InternshipDetailPanel.tsx` (`InternshipDetailContent`), and `WeeklyTasksChart.tsx` (responsive inline `<svg>` using `--rj-*` tokens) and extended `PublicProfilePage.tsx` with `"Thực tập IOC"` cards (`"Đã xác thực từ lms-pm"`, `"Đang thực tập"` when `finalScore == null`, expandable task list, chart, and sanitized mentor display).
- **Measured Final Gate 1 Frontend Results**:
  - Vitest (`3` consecutive runs in `frontend/`): **`89/89` test files, `1,062/1,062` tests x3 PASS (`0` `act()` warnings; `29.40s / 28.97s / 28.64s`)**.
  - Production Build (`npm run build`): `236` modules transformed, built in `311ms`, exit `0`.
  - Production CSS (`dist/assets/index-*.css`, `207,789 B` raw): **`31,692 B`** Node `zlib -9` / **`31,557 B`** GNU `gzip -9` (`<= 31,744 B` ceiling, **PASS**).
  - Entry JS (`dist/assets/index-*.js`, `307,526 B` raw): **`90,973 B`** Node `zlib -9` / **`90,803 B`** GNU `gzip -9` (`<= 105,000 B` ceiling, **PASS**).
  - `node scripts/compute-contrast.mjs`: **`149/149` pairs PASS** (`0` violations).
  - ESLint (`0`) / TypeScript `tsc` (`0`) / Prettier (**PASS**).

---

## 3. Docs, Config Sync & Linters (M3-Docs) — PASS

- Executed from repository root (`rikkei-jobs`):
  - `node scripts/sync-agent-config.mjs --check`: **PASS** (`175` files synced, exit `0`).
  - `node scripts/validate-agent-config.mjs`: **PASS** (`Checks 1..10` green, exit `0`).
  - `node scripts/check-version-drift.mjs`: **PASS** (exit `0`).
  - `node scripts/check-gate-sync.mjs`: **PASS** (`29` definitions / `26` active / `23` CI / `25` Docker CI, exit `0`).
  - `npx --yes "markdownlint-cli2@0.24.0" "**/*.md" "#**/node_modules/**" "#backend/target/**" "#frontend/dist/**" "#**/.agents/**"`: **PASS** (`0` issues, exit `0`).
  - `npx --yes --package "cspell@10.4.1" --package "@cspell/dict-vi-vn@3.0.7" cspell --no-progress "**/*.{md,java,ts,tsx,js,mjs,sql,yml,json,jsonc}"`: **PASS** (`1,426` files, `0` issues, exit `0`).
  - `git diff --check`: **PASS** (`exit 0`).

---

## 4. Final Gate 1 (`check.ps1`, `check.sh`, Docker E2E `45/45`) — PASS

- **Quality Gate Runners (`Final Gate 1`)**:
  - `.\check.ps1`: **`26/26 PASS`** (`22m5s`, exit `0`).
  - `./check.sh` (Git Bash, without `MSYS_NO_PATHCONV`): **`26/26 PASS`** (`16m47s`, exit `0`).
- **Opaque-Box Docker Compose E2E (`45/45` Suites, exit `0`)**:
  - Full run: **`45/45` suites PASS, `449` cases, `4,124` assertions, `24,823` lines, `79.61s`** (`ALL E2E TEST SUITES PASSED CLEANLY!`).
  - Includes `e2e/tier1-features/test_internship_detail.test.mjs` (`TC-T1-TT03-01..06`) and `e2e/tier1-features/test_openapi_docs.test.mjs` (`117/135` + `4/4`).
  - `mock/data.json`: `git diff -- mock/data.json` empty (verified clean).
  - Teardown: `docker compose down -v` -> **`0` `rikkei*` containers, `0` `rikkei*` volumes**.

---

## 5. Final Gate 2 (`Reviewer`, `Challenger`) & Host `/browser` — PASS

- **Final Gate 2**:
  - Cold-Start `Reviewer` (`dc8d32da`): **PASS (`0 defects`)**.
  - Empirical `Challenger` (`4c15a6d9`): reported `DEFECT-01` (multi-batch `allUserBatchIds` passed in `InternshipServiceImpl`), fixed + regression test added by `M1` (`9013dfda`), re-verified by both `Reviewer` & `Challenger` -> **PASS (`0 defects`)**.
- **Host `/browser` Verification (`HOST-VERIFIED PASS`, `3` Batches: `7bad1b91`, `1141ba08`, `b74fb7c2`)**:
  - **Global Telemetry**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`** across all 3 batches on live Docker Compose stack.
  - **Batch 1 (`7bad1b91`)**: Unauthenticated `/candidate/internships` & `/hr/interns/3` redirected cleanly to `/login`; `candidate1` rendered Direction A across `/candidate/profile`, `/candidate/skills`, and `/candidate/internships` (`"Thực tập IOC"`, `"Đã xác thực từ lms-pm"`, `8.50/10`, `3` tasks, SVG `3` weeks `21/09:1, 05/10:1, 19/10:1`, mentor `Phạm Quốc Dũng`, keyboard/Back-Forward/Reload **PASS**); `candidate3` displayed `"Đang thực tập"` with `3` tasks across `2` weeks (`12/10:2, 19/10:1`) and `0` `DRAFT` leak; `PRIVATE -> PUBLIC` flow verified (`hr2` `/hr/applications/1` showed calm private state before toggle, then public `/p/hs04-dev-cand1-backend-token-01` verified `hasAtSymbol: false` & `hr2` `/hr/applications/1` displayed card + `3` tasks + chart).
  - **Batch 2 (`1141ba08`)**: `hr2` `/hr/interns/3 -> 404` (`0` Company 1 leak); `/p/hs04-dev-cand1-backend-token-01` passed **`8/8` viewports** (`320..1920` + `640x450`) with `0` horizontal overflow and `0` overlap.
  - **Batch 2b (`b74fb7c2`)**: Company 1 temporary HR provisioned via Mailpit (preserving `hr1@rikkeijobs.test`); `/hr/interns` linked `"Lê Minh Châu" -> /hr/interns/3` with `"Đang thực tập"`; `/hr/interns/3` showed nav `aria-current="page"`, SVG chart (`12/10:2, 19/10:1`), `3` tasks, `8.50/10`, `"Đang thực tập"`, `0` `DRAFT` leak; **`16/16` Light/Dark responsive matrix** on `/hr/interns/3` + **`4/4` mobile `/hr/interns`** with `0` overflow/overlap; Swagger UI `/api/docs` verified OpenAPI `117/135` + `4/4`.
  - **Non-blocking observations**: `/p/{token}` public page is Light-only; `/staff/companies` shows `"Sắp ra mắt"` (part of `DN-07`).
