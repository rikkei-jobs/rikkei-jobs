# HS-05 (`T022E95`) Verification Evidence

- **Branch**: `feature/t022e95-profile-visibility` (`HEAD = 1e1ab28`, merged with `develop` `MERGE_HEAD = 965efed`)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status**: **ALL GATES PASS** — Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`, Fresh Docker E2E `53.13s`), Gate 2 (Cold-Start Reviewer `PASS`, Empirical Challenger working tree `100% PASS`), Real Language Servers (`0` diagnostics), and Antigravity Built-in `/browser` Verification (Batch 1 + Batch 2 `ALL PASS`); Docker cleaned up (`0/0/0`).

---

## 1. Gate 1 — Full Local Quality Gates (`.\check.ps1` & `./check.sh`)

- `.\check.ps1` (Windows PowerShell): **PASS (`26/26 PASS`)**, `exit 0` in **`15m20s`**.
- `./check.sh` (Linux/Git Bash): **PASS (`26/26 PASS`)**, `exit 0` in **`14m58s`**.
- `node scripts/check-gate-sync.mjs`: **PASS** (`29` unique definitions: `26` active runtime gates + `3` missing-file fallbacks, `23` CI checks, `25` Docker CI harness gates).
- `node scripts/check-version-drift.mjs`: **PASS** (`32/32` monitored manifest versions match `docs/03-version-table.md` across English and Vietnamese sections).
- `node scripts/sync-agent-config.mjs --check`: **PASS** (`175/175` mirror files synchronized, zero drift).
- `node scripts/validate-agent-config.mjs`: **PASS** (`10/10` checks GREEN, `223` canonical & mirror artifacts, `267` markdown files scanned).
- `npx --yes markdownlint-cli2@0.24.0 "**/*.md" "#**/node_modules/**" "#**/target/**" "#**/dist/**" "#**/.agents/**"`: **PASS** (`0` issues).
- `npx --yes --package cspell@10.4.1 --package @cspell/dict-vi-vn@3.0.7 cspell "**/*.{md,java,ts,tsx,js,mjs,sql,yml,json,jsonc}"`: **PASS** (`0` issues).

---

## 2. Backend, Flyway (`V49`/`V50`), Merge Resolution & Real LSP

- **Flyway Migration Renumber (`V35/V36 -> V49/V50`)**:
  - Empirical upgrade testing from `origin/develop` (`V1..V34` + `DG-02` `V47`/`V48`, `outOfOrder=false`) triggered `FlywayValidateException` when applying lower-numbered migrations (`V35/V36`) after `V47`/`V48`.
  - Without touching any existing migration on `develop`, HS-05 migrations were renumbered to `V49__profile_visibility_hs05.sql` (prod) and `V50__dev_profile_visibility_seed.sql` (dev), and clean sequential upgrades were proven in both `prod` (`17 -> 18`) and `dev` (`30 -> 32`) via `ProfileVisibilityIntegrationTest.upgradeFromDevelopBaselineAppliesV49AndV50InOrder` (`HS-06` PR `#41` will renumber above `V50` after `#32` merges).
- **Full Backend Maven Suite (`.\mvnw.cmd spotless:check`, `spotbugs:check`, `clean test`)**:
  - Surefire reports (`backend/target/surefire-reports/TEST-*.xml`, `128` test classes): **`1,633` tests run, `0` failures, `0` errors, `0` skipped** (`BUILD SUCCESS`).
  - Targeted HS-05 suites verified in Surefire XMLs:
    - `ProfileVisibilityServiceTest`: `30` tests, `0` failures, `0` errors, `0` skipped.
    - `ProfileVisibilityIntegrationTest`: `11` tests, `0` failures, `0` errors, `0` skipped (real PostgreSQL Testcontainers + JWT + HR `404`/`200` isolation across `/skills`, `/evaluations`, `/portfolio`, `/internships`, `/files/{id}` + `cv-snapshot` continuity + zero PII leakage + optimistic locking rollback + `upgradeFromDevelopBaselineAppliesV49AndV50InOrder`).
  - Merge-reconciled & migration count suites (`18` prod / `32` dev across `V1..V50`, `77` OpenAPI paths / `88` operations): `AiGovernanceIntegrationTest`, `DefaultProfileIntegrationTest`, `ProfileSeparationIntegrationTest`, `OpenApiCoverageIntegrationTest`, `SecurityHardeningIntegrationTest`, `CompanyMigrationIntegrationTest`, `InternshipMigrationIntegrationTest`, `RecruitmentMigrationIntegrationTest`, `SelfAssessmentMigrationIntegrationTest` — all **PASS**.
- **Static Analysis, SQL Lint & Real LSP**:
  - `spotless:check`: **`564` files clean** (`0` violations, `PASS`).
  - `spotbugs:check`: **`0` violations** (`PASS`).
  - `sqlfluff/sqlfluff:4.5.0 lint backend/src/main/resources/db/migration`: **`0` errors** (`PASS`, including `V49` index `idx_candidate_profiles_visibility_updated_at` and `V50` per-row idempotent guard).
  - Real Language Servers (`redhat.java` JDT.LS & `vmware.vscode-spring-boot` SpringBoot.LS): **`0` diagnostics** on HS-05 files (`@Repository` removed from `ProfileReviewRepository`, `PropertyPath.of(...)` typed lambdas in `ProfileReviewPagination`).

---

## 3. Frontend, `inFlightRef` Fix, Direction A, A11y & Bundle Budgets

- **Formatting, Lint & Typecheck (`frontend/`)**:
  - `npx --prefix frontend prettier --check` (all HS-05 candidate source & test files): **`0` issues** (`PASS`).
  - `npm run lint --prefix frontend`: **`0` errors** (`PASS`).
  - `npm run typecheck --prefix frontend`: **`0` errors** (`PASS`).
- **Unit, Concurrency & Integration Tests**:
  - `npm run test --prefix frontend` (**3 consecutive runs**): **PASS (3/3)** — **`918/918` tests passed across `73` test files** (`0` `act()` warnings, `0` console errors), including synchronized 4-state badges + `"Đang kiểm tra..."` neutral state on `CandidateProfilePage`, `CandidateProfilePage.test.tsx` async race fix, synchronous `inFlightRef` double-click guard in `ProfileVisibilitySection.tsx` + `3` regression tests (Publish, Withdraw, and history pagination), focus restoration (`statusBannerRef`), `AbortController` + sequence guard, and empty-page `"Về trang 1"` recovery.
  - `rolldown + jsdom` real-bundle double-click probe (`inFlightRef`): **PASS** (`1` API call emitted under synchronous rapid double-click).
- **Production Bundle & Contrast Budgets**:
  - `npm run build --prefix frontend`: **PASS** — CSS `gzip -9` = **`31,413 B`** (`<= 31,744 B` budget, `331 B` headroom); Entry JS `gzip -9` = **`89,532 B`** (`<= 105 kB` budget).
  - `node scripts/compute-contrast.mjs`: **PASS** (`149/149` color pairs passed, `0` violations).

---

## 4. Fresh Docker Stack E2E (`:00` Single-Window) & Teardown

- **Fresh Stack Build & Health**: `down -v` + `APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait` -> `5/5` containers Healthy (`db`, `mock`, `mailpit`, `backend`, `frontend`).
- **Opaque-Box E2E (`node e2e/run-all.mjs`, started at `:00`)**:
  - **PASS**: **`34/34` suites**, **`379` test cases**, **`2,781` assertions**, `0` failures in **`53.13s`** (`< 55s` single rate-limit window; `TC-T1-UT01-15` skipped awaiting HS-04).
  - Includes `e2e/tier1-features/test_openapi_docs.test.mjs` (`77` paths / `88` operations + `3/3` `public-jobs`) and `e2e/tier1-features/test_profile_visibility.test.mjs` (`TC-T1-HS05-01..04`, `V50` seed preservation `candidate1=PRIVATE`, `candidate2=PUBLIC`, `candidate3=REJECTED`).
- **Docker Cleanup**: `docker compose -p rikkei-jobs --env-file .env.example down -v` verified **`0/0/0`** remaining containers, volumes, and networks.

---

## 5. Gate 2 — Independent Reviewer & Empirical Challenger

- **Gate 2 Cold-Start Reviewer**: **PASS** (full diff review against `SPEC.md`, 16 enterprise rules, module boundaries, Two-Key Door invariants, `V49/V50` Flyway sequencing, Direction A tokens, and OpenAPI parity; noted `e2e/README.md` `"V36 -> V50"` wording which was fixed in M4-Final-Docs).
- **Gate 2 Empirical Challenger**: **PASS** (working tree **`100% PASS`** across adversarial concurrency, Flyway upgrade probes, `inFlightRef` real-bundle probe, and boundary verification).

---

## 6. Live Antigravity Built-in `/browser` Verification (Batch 1 + Batch 2)

Executed against live clean stack (`http://127.0.0.1:3000`, `5/5` Healthy) across Light & Dark themes, keyboard-only navigation, `200%` zoom, and `7` viewport widths (`320px..1920px`):

- **Runtime Hygiene**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`**.
- **Batch 1 & Batch 2 Journeys — ALL PASS**:
  - **`candidate1` (`PRIVATE -> PENDING`)**: Keyboard-only consent toggle, double-click Publish produced exactly `1` `profile_reviews` row, intentional focus restored to status banner, clean layout across `7` widths (`320..1920`) and `200%` zoom in Light & Dark modes, synchronized badge/HR visibility state on `CandidateProfilePage`.
  - **`candidate3` (`REJECTED -> PENDING`)**: Rejection warning alert displayed `lastRejectionReason` (`"Mô tả dự án còn sơ sài, vui lòng bổ sung vai trò và kết quả cụ thể."`), resubmit with consent transitioned cleanly to `PENDING`.
  - **`candidate2` (`PUBLIC -> PRIVATE`)**: Immediate withdraw transitioned to `PRIVATE`, enforcing immediate **`404 NOT_FOUND`** on HR profile read paths without affecting legitimate applications.
  - **`hr2` (`HR` isolation & `UT-01`/`UT-02`/`DG-02`)**: **`200`** when target candidate is `PUBLIC` (zero `email`/`phone` PII), **`404`** when `PENDING`/`PRIVATE`/`REJECTED`, **`200`** preserved on legitimate application `cv-snapshot`, and **`403`** on `DG-02` candidate-only routes.
  - **`staff1` (`STAFF` review API boundaries)**: Approve on `PRIVATE` -> **`409`**, reject with blank reason -> **`400`**, reject with reason -> **`200`**, approve `PENDING` -> **`200`**.
  - **Regression & OpenAPI**: `/candidate/skills` and `/candidate/portfolio` rendered cleanly with zero regressions; `/api/docs` Swagger UI rendered **`77` paths / `88` operations** (`+3/3` `public-jobs`).
