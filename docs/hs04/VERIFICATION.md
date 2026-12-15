# HS-04 (`T022FD8`) Verification Evidence

- **Branch**: `feature/T022FD8-cv-builder-pdf-qr` (`HEAD = a7245fe`, merged with `origin/develop` `d333f0c`)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`, PDFBox `3.0.8`, ZXing `3.5.4`
- **Status**: **ALL GATES PASS** — M1, M2, M3-E2E, Doc/Config Linters, and Built-in `/browser` Verification **PASS (HOST-VERIFIED)** (Batch 1 + Batch 2 + Targeted Re-test `DEFECT #1`).

---

## 1. Backend, Flyway (`V51`/`V52`), Concurrency & Real LSP (M1)

- **Flyway Migration Renumber (`V37/V38 -> V51/V52`)**:
  - `origin/develop` (`d333f0c`) already includes `V47/V48` (`DG-02`) and `V49/V50` (`HS-05`). With `flyway.out-of-order=false`, keeping `V37/V38` would trigger `FlywayValidateException`.
  - Without touching any existing migration on `develop`, HS-04 migrations were renumbered to `V51__candidate_cv_hs04.sql` (prod) and `V52__dev_candidate_cv_seed.sql` (dev), bringing total migrations to **`19` prod** / **`34` dev**.
  - `CvMigrationIntegrationTest` (`5` tests, `0` failures) proves clean `prod` (`19`) / `dev` (`34`) migrations, sequential upgrade from `V49 -> V51` (`prod`) and `V50 -> V52` (`dev`) with `outOfOrder=false`, direct SQL rerun idempotency, sequence alignment (`setval`), and zero cross-module physical FKs on `cvs`.
- **Full Backend Maven Suite (`mvnw spotless:check spotbugs:check clean test`)**:
  - Surefire reports (`133` test classes): **`1,668` tests run, `0` failures, `0` errors, `0` skipped** (`BUILD SUCCESS`), including **`DEFECT #1`** fix (`UpdateProfileRequest.publicProfile` changed from primitive `boolean` to `Boolean` so Jackson 3 accepts omitted deprecated `publicProfile` on `PUT /api/v1/profiles/me`) and its BE regression tests.
  - Targeted HS-04 suites verified in Surefire XMLs:
    - `CvServiceTest`: **`12` tests**, `0` failures, `0` errors, `0` skipped.
    - `CvControllerIntegrationTest`: **`12` tests**, `0` failures, `0` errors, `0` skipped (includes 6-thread concurrent `CountDownLatch` 5-CV cap -> `<= 5` persisted & deterministic `409 CV_LIMIT_REACHED`, dynamic `userId` resolution via `UserRepository`, owner `404` IDOR, `PDFTextStripper` Vietnamese text + QR decode, `pdfReflectsLiveProfileEdits`, and `HS-05` Two-Key public gate).
    - `CandidateProfileHs02Test`: **`13` tests**, `0` failures, `0` errors, `0` skipped (includes `DEFECT #1` coverage for `PUT /api/v1/profiles/me` omitting deprecated `publicProfile`).
    - `PublicProfileServiceTest`: **`3` tests**, `0` failures, `0` errors, `0` skipped.
    - `CvPdfRendererTest`: **`1` test**, `0` failures, `0` errors, `0` skipped (verifies `"Ứng viên"` blank/null fallback, `"[Đã xác thực]"` and `"[Tự khai]"` badges).
    - `CvMigrationIntegrationTest`: **`5` tests**, `0` failures, `0` errors, `0` skipped.
  - Merge-reconciled & OpenAPI/migration baseline suites (`19` prod / `34` dev, `83` OpenAPI paths / `97` ops + `4` paths / `4` ops `public-jobs`): `AiGovernanceIntegrationTest`, `DefaultProfileIntegrationTest`, `ProfileSeparationIntegrationTest`, `OpenApiCoverageIntegrationTest`, `SecurityHardeningIntegrationTest`, `CompanyMigrationIntegrationTest`, `InternshipMigrationIntegrationTest`, `RecruitmentMigrationIntegrationTest`, `SelfAssessmentMigrationIntegrationTest`, `ProfileVisibilityIntegrationTest` (`target("49")` / `target("50")`), `RoutePolicyRegistryTest` — all **PASS**.
- **Static Analysis, SQL Lint & Real LSP**:
  - `spotless:check`: **`591` files clean** (`0` violations, `PASS`).
  - `spotbugs:check`: **`0` bugs** (`PASS`).
  - SQLFluff (`sqlfluff/sqlfluff:4.5.0`): **`0` errors** (`PASS`, including `V51` DDL and `V52` per-`public_token` idempotent guard).
  - Real Language Servers (`JDT.LS` + `SpringBoot.LS`): **`0` errors / `0` warnings** (`@Repository` removed from `CvRepository`, lightweight `findUserIdByPublicToken` projection, `CandidateProfile` reused in `CvContentAssembler`, injectable `Clock`).

---

## 2. Frontend, Direction A, A11y & Bundle Budgets (M2)

- **Formatting, Lint & Typecheck (`frontend/`)**:
  - Prettier check: **`0` issues** (`PASS`).
  - ESLint & TypeScript (`npm run lint`, `npm run typecheck`): **`0` errors** (`PASS`).
- **Unit & Component Tests**:
  - Vitest (`npm test`, **3 consecutive runs + default run**): **PASS** — **`936/936` tests passed across `75` test files** (`0` `act()` warnings).
  - Targeted HS-04 suites:
    - `MyCvsPage.test.tsx`: **`13` tests** (create `<form>`, `"Huỷ"` reset, `"Thử lại"` selection restore, inline rename via `updateCv`, unchecking last item sets `included = false`, both `"Đã xác thực"` & `"Tự khai"` preview tags, save-before-PDF-download, `inFlightRef` guard, `.rj-dialog` delete modal + Escape/focus restore, `arrow-up`/`arrow-down` reorder, 5-CV limit, plus 2 Gate 2 regressions covering `catalogState` refresh after profile/catalog updates and `isItemChecked` + `.trim()` handling).
    - `PublicProfilePage.test.tsx`: **`5` tests** (`publicVisible: true`, `publicVisible: false`, `404`, `"Lỗi:"` error state, `fullName = null` -> `"Ứng viên"` fallback).
- **Direction A Compliance, CSS Consolidation & Bundle Budgets**:
  - `cv.css` and `publicProfile.css` consolidated into `frontend/src/main.tsx` (M2 Gate 2 fixes: retained `cv.css` `1.75rem` sizing, hardened `MyCvsPage.tsx` `catalogState`, `isItemChecked`, and `.trim()` handling).
  - Token & literal audit: **`15` `--rj-*` tokens used, `0` missing tokens, `0` raw hex/rgb/hsl colors, `0` `window.confirm`/`window.alert`**, full reuse of `.rj-btn-*`, `.rj-dialog`, `.rj-surface-card`, `.rj-alert`, `.rj-badge`, `PageHeader`, `SectionTitle`, `ListSkeleton`, `ErrorState`, `EmptyState`, `BrandMark`, `useScrollLock`, and `dialogFocusUtils`; all sub-12px typography replaced with design-token floor variables and `>= 44px` (`2.75rem`) touch targets enforced on `< 1024px` / `(pointer: coarse)`.
  - Production build: CSS `gzip -9` = **`31,673 B`** (`<= 31,744 B` budget, `71 B` headroom); Entry JS `gzip -9` = **`90,013 B`** (`<= 105 kB` budget).
  - `node scripts/compute-contrast.mjs`: **PASS (`149/149` pairs)**.

---

## 3. Fresh Docker Stack E2E (`:00` Single-Window) (M3-E2E)

- **Fresh Stack Health**: Clean Docker stack (`--env-file .env.example`) started at `:00` with healthy containers.
- **Opaque-Box E2E (`node e2e/run-all.mjs`)**:
  - **PASS**: **`35` suites**, **`384` test cases**, **`2,892` assertions**, **`17,285` lines** in **`52.38s`** (`< 55s` single rate-limit window; `TC-T1-UT01-15` skipped awaiting Phase 2 `CvPort` adapter).
  - Includes `e2e/tier1-features/test_openapi_docs.test.mjs` (**`83` paths / `97` operations** default + **`4` paths / `4` operations** `public-jobs`, `/api/v1/me/cvs` absent check retained for `UT-01`) and `e2e/tier1-features/test_cv_builder.test.mjs` (**`5` cases, `98` assertions, `636` lines**, `TC-T1-HS04-01..05`: 5-role RBAC + `hr1` `MUST_CHANGE_PASSWORD`, `:8080` vs `:3000` parity, `V52` seed counts, create/rename/reorder/live reflection including `DEFECT #1` omitted-`publicProfile` regression, PDF `application/pdf` + `%PDF-` + `no-store` + `nosniff`, Two-Key public QR gate with zero PII/self-declared skills, cross-candidate `404` IDOR, `409 CV_LIMIT_REACHED`, `204` delete, and clean seed restoration).

---

## 4. Agent Config Sync & Documentation Linters (M3-Docs)

Executed from repository root (`D:\GitHub\Rikkei\rikkei-jobs`):

```text
node scripts/sync-agent-config.mjs        -> Updated/Created: 2 file(s), Total Desired: 175 file(s), exit 0
node scripts/validate-agent-config.mjs    -> Checks 1 through 10: ALL GREEN (223 artifacts, 272 markdown files), exit 0
node scripts/check-gate-sync.mjs          -> [PASS] 29 unique gate definitions (26 active + 3 fallbacks), 23 CI checks, 25 Docker CI harness gates, exit 0
node scripts/check-version-drift.mjs      -> [PASS] All 34 monitored manifest versions match docs/03-version-table.md, exit 0
npx markdownlint-cli2 (modified/new docs) -> Summary: 0 error(s), exit 0
npx cspell (modified/new docs)            -> 0 issues found, exit 0
```

---

## 5. Live Antigravity Built-in `/browser` Verification

**PASS (HOST-VERIFIED)** — Executed against the live clean Docker stack (`http://127.0.0.1:3000`) across **Batch 1 + Batch 2 + Targeted Re-test `DEFECT #1`**:

- **Runtime Hygiene**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`**, **`0` HTTP `400`**.
- **Batch 1 & Batch 2 Journeys**:
  - `/candidate/cvs` (`MyCvsPage`): Create `<form>` validation & `"Huỷ"` reset, inline rename (`PUT /api/v1/cvs/{id}`), section reorder (`arrow-up`/`arrow-down`) & toggle/item checkboxes (unchecking last item sets `included = false`), live preview distinguishing `"Đã xác thực"` and `"Tự khai"`, save-then-download PDF (`200 application/pdf`), `.rj-dialog` delete confirmation modal (keyboard `Escape` + focus restoration), and `5`-CV cap disabled state.
  - `/p/{publicToken}` (`PublicProfilePage`): Authenticated-free public route renders `"Hồ sơ không công khai"` with zero leaked data for `PRIVATE` token (`hs04-dev-cand1-backend-token-01`) and verified skills + IOC internship only (`"Hồ sơ đã xác thực"`, zero PII/self-declared skills) for `PUBLIC` token (`hs04-dev-cand2-react-token-03`).
- **Targeted Re-test `DEFECT #1` (`UpdateProfileRequest.publicProfile` `boolean -> Boolean`)**:
  - Updated candidate profile via `/candidate/profile`: `PUT /api/v1/profiles/me` -> **`200`** (payload omitting deprecated `publicProfile` accepted cleanly on Jackson 3).
  - Live CV reflection: CV Preview at `/candidate/cvs` immediately displayed the updated headline; `GET /api/v1/cvs/1/pdf` -> **`200`**, `Content-Type: application/pdf`, exported byte size updated **`38,912 B -> 39,320 B`**.
- **Themes & Responsive Viewports**: Light & Dark modes verified clean at **`1280x900`** and **`375x900`** with zero horizontal overflow or layout collisions.
