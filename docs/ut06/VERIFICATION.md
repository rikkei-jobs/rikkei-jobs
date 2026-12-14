# UT-06 (`T0236BB`) Verification Evidence

- **Branch**: `feature/UT-06-interview-schedule` (merged with `origin/develop` `a58c2d9`, uncommitted)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status Summary**:
  - **M1 (Backend, Flyway `V65`/`V66` & Tests)**: **PASS** (`155` classes / `1,886/1,886` tests in `25:52 min`, Spotless `733` clean, SpotBugs `0/0`, `-Xlint:all -Werror` `0` warnings, SQLFluff `0`, Real JDT.LS `125/0/0` & SpringBoot.LS `128/0/0`, `IDE_ARTIFACTS_REMAINING=0`, OpenAPI `109` paths / `126` ops + `4/4` `public-jobs`)
  - **M2 (Frontend Direction A & CSS Budget)**: **PASS** (`83` files / `1,023/1,023` tests x3 `0 act()`, CSS `gzip -9 = 31,743 B <= 31,744 B` / `31,606 B` GNU gzip, Entry JS `gzip -9 = 90,561 B <= 105,000 B` / `90,404 B` GNU gzip, Contrast `149/149`)
  - **M3-E2E (Opaque-Box Docker E2E)**: **PASS** (`42/42` suites, `430` test cases, `3,793` assertions, `95.36s`; including `test_interview_schedule.test.mjs` `8/8` cases / `165` assertions and `test_openapi_docs.test.mjs` `6/6` cases / `200` assertions)
  - **M3-Docs (Bilingual Docs, Dictionary & Agent Config Sync)**: **PASS** (all static doc/config linters `0` errors)
  - **Final Gate 1 (`.\check.ps1`, `./check.sh`)**: **PASS** (`26/26 PASS` on both Windows PowerShell `16m55s` and Git Bash `29m38s` runners)
  - **Final Gate 2 (Cold-Start Reviewer & Empirical Challenger)**: **PASS** (`0 HIGH / 0 MED / 0 LOW`)
  - **Host `/browser` Verification**: **`HOST-VERIFIED PASS (3 Batches: f4bc25c1, e28f153b, e1113e92)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## 1. Backend, Flyway (`V65`/`V66`), Rule 13/14 & Real LSP (M1) — PASS

- **Flyway (`V65` / `V66`) & Migration Updates**:
  - Deleted colliding legacy migrations `V19__interview_slots_and_schedules.sql` and `V20__dev_interview_schedules_seed.sql`, and deleted obsolete `RecruitmentMailService.java` & `RecruitmentMapper.java` (removed in `origin/develop`).
  - Added `V65__interview_slots_and_schedules.sql` (`26` prod migrations, intra-module FKs only to `interview_rounds` and `interview_slots`, `@Version` column, partial unique indexes `uq_interview_slots_one_picked` and `uq_interview_schedules_one_scheduled`) and `V66__dev_interview_schedules_seed.sql` (`48` dev migrations, attaching `4` slots & `1` `DONE` schedule to existing `V24` rounds `1..2` without mutating `applications` `7` or `interview_rounds` `6`).
  - Updated all `15` pre-existing Flyway/governance integration test suites (`25 -> 26` prod / `46 -> 48` dev, sequential upgrade deltas, `AiGovernanceIntegrationTest` `104 -> 109` OpenAPI paths) and added `InterviewScheduleMigrationIntegrationTest` (clean prod/dev, sequential upgrade `V63`/`V64 -> V65`/`V66`, direct SQL idempotency, constraint & index verification).
- **Hardening & PR `#35` Review Remediation (`huynhhoang04`)**:
  - Implemented `InterviewScheduleServiceImpl#pickSlot` in `Propagation.NOT_SUPPORTED` calling `ExternalApiClient#createMeetRoom` strictly outside `@Transactional` (Rule 13 §5), bracketed by `InterviewScheduleTxService#preparePickSlot` (`readOnly = true`) and `commitPickedSlot` (`Application -> InterviewRound -> InterviewSlot -> InterviewSchedule` canonical AB-BA lock order), with outer `NOT_SUPPORTED` catch translating `DataIntegrityViolationException` / `ObjectOptimisticLockingFailureException` to `409 SLOT_NOT_AVAILABLE`.
  - Added `ROUND_ALREADY_EVALUATED` (`409`) guard on `proposeSlots`, `rescheduleRound`, and `pickSlot`; updated `RecruitmentProcessServiceImpl` to a single constructor, O(1) batch hydration (`toEnrichedRoundResponses`), and `SCHEDULED -> DONE` schedule sync on non-`PENDING` evaluation updates.
  - Hardened `IcsCalendarBuilder` to include both attendees (candidate + interviewer), strip CWE-93 CRLF/control/delimiter characters from `CN`/`MAILTO`, and RFC 5545-escape `SUMMARY`/`DESCRIPTION`/`LOCATION`.
  - Added `InterviewNotificationListener` (`AFTER_COMMIT`, `@Async("notificationTaskExecutor")`, `Asia/Ho_Chi_Minh`, `HtmlUtils.htmlEscape`, zero PII in logs) for confirmed `.ics` invites and reschedule notices, and `InterviewReminderScheduler` (`pg_try_advisory_lock(7391846205193847261L)` + `InterviewReminderTxService` `REQUIRES_NEW` + O(1) batch hydration).
  - Registered `5` UT-06 routes in `RoutePolicyRegistry` (`GET /api/v1/companies/me/interviews` placed before `/api/v1/companies/{id}`), removed `@Repository` from Spring Data JPA repositories, and registered `app.recruitment.interview-reminder-cron` & `app.recruitment.interview-reminder-zone` in `additional-spring-configuration-metadata.json` (`YamlConfigurationMetadataTest` `8 -> 10` properties).
- **Measured Final Gate 1 Backend Results**:
  - Maven suite (`.\backend\mvnw.cmd -f backend\pom.xml spotless:check clean test-compile spotbugs:check test`): **`Tests run: 1886, Failures: 0, Errors: 0, Skipped: 0`** across **`155` `*Test.java` classes** (`BUILD SUCCESS`, `25:52 min`, `OpenApiCoverageIntegrationTest` `109` paths / `126` ops + `4/4` `public-jobs`, `RbacPermissionMatrixIntegrationTest`, `YamlConfigurationMetadataTest`).
  - Spotless AOSP: **PASS** (`733` files clean, `0` violations).
  - Java Compiler (`-Xlint:all -Werror -Xlint:-processing`): **PASS** (`575` main + `158` test files, `0` warnings).
  - SpotBugs (`Max`/`Medium`): **PASS** (`BugInstance size is 0`, `Error size is 0`).
  - SQLFluff (`V65__interview_slots_and_schedules.sql`): **PASS** (`0` errors).
  - Real Language Servers: `redhat.java` JDT.LS (**`125` files, `0` errors, `0` warnings, `0` infos**) and `vmware.vscode-spring-boot` SpringBoot.LS (**`128` files, `0` errors, `0` warnings, `0` infos**); `IDE_ARTIFACTS_REMAINING=0`.

---

## 2. Frontend Direction A, CSS Budget & Vitest (M2) — PASS

- **Direction A Implementation & Gate 2 Remediation**:
  - Restored `29` stale `identity/**` Prettier/branch diffs (`18` `UU` + `10` non-`UU` + `roleMenuConfig.ts`) cleanly to `origin/develop`, keeping only UT-06 menu/route/home links (`CANDIDATE` `12` items `/candidate/interviews`, `HR` `5` items `/hr/interviews`, `34` protected routes in `routePolicies.ts`).
  - Eliminated all legacy `.rj-rec-*` CSS classes and rebuilt `ProposeSlotsModal.tsx` (portal, `useScrollLock`, `dialogFocusUtils`, `skipRestoreFocusRef`, `1..5` slots `>= 30m` non-overlapping future validation, `409` refresh recovery), `CandidateInterviewsPage.tsx` (`canPickStatus` guard + `handleRefreshAfterConflict`), `HrInterviewCalendarPage.tsx` (7-day `Asia/Ho_Chi_Minh` grid `.rj-metrics-strip rec-week-grid` with `7` cols `>= 1400px` / `4` cols `1024..1399px` / `2` cols `<= 1023px` / `1` col `<= 639px` + `.rec-week-item` overflow protection, portaled `ScheduleDetailDialog`), `InterviewRoundsSection.tsx`, and `ApplicationDetailPage.tsx` (`slotModalState` reconciliation).
  - Deduplicated redundant CSS blocks in `frontend/src/features/recruitment/styles/recruitment.css` (and restored `.rec-detail-cmd-header, .rec-cand-dossier-header` `position: static` at `<= 1023px` and `min-height: 2rem` for `.rec-table-action-btn` while sharing `.rj-metrics-strip` on `.rec-week-grid`) to stay under the `31,744 B` ceiling.
- **Measured Final Gate 1 Frontend Results**:
  - ESLint (`npm run lint --prefix frontend`), TypeScript (`npm run typecheck --prefix frontend`), Prettier (`prettier --check` on 18 touched FE files): **PASS** (`0` errors).
  - Vitest (`3` consecutive runs): **`83/83` test files, `1,023/1,023` tests PASS (`68.37s`, `64.39s`, `67.10s`, `0` `act()` warnings)**.
  - Production CSS `gzip -9` (`index-BqR8571w.css`, raw `209,024 B`): **`31,743 B`** Node `zlib` / **`31,606 B`** GNU `gzip -9` (`<= 31,744 B` budget, **PASS**).
  - Entry JS `gzip -9` (`index-ChAdb-rp.js`, raw `305,493 B`): **`90,561 B`** Node `zlib` / **`90,404 B`** GNU `gzip -9` (`<= 105,000 B` ceiling, **PASS**).
  - `node scripts/compute-contrast.mjs`: **`149/149` pairs PASS** (`0` violations).

---

## 3. Final Quality Gate Runners (`.\check.ps1`, `./check.sh`), Final Gate 2 & Doc Sync (`M3-Docs-BrowserPass`) — PASS

- **Gate Runners**:
  - `.\check.ps1`: **`26/26 PASS`** (`16m55s`, exit `0`).
  - `./check.sh` (Git Bash, without `MSYS_NO_PATHCONV`): **`26/26 PASS`** (`29m38s`, exit `0`).
- **Final Gate 2**:
  - Cold-Start Reviewer: **`PASS (0 HIGH / 0 MED / 0 LOW)`** after Gate 2 fixes (`.rec-week-grid` responsive columns + `.rec-week-item` overflow protection, `canPickStatus` + `handleRefreshAfterConflict` on `CandidateInterviewsPage`, `skipRestoreFocusRef` on `ProposeSlotsModal`, restored `.rec-detail-cmd-header, .rec-cand-dossier-header` `position: static` at `<= 1023px` and `min-height: 2rem` on `.rec-table-action-btn` using `.rj-metrics-strip rec-week-grid`).
  - Empirical Challenger: **`PASS (0 HIGH / 0 MED / 0 LOW)`**.
- **Doc & Config Sync (`M3-Docs-BrowserPass`)** executed from repository root (`rikkei-jobs`):

```text
node scripts/sync-agent-config.mjs --check    -> PASS: Verified 175 files across .claude, .gemini, and root entrypoints, exit 0
node scripts/validate-agent-config.mjs        -> Checks 1 through 10: ALL GREEN (223 canonical+mirror artifacts, 310 markdown files), exit 0
node scripts/check-gate-sync.mjs              -> [PASS] Quality Gates are 100% synchronized: 29 unique gate definitions (26 active runtime gates + 3 missing-file fallbacks), 23 CI pipeline checks, 25 Docker CI harness gates, exit 0
node scripts/check-version-drift.mjs        -> [PASS] All 34 monitored manifest versions match docs/03-version-table.md cleanly across both English and Vietnamese sections, exit 0
npx --yes "markdownlint-cli2@0.24.0" "**/*.md" "#**/node_modules/**" "#**/target/**" "#**/dist/**" "#**/.agents/**" -> Linting: 316 files, Summary: 0 issues in 0 files, exit 0
npx --yes --package "cspell@10.4.1" --package "@cspell/dict-vi-vn@3.0.7" cspell --no-progress "**/*.{md,java,ts,tsx,js,mjs,sql,yml,json,jsonc}" -> Files checked: 1354, Issues found: 0 in 0 files, exit 0
git diff --check -- docs agent-config .claude .gemini -> exit 0
```

---

## 4. Mock Server & Fresh Docker Stack E2E (`M3-E2E` + Final Gate 1) — PASS

- **Mock Self-Check (`node mock/test-runner.js`)**: **PASS** (`8/8` criteria + Cloudinary Mock Extension, `0` errors).
- **Status**: **PASS** — Opaque-box Docker E2E (`node e2e/run-all.mjs` on clean `5/5` healthy Docker Compose stack started at `:00`):
  - **`42/42` suites PASS, `430` test cases, `3,793` assertions (`22,772` lines, `95.36s`)** (`TC-T1-UT01-15` skipped awaiting Phase 2 `CvPort` adapter).
  - Includes new `e2e/tier1-features/test_interview_schedule.test.mjs` (**`8/8` cases / `165` assertions, `4417ms`** PASS: `TC-T1-UT06-01..08`) and updated `e2e/tier1-features/test_openapi_docs.test.mjs` (**`6/6` cases / `200` assertions, `1516ms`**, verifying `109` paths / `126` operations + `4/4` `public-jobs`).

---

## 5. Host `/browser` Verification — `HOST-VERIFIED PASS (3 Batches: f4bc25c1, e28f153b, e1113e92)`

- **Global Telemetry**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`** across all 3 batches on live Docker Compose stack (`http://127.0.0.1:3000`). Full details in [BROWSER_OBSERVATIONS.md](BROWSER_OBSERVATIONS.md):
  - **Batch 1 (`f4bc25c1`)**: Unauth `/candidate/interviews` & `/hr/interviews` -> `/login`; Direction A (`142` `.rj-*`, `0` `.rj-rec-*`, `0` emoji); `V66` `round_id = 2` pick slot -> `200` (`meetUrl`), 2 sibling slots `Đã hủy`, `"Vào phòng họp"`; Mailpit `2` emails to `candidate1@rikkeijobs.test` & `mentor1@rikkeijobs.test` with `interview-invite.ics` (`803 B`, `text/calendar`); `16/16` `/candidate/interviews` responsive/theme matrix (`0` horizontal overflow, `0` overlap).
  - **Batch 2 (`e28f153b`)**: `hr2` `/hr/applications/2` -> `INTERVIEW` -> `roundId = 7`; `ProposeSlotsModal` `.rj-dialog` focus trap & `Escape`, `< 30m` & past slots blocked, propose 2 slots -> `201`; `candidate1` pick -> `200` (`meetUrl1`); `hr2` `/hr/interviews` weekly grid + detail `.rj-dialog` + `16/16` matrix (`1024x768`, `1280x800`, `320..1920`, `200%` zoom, Light/Dark: `0` horizontal overflow, `0` `.rec-week-item`/`.rec-status-badge` overflow, `0` overlap); `hr2` `"Đổi lịch"` -> `201` + Mailpit `2` emails + `candidate1` pick new slot -> `200` (`meetUrl2 != meetUrl1`).
  - **Batch 3 (`e1113e92`)**: `hr2` `/hr/applications/1` at `768x900` (`position: static`, `0` nav overlap); regression checks on `candidate1` (`/candidate/profile`, `/candidate/skills`, `/candidate/offers`, `/candidate/cvs`, `/candidate/learning`) & `staff1` (`/staff/applications/4`); Swagger UI `/api/docs` (`109` paths / `126` ops + `4/4` `public-jobs`).
