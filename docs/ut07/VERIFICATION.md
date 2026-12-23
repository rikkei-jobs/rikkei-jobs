# UT-07 (`T02364F`) Verification Evidence

- **Branch**: `feature/UT-07-offer-onboarding` (merged with `origin/develop` `6874c88`, uncommitted)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status Summary**:
  - **M1 (Backend, Flyway `V63`/`V64` & Tests)**: **PASS** (`152` classes / `1,856/1,856` tests, Spotless `705` clean, SpotBugs `0/0`, `-Xlint:all -Werror` `0` warnings, SQLFluff `0`, Real JDT.LS `22/0/0` & SpringBoot.LS `9/0/0`)
  - **M2 (Frontend Direction A & CSS Budget)**: **PASS** (`82` files / `1,012/1,012` tests x3 `0 act()`, CSS `gzip -9 = 31,737 B <= 31,744 B`, Entry JS `gzip -9 = 90,343 B <= 105,000 B`, Contrast `149/149`)
  - **M3-E2E (Opaque-Box Docker E2E)**: **PASS** (`41/41` suites, `422` test cases, `3,617` assertions, `73.01s`; including `test_offer_onboarding.test.mjs` `9/9` / `148` assertions)
  - **M3-Docs (Bilingual Docs, Dictionary & Agent Config Sync)**: **PASS** (all static doc/config linters `0` errors)
  - **Final Gate 1 (`.\check.ps1`, `./check.sh`)**: **PASS** (`26/26 PASS` on both Windows PowerShell and Bash runners)
  - **Final Gate 2 (Cold-Start Reviewer & Empirical Challenger)**: **PASS** (`0 HIGH / 0 MED / 0 LOW`)
  - **Host `/browser` Verification**: **`HOST-VERIFIED PASS (3 Batches: 2c585fe9, bbd88847, c2f17580)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## 1. Backend, Flyway (`V63`/`V64`), Rule 13/14 & Real LSP (M1 + Final Gate 1) — PASS

- **Flyway (`V63` / `V64`) & Migration Updates**:
  - Added `V63__offers_and_employment_records.sql` (`25` prod migrations, intra-module FKs to `applications` only, zero cross-module FKs) and `V64__dev_offers_and_employment_seed.sql` (`46` dev migrations, attaching `offers` `1..2` & `employment_records` `1` to existing `V22` applications `4` & `5` without mutating `applications` `7` or `interview_rounds` `6`).
  - Updated all `14` pre-existing migration integration test suites (`24 -> 25` prod / `44 -> 46` dev) and added `OfferMigrationIntegrationTest` (clean prod/dev, upgrade from `V61`/`V62`, direct SQL idempotency, constraint & index verification).
- **Hardening & Quality Fixes (including Gate 2 Remediation)**:
  - Enforced canonical AB-BA lock order (`Application` then `Offer`) across `OfferServiceImpl` (`sendOffer`, `acceptMyOffer`, `declineMyOffer`, `confirmOnboard`) and `OfferExpirationTxService` (`Propagation.REQUIRES_NEW` avoiding proxy self-invocation).
  - Replaced JPA entity load with `OfferRepository#findApplicationIdById` scalar projection before acquiring `Application -> Offer` pessimistic locks, eliminating JPA 1st-level cache race conditions.
  - Shared `OfferMapper.toOfferResponse(..., OffsetDateTime.now(clock))` across `OfferServiceImpl` and `RecruitmentProcessServiceImpl` for consistent read-time `EXPIRED` status without mutating DB on `GET`.
  - Registered `7` UT-07 routes in `RoutePolicyRegistry` Section `9b` (literal `/api/v1/me/offers` and `/api/v1/me/employment-records` before `/{id}`), removed `@Repository` from Spring Data repositories, registered `app.recruitment.offer-expiration-cron` & `app.recruitment.offer-expiration-zone` in `additional-spring-configuration-metadata.json`, and implemented `OfferNotificationListener` (`AFTER_COMMIT`, `@Async("notificationTaskExecutor")`, HTML escaping, zero PII logging).
- **Measured Final Gate 1 Backend Results**:
  - Maven suite (`.\backend\mvnw.cmd -f backend\pom.xml spotless:check clean test-compile spotbugs:check test`): **`Tests run: 1856, Failures: 0, Errors: 0, Skipped: 0`** across **`152` `*Test.java` classes** (`BUILD SUCCESS`, `OpenApiCoverageIntegrationTest` `104` paths / `121` ops + `4/4` `public-jobs`, `RbacEndpointPolicyCoverageIntegrationTest`).
  - Spotless AOSP: **PASS** (`705` files clean, `0` violations).
  - Java Compiler (`-Xlint:all -Werror`): **PASS** (`550` main + `155` test files, `0` warnings).
  - SpotBugs (`Max`/`Medium`): **PASS** (`BugInstance size is 0`, `Error size is 0`).
  - SQLFluff (`V63__offers_and_employment_records.sql`): **PASS** (`0` errors).
  - Real Language Servers: `redhat.java` JDT.LS (`1.59.0`, **`22` files, `0` errors, `0` warnings**) and `vmware.vscode-spring-boot` SpringBoot.LS (`2.5.0`, **`9` files, `0` errors, `0` warnings**).

---

## 2. Frontend Direction A, CSS Budget & Vitest (M2 + Final Gate 1) — PASS

- **Direction A Implementation & Gate 2 Remediation**:
  - Kept `frontend/src/features/recruitment/styles/recruitment.css` identical to `origin/develop` (`+0 B` added CSS) and removed legacy prototype pages (`CandidateApplicationsPage.tsx`, `HrApplicationsPage.tsx`).
  - Implemented `CandidateOffersPage.tsx` (`/candidate/offers`), `OfferCountdown.tsx` (`role="timer"`, handles already-overdue mount cleanly, single `onExpire` firing via ref guard), `OfferStatusBadge` (`ApplicationStatusBadge.tsx`, compact `<= 20`-char labels at `320/375px`), portaled `SendOfferModal.tsx` & `DeclineOfferModal.tsx` (`createPortal(..., document.body)`, `.rj-dialog`, `useScrollLock`, `dialogFocusUtils` focus trap/restore, fallback focus inside `DeclineOfferModal` + `expandedDetailById` sync, `409` refresh recovery), `HrOfferSection.tsx` (deduplicated `confirmOnboard` banner, integrated in `ApplicationDetailPage.tsx` with `reconcileModalsWithFreshDetail`), and `CandidateWorkExperienceSection.tsx` (in `CandidateProfilePage.tsx`, formatting dates via `formatDisplayDate`).
  - Registered `/candidate/offers` in `routePolicies.ts` (`32` protected routes), `roleMenuConfig.ts` (`"Offer"` in `CANDIDATE`), and `App.tsx`, plus `"Offer của tôi"` action link in `MyApplicationsPage.tsx`.
- **Measured Final Gate 1 Frontend Results**:
  - ESLint (`npm run lint --prefix frontend`): **PASS** (`0` errors).
  - TypeScript (`npm run typecheck --prefix frontend`): **PASS** (`0` errors).
  - Prettier (`npx --prefix frontend prettier --check` across `21` touched UT-07 FE files): **PASS**.
  - Vitest (`3` consecutive runs): **`82` test files, `1,012/1,012` tests PASS (`3/3` runs: `32.58s`, `32.41s`, `37.93s`, `0` `act()` warnings)**.
  - Production CSS `gzip -9` (`index-jxdI5BsX.css`, raw `209,687 B`): **`31,737 B`** (`<= 31,744 B` budget, **`+0 B`** vs `origin/develop`, **PASS**).
  - Entry JS `gzip -9` (`index-BD2bH9oV.js`, raw `304,377 B`): **`90,343 B`** (`<= 105,000 B` ceiling, **PASS**).
  - `node scripts/compute-contrast.mjs`: **`149/149` pairs PASS** (`0` violations).

---

## 3. Fresh Docker Stack E2E (`M3-E2E` + Final Gate 1) — PASS

- **Status**: **PASS** — Opaque-box Docker E2E (`node e2e/run-all.mjs` on clean Docker Compose stack started at `:00`):
  - **`41/41` suites PASS, `422` test cases, `3,617` assertions (`21,655` lines, `73.01s`)** (`TC-T1-UT01-15` skipped awaiting Phase 2 `CvPort` adapter).
  - Includes new `e2e/tier1-features/test_offer_onboarding.test.mjs` (**`9/9` cases / `148` assertions, `3397ms`** PASS: `TC-T1-UT07-01..09`) and updated `e2e/tier1-features/test_openapi_docs.test.mjs` (**`6` tests, `189` assertions, `843ms`**, verifying `104` paths / `121` operations + `4/4` `public-jobs`).

---

## 4. Final Quality Gate Runners (`.\check.ps1`, `./check.sh`), Final Gate 2 & Doc Sync (`M3-Docs`) — PASS

- **Gate Runners**:
  - `.\check.ps1`: **`26/26 PASS`** (exit `0`).
  - `./check.sh`: **`26/26 PASS`** (exit `0`).
- **Final Gate 2**:
  - Cold-Start Reviewer: **`PASS (0 HIGH / 0 MED / 0 LOW)`**.
  - Empirical Challenger: **`PASS (0 HIGH / 0 MED / 0 LOW)`**.
- **Doc & Config Sync (`M3-Docs-BrowserPass`)** executed from repository root (`rikkei-jobs`):

```text
node scripts/sync-agent-config.mjs --check    -> PASS: Verified 175 files across .claude, .gemini, and root entrypoints, exit 0
node scripts/validate-agent-config.mjs        -> Checks 1 through 10: ALL GREEN (223 canonical+mirror artifacts, 304 markdown files), exit 0
node scripts/check-gate-sync.mjs              -> [PASS] 29 unique gate definitions (26 active + 3 fallbacks), 23 CI checks, 25 Docker CI harness gates, exit 0
node scripts/check-version-drift.mjs        -> [PASS] All 34 monitored manifest versions match docs/03-version-table.md, exit 0
npx --yes "markdownlint-cli2@0.24.0" "**/*.md" "#**/node_modules/**" "#**/target/**" "#**/dist/**" "#**/.agents/**" -> Linting: 310 files, Summary: 0 issues in 0 files, exit 0
npx --yes --package "cspell@10.4.1" --package "@cspell/dict-vi-vn@3.0.7" cspell --no-progress "**/*.{md,java,ts,tsx,js,mjs,sql,yml,json,jsonc}" -> Files checked: 1313, Issues found: 0 in 0 files, exit 0
git diff --check -- docs agent-config .claude .gemini -> exit 0
```

---

## 5. Host `/browser` Verification — `HOST-VERIFIED PASS (3 Batches: 2c585fe9, bbd88847, c2f17580)`

- **Global Telemetry**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`** across all 3 batches on live Docker Compose stack (`http://127.0.0.1:3000`). Full details in [BROWSER_OBSERVATIONS.md](BROWSER_OBSERVATIONS.md):
  - **Batch 1 (`2c585fe9`)**: Unauthenticated redirect -> `/login`; Direction A (`36` `.rj-*`, `0` `.rj-rec-*`, `0` emoji); `V64` seeded `Offer #1` (`SENT` + live `OfferCountdown`) & `Offer #2` (`ACCEPTED`); `/candidate/profile` `"Kinh nghiệm: Frontend Developer (ReactJS) tại CMC Global"` + `"Chờ xác nhận đi làm"`; `16/16` responsive/theme matrix on `/candidate/offers` (`320..1920` + `200%` zoom `640x450`, Light & Dark) + `4/4` `/candidate/profile` `320/375px` (`0` overflow, `0` overlap).
  - **Batch 2 (`bbd88847`)**: `hr2` `/hr/applications/2` button guard (`disabled` in `SCREENING` & non-`PASS` `INTERVIEW`, enabled on `PASS`); `SendOfferModal` `.rj-dialog` focus trap & `Escape` focus restore; `POST /offer -> 201`; Mailpit Vietnamese email + `/candidate/offers` CTA; `candidate1` `DeclineOfferModal` blank/whitespace validation -> valid decline `200 DECLINED`; `hr2` observes `REJECTED`, `Đã từ chối`, and `.rj-alert-danger` showing `declineReason`.
  - **Batch 3 (`c2f17580`)**: `hr2` `/hr/applications/1` -> `PASS` -> `offer id = 4` -> `candidate1` `"Nhận Offer"` -> `200` (focused `role="status"`, `Đơn #4` untouched), `/candidate/profile` `"Kinh nghiệm: Fresher Java Developer tại FPT Software"`; `hr2` `"Xác nhận đã đi làm"` -> `200` (single page-level success banner + timestamp); `/candidate/profile` updated `"Đã xác nhận đi làm"` + `14/12/2026`; `staff1` `/staff/applications/4` read-only (`0` mutate buttons); candidate/HR/staff regressions clean; Swagger UI `/api/docs` (`104` paths / `121` ops + `4/4` `public-jobs`).
