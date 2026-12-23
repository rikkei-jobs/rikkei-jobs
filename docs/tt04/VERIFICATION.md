# TT-04 (`T023B25`) Verification Evidence

- **Branch**: `feature/t023b25-tt-04` (merged with `origin/develop` / `TT-03` baseline, uncommitted)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`, Express `5.3.0`
- **Status Summary**:
  - **M1 & Final Gate 1 (Backend, Flyway `V71`, Option B `InternshipBatchResolver`, Real LSP & Tests)**: **PASS** (`1,984/1,984` Maven Surefire tests PASS, Spotless `785/785` clean, SpotBugs `0/0`, SQLFluff `0`, Real `redhat.java` + `vmware.vscode-spring-boot` `0/0` across `32` Java files with `0` Eclipse debris, OpenAPI `119` paths / `137` ops + `4/4` `public-jobs`)
  - **M2 & Final Gate 1 (Frontend Direction A & CSS Budget)**: **PASS** (`90/90` files / `1,072/1,072` Vitest tests x3 `0 act()`, `0` new CSS, CSS `dist/assets/index-*.css` `31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`, Entry JS `dist/assets/index-*.js` `91,084 B <= 105,000 B`, Contrast `149/149`, ESLint `0` / `tsc 0` / Prettier `0`)
  - **M3-Docs (Bilingual Docs, Config Sync & Linters)**: **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `check-gate-sync.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` all exit `0`)
  - **M3-E2E & Final Gate 1 (`.\check.ps1`, `./check.sh`, Docker E2E `46/46`)**: **PASS** (`.\check.ps1`: `26/26 PASS` in `17m15s` | `./check.sh`: `26/26 PASS` in `16m37s` | Docker E2E: `46/46` suites, `456` cases, `4,240` assertions + order-independent re-run after `test_evaluation_features` `7/7` PASS, `mock/data.json` `0` diff)
  - **Final Gate 2 (`Reviewer` + `Challenger`)**: **PASS (`0 defects`)**
  - **Host `/browser` Verification**: **`HOST-VERIFIED PASS (2 Batches: 5831d167, be28770c)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## 1. Backend, Flyway (`V71`), Option B Final Architecture & Real LSP — PASS

- **Flyway (`V71`) & Module Architecture**:
  - Removed out-of-order `V35__create_evaluation_links.sql` and created `V71__create_evaluation_links.sql` (`29` prod migrations / `54` dev migrations combined; `V1..V70, V72` remain untouched): adds `evaluation_links` (`id BIGSERIAL`, `token_hash VARCHAR(64)` unique via `uq_evaluation_links_token_hash`, `mentor_email`, `user_id`, `batch_id`, `evaluation_id`, `expires_at TIMESTAMPTZ`, `used_at`, `created_at`, indexes `idx_evaluation_links_user_batch` and `idx_evaluation_links_expires_at`, zero cross-module physical FKs).
  - Declared `com.rikkei.jobs.integration.pm` module boundary in `package-info.java`; implemented `PmEvaluationLinkController` (`POST /api/v1/integrations/pm/evaluation-links`, `GET /api/v1/evaluate/{token}`), `EvaluationLinkServiceImpl`, `IdentityPublicServiceImpl#createOrFindMentorSession` (`REQUIRES_NEW` via `requiresNewTxTemplate` + `DataIntegrityViolationException` retry, `409` on non-`MENTOR` email, `403` on locked/disabled account), and `EvaluationServiceImpl#findOrCreateInternshipEvaluation` (`pg_advisory_xact_lock`, prioritizing `SUBMITTED` over `DRAFT`).
  - Registered `TT-04` endpoints as `publicRoute` (`methodScoped = false`) in `RoutePolicyRegistry` while preserving `TT-03`'s `/api/v1/companies/me/interns/{userId}` ordering before `/api/v1/companies/{id}`; updated all `17` migration/governance tests (`28 -> 29` prod, `53 -> 54` dev, plus `"71"`) and `OpenApiCoverageIntegrationTest` (`117/135 -> 119/137`, `public-jobs` preserved at `4/4`).
- **Option B Final Architecture (`InternshipBatchResolver`)**:
  - Introduced shared DRY `InternshipBatchResolver` (`InternshipPublicService`), wired across:
    1. `EvaluationServiceImpl#findExistingInternshipEntity` (exact match first, then `matchesLegacyOrExactBatch` across `allCandidateBatchIds`).
    2. `MentorEvaluationServiceImpl#getCandidateSummary` (`resolveCanonicalBatchId`, preserving strict anti-IDOR `404`).
    3. `EvaluationServiceImpl#getEvaluation` and `ResolveEvaluationLinkResponse.batchId` (normalizing legacy numeric `batchId` to canonical `batchId`).
    4. `MentorEvaluationServiceImpl#getInternshipTasks` (fetches `allAssignments` once -> builds `assignedBatchesByUserId` from unfiltered assignments -> 2-pass exact-wins-over-unambiguous-legacy resolution via `isLegacyBatchIdentifier` and `resolveUnambiguousLegacyBatch` -> `O(1)` SQL).
- **Measured Final Gate 1 Backend Results**:
  - Maven suite (`.\mvnw.cmd spotless:check clean test-compile spotbugs:check test`): **`1,984/1,984` Surefire tests PASS**.
  - Spotless AOSP: **PASS** (`785/785` Java files clean, `0` violations).
  - SpotBugs (`Max`/`Medium`): **PASS** (`0/0`).
  - SQLFluff (`V71` & all migrations): **PASS** (`0` errors).
  - Real Language Servers (`32` Java files): `redhat.java` and `vmware.vscode-spring-boot` (**`0/0`** errors/warnings, **`0` Eclipse workspace debris**).
  - OpenAPI (`OpenApiCoverageIntegrationTest`): **`119` paths / `137` operations** on `/api/api-docs` + **`4/4`** on `/api/api-docs/public-jobs`.

---

## 2. Frontend Direction A & CSS Budget — PASS

- **Direction A Implementation**:
  - Added `/evaluate/:token` route and `/evaluate/` prefix preloader in `App.tsx`, `evaluationLinksApi.ts`, and `MentorEvaluationLinkPage.tsx` (exported via `features/assessment/index.ts`), built 100% with Direction A `.rj-*` primitives (`.rj-workflow-shell`, `.rj-auth-topbar`, `.rj-auth-centered-flow`, `.rj-surface-card`, `<ListSkeleton />`, `<ErrorState headingLevel={1} />`, `<Icon />`) and **`0` new CSS rules**.
  - Enforced memory-only JWT handoff (`setAuthToken`, `setAccessToken`, `setUser`), automatic redirect to `/mentor/evaluations/{evaluationId}?returnTo=/mentor/evaluations?context=INTERNSHIP` (plus `&mode=view` when `status === 'SUBMITTED' || readOnly`), defensive guard in `MentorEvaluationFormPage.tsx` (`evaluationId: matched.evaluationId ?? detail.id`, `0` CSS changes), and clear Vietnamese staff-contact guidance for `410` / `404` / `409` / `403` link failures.
- **Measured Final Gate 1 Frontend Results**:
  - Vitest (`3` consecutive runs): **`90/90` test files, `1,072/1,072` tests x3 PASS (`0` `act()` warnings)**.
  - Production CSS (`dist/assets/index-*.css`): **`31,692 B`** Node `zlib -9` / **`31,557 B`** GNU `gzip -9` (`<= 31,744 B` ceiling, **PASS**).
  - Entry JS (`dist/assets/index-*.js`): **`91,084 B`** (`<= 105,000 B` ceiling, **PASS**).
  - `node scripts/compute-contrast.mjs`: **`149/149` pairs PASS**.
  - ESLint (`0`) / TypeScript `tsc` (`0`) / Prettier (**PASS**).

---

## 3. Docs, Config Sync & Linters (M3-Docs) — PASS

- Executed from repository root (`rikkei-jobs`):
  - `node scripts/sync-agent-config.mjs --check`: **PASS** (`exit 0`).
  - `node scripts/validate-agent-config.mjs`: **PASS** (`Checks 1..10`, `exit 0`).
  - `node scripts/check-version-drift.mjs`: **PASS** (`exit 0`).
  - `node scripts/check-gate-sync.mjs`: **PASS** (`exit 0`).
  - `npx --yes "markdownlint-cli2@0.24.0" "**/*.md" "#**/node_modules/**" "#backend/target/**" "#frontend/dist/**" "#**/.agents/**"`: **PASS** (`0` issues, `exit 0`).
  - `npx --yes --package "cspell@10.4.1" --package "@cspell/dict-vi-vn@3.0.7" cspell --no-progress "**/*.{md,java,ts,tsx,js,mjs,sql,yml,json,jsonc}"`: **PASS** (`0` issues, `exit 0`).
  - `git diff --check`: **PASS** (`exit 0`).

---

## 4. Final Gate 1 (`check.ps1`, `check.sh`, Docker E2E) & Final Gate 2 — PASS

- **Quality Gate Runners (`Final Gate 1`)**:
  - `.\check.ps1`: **`26/26 PASS`** (`17m15s`, exit `0`).
  - `./check.sh`: **`26/26 PASS`** (`16m37s`, exit `0`).
- **Fresh Docker Compose E2E**:
  - Full E2E suite: **`46/46` suites PASS (`456` cases, `4,240` assertions)**.
  - Order-independent re-run after `test_evaluation_features`: **`7/7` PASS** (`e2e/tier1-features/test_evaluation_links.test.mjs`).
  - `mock/data.json`: **`0` diff** (`git diff -- mock/data.json` empty).
- **Final Gate 2 (`Reviewer` + `Challenger`)**: **PASS (`0` defects)**.

---

## 5. Host `/browser` Verification (`http://127.0.0.1:3000`) — `HOST-VERIFIED PASS`

- **Global Telemetry across Batch 1 (`5831d167`) & Batch 2 (`be28770c`)**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`**.
- **Batch 1 (`5831d167`)**:
  - **Link 1 (`SUBMITTED`, `evaluationId = 1`)**: Opened `/evaluate/<token>` -> resolved `candidate-summary -> 200`, rendered `/mentor/evaluations/1?...&mode=view` with `16/16` controls disabled (read-only) and `0` error alerts.
  - **Link 2 (`DRAFT -> submit -> reopen readOnly=true`)**: Auto-provisioned `MENTOR` account on first open, completed & submitted evaluation, and verified reopening the same link returned `readOnly = true` (`mode=view`).
  - **Link 3 (`410` expired) & Link 4 (`404` invalid/tampered)**: Rendered Direction A `<ErrorState headingLevel={1} />` with clear Vietnamese staff-contact guidance; verified `Tab`/`Enter` keyboard navigation and browser reload **PASS**.
  - **Regular `mentor1` flow**: `/mentor/evaluations?context=INTERNSHIP` displayed `"Đã gửi"` / `"Xem"` -> navigated cleanly to `/mentor/evaluations/1` with `0` error alerts.
- **Batch 2 (`be28770c`)**:
  - **Link 3 error page**: **`8/8` viewports** (`320..1920` + `640x450`) `0` horizontal overflow and `0` overlap.
  - **`/mentor/evaluations/1?...&mode=view`**: **`16/16` responsive matrix** (`320..1920` + `640x450`, Light & Dark) `0` overflow.
  - **Link 5 (`DRAFT`) mobile submit confirm dialog**: **`4/4`** (`320`/`375`, Light & Dark, `Escape` restores focus to submit trigger).
  - **Swagger UI (`/api/docs`)**: Verified `/api/api-docs` = **`119` paths / `137` ops** and `/api/api-docs/public-jobs` = **`4/4`**.

---

## 6. Known Limitation / Follow-Up Proposal

- **Known Limitation (`EvaluationServiceImpl#createEvaluation`)**: Under Option B, `EvaluationServiceImpl#createEvaluation` (`POST /api/v1/evaluations`) retains exact-`batchId` duplicate checking (`existsByMentorIdAndContextAndUserIdAndBatchId`) because `V8__dev_evaluation_seed.sql` seeds `evaluations.id = 1` with legacy numeric `batch_id = '1'` and the merged `DG-01` E2E test `TC-T1-DG01-03` (`e2e/tier1-features/test_evaluation_features.test.mjs`) relies on creating a new evaluation on `(userId = 1, batchId = 'IOC-JB-2026-09')`.
- **Follow-Up Proposal**: Open a dedicated follow-up PR after this cycle to normalize legacy `V8` seed data (`batch_id = '1'` -> `'IOC-JB-2026-09'`) and isolate `TC-T1-DG01-03` onto an ephemeral batch so `createEvaluation` can also enforce canonical duplicate detection across legacy rows.
