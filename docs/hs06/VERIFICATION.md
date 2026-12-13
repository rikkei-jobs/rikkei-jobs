# HS-06 (`T022EFA`) Verification Evidence

- **Branch**: `feature/T022EFA-staff-profile-review` (reconciled cleanly against `origin/develop` `ef5729d`, `DT-02` `a220ecf` cleanly removed)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status**: **ALL GATES PASS** — M1, M2, M3-E2E, Doc/Config Linters, and Built-in `/browser` Verification **PASS (HOST-VERIFIED, 3 BATCHES)**.

---

## 1. Backend, Flyway (`V53`/`V54`), Hardening & Real LSP (M1)

- **Clean Separation from `DT-02` & `origin/develop` Conflict Resolution**:
  - Removed all 20 `DT-02` backend files (`learning/**`, `CandidateMissingSkillDto`, `V41/V42`) and legacy `HS-05`/`HS-06` migrations (`V35/V36`, `V43/V44`); restored `origin/develop` implementations for `CandidatePublicService`, `GapAnalysisService`, `CandidatePublicServiceImpl`, `ExternalApiClient`, `ProfileVisibilityController`, `ProfileVisibilityService`, `UpdateProfileRequest` (`Boolean publicProfile`), `CandidateFileService`, `CandidateProfileService`, `ProfileReviewPagination`, and `ProfileEvaluationServiceImpl`; resolved all backend `UU` merge conflicts while preserving `HS-05`, `DG-02`, and `HS-04`.
- **Flyway Migration Renumber (`V43/V44 -> V53/V54`)**:
  - `origin/develop` (`ef5729d`) already includes `V47/V48` (`DG-02`), `V49/V50` (`HS-05`), and `V51/V52` (`HS-04`). With `flyway.out-of-order=false`, `V43/V44` would trigger `FlywayValidateException`.
  - Without touching any existing migration on `develop`, HS-06 migrations were numbered `V53__staff_profile_edits_hs06.sql` (prod DDL) and `V54__dev_staff_profile_review_seed.sql` (dev DML), bringing total migrations to **`20` prod** / **`36` dev**.
  - `V54` preserves `9` users and `V50` visibility states (`candidate1=PRIVATE`, `candidate2=PUBLIC`, `candidate3=REJECTED`), seeding 1 historical `profile_edits` row for `candidate2` (`0` `PENDING` rows on initial boot until a candidate submits for review).
  - `StaffProfileReviewIntegrationTest` (`9` tests, `0` failures) and `StaffProfileReviewServiceTest` (`4` tests, `0` failures) prove clean `prod` (`20`) / `dev` (`36`) migrations, sequential upgrade from `V51/V52 -> V53/V54` with `outOfOrder=false`, direct SQL rerun idempotency, `profile_edits_id_seq` advancement, zero cross-module physical FKs, `chk_profile_edits_field` / `chk_profile_edits_reason`, server-side `q`/`classCode`/`courseName` filtering without PII oracle (`%`, `_`, `!`, email/phone probes), `"Ứng viên #" + userId` blank-name fallback, `UT-03` contact omission, `HEADLINE <= 200`, `saveAndFlush` `@Version` rollback on `409`, `CandidateSkillLockService#acquireUserLock` + `RoundingMode.HALF_UP` scale `2` for `SELF_SKILL`, injectable `Clock`, and 5-role RBAC + `hr1` `MUST_CHANGE_PASSWORD`.
- **Full Backend Maven Suite (`.\mvnw.cmd spotless:check spotbugs:check clean test`)**:
  - Surefire reports (`135` test classes across `138` test source files): **`1,682` tests run, `0` failures, `0` errors, `0` skipped** (`BUILD SUCCESS`).
  - Reconciled migration, security, AI governance, and OpenAPI suites (`20` prod / `36` dev, `85` OpenAPI paths / `99` ops + `4/4` `public-jobs`): `CompanyMigrationIntegrationTest`, `CvMigrationIntegrationTest`, `DefaultProfileIntegrationTest`, `InternshipMigrationIntegrationTest`, `ProfileSeparationIntegrationTest`, `RecruitmentMigrationIntegrationTest`, `SelfAssessmentMigrationIntegrationTest`, `SecurityHardeningIntegrationTest`, `AiGovernanceIntegrationTest`, `OpenApiCoverageIntegrationTest`, and `RoutePolicyRegistryTest` — all **PASS**.
- **Static Analysis, SQL Lint & Real LSP**:
  - `spotless:check`: **`600` files clean** (`0` violations, `PASS`).
  - `spotbugs:check`: **`0` bugs** (`PASS`).
  - SQLFluff (`sqlfluff/sqlfluff:4.5.0`): **`0` errors** (`PASS`, including `V53` and `V54`).
  - Real Language Servers (`redhat.java` JDT.LS + `vmware.vscode-spring-boot` SpringBoot.LS): **`0` errors / `0` warnings** across touched backend files (`@Repository` removed from JPA repository interfaces, `JpaSpecificationExecutor<CandidateProfile>` typed predicates, `SkillProfileService.toItem(...)` package-private).

---

## 2. Frontend, Direction A, A11y & Bundle Budgets (M2)

- **Clean Separation from `DT-02` & Legacy CSS Removal**:
  - Deleted all 6 `DT-02` frontend files (`features/learning/*` except restored `index.ts`), plus deleted `frontend/src/features/candidate/profile.css` and `frontend/src/features/candidate/styles/staffProfileReview.css` (`286` lines of `.spr-*` rules and non-existent `--rj-color-status-*` tokens).
  - Restored `origin/develop` implementations for `CandidateProfilePage.tsx`, `ProfileVisibilitySection.tsx`, `ProfileInfoSection.tsx`, `visibilityApi.ts`, and `ProfileVisibilitySection.test.tsx`; preserved `registerRoutePreloader` for `StaffProfileReviewPage` in `App.tsx`; reconciled `SharedAppLayout.test.tsx` and `roleUtils.test.ts` (`30` protected routes).
- **Formatting, Lint, Typecheck & Vitest (`frontend/`)**:
  - Prettier check (`15/15` files): **`0` issues** (`PASS`).
  - ESLint & TypeScript (`npm run lint --prefix frontend`, `npm run typecheck --prefix frontend`): **`0` errors** (`PASS`).
  - Vitest (`npm run test --prefix frontend -- --run`, **3 consecutive runs**): **PASS** — **`947/947` tests passed across `76` test files** (`0` `act()` warnings), including `StaffProfileReviewPage.test.tsx` (`11` tests: initial `7` core flows plus `4` Gate 2 Challenger regressions covering `dialog.userId` targeting + closing dialog on `409` with `shouldSuppressFocusRestore` & `shouldFocusFeedbackRef`, clamping `pageNumber` to `data.totalPages` when page `>= 2` becomes empty after approve/reject, and `if (queueLoading) return` in filter `onSubmit`).
- **Direction A Compliance, Live Header Geometry (`320/375`) & Bundle Budgets**:
  - `StaffProfileReviewPage.tsx` uses 100% shared `.rj-*` primitives (`RoleHomeLayout`, `.rj-cmd-header`, `.rj-docked-panel`, `.rj-docked-toolbar`, `.rj-data-table`, `.rj-split-console.rj-split-62-38`, `.rj-surface-card`, `.rj-spec-dl`, `.rj-dialog*`, `.rj-badge*`, `.rj-alert*`, `SectionTitle`, `ListSkeleton`, `ErrorState`, `EmptyState`, `Pagination`, `UserAvatar`, `useScrollLock`, `handleDialogTabTrap`), with `0` raw colors, `0` emoji, and `0` `window.confirm`/`alert`.
  - Live Docker `:3000` mobile header measurement (`320x900` and `375x900`): `header.bottom = 57 <= h1.top = 73` on `/candidate/profile` and `119` on `/candidate`, `scrollWidth === innerWidth` across both widths (`0` header/content overlap).
  - Production build: CSS `gzip -9` = **`31,673 B`** (`<= 31,744 B` budget, **`+0 B`** vs `origin/develop` baseline); Entry JS `gzip -9` = **`90,118 B`** (`<= 105 kB` budget).
  - `node scripts/compute-contrast.mjs`: **PASS (`149/149` pairs)**.

---

## 3. Fresh Docker Stack E2E (`:00` Single-Window) (M3-E2E)

- **Clean E2E Separation**: Deleted `e2e/tier1-features/test_learning_enrollment.test.mjs`, restored `e2e/tier2-boundaries/test_rbac_matrix_boundaries.test.mjs`, updated `e2e/tier1-features/test_openapi_docs.test.mjs` (**`85` paths / `99` operations** + **`4/4` `public-jobs`**), updated `e2e/tier1-features/test_profile_visibility.test.mjs:427` (omitting `.email` assertion on masked `PendingProfileReviewResponse`), and updated `e2e/README.md`.
- **Opaque-Box E2E (`node e2e/run-all.mjs` on fresh stack at `:00`)**:
  - **PASS**: **`36` suites**, **`389` test cases**, **`3,016` assertions**, **`17,963` lines** in **`52.70s`** (`< 55s` single rate-limit window; `TC-T1-UT01-15` skipped awaiting Phase 2 `CvPort` adapter).
  - Includes `e2e/tier1-features/test_staff_profile_review.test.mjs` (**`5` cases, `113` assertions**, `TC-T1-HS06-01..05`): `:8080` vs `:3000` parity, oldest-first ordering, `q`/`classCode`/`courseName` filters & wildcard/PII probes, `UT-03` contact masking matching `hr2` skills view, audited `HEADLINE`/`SUMMARY`/`SELF_SKILL` edits (`verifiedScore` & verified evidences untouched), `reject` `400`/`200` + `approve` `200` immediate HR visibility, 5-role RBAC + `hr1` `MUST_CHANGE_PASSWORD`, and full `after()` restoration of `candidate1` (`PUT /api/v1/profiles/me/self-skills`, `PRIVATE`) and `candidate3` (`REJECTED` with `V50` reason).

---

## 4. Agent Config Sync & Documentation Linters (M3-Docs)

Executed from repository root (`rikkei-jobs`):

```text
node scripts/sync-agent-config.mjs --check -> PASS: Agent config mirrors strictly synchronized (175/175), exit 0
node scripts/validate-agent-config.mjs    -> Checks 1 through 10: ALL GREEN (223 artifacts, 278 markdown files), exit 0
node scripts/check-gate-sync.mjs          -> [PASS] 29 unique gate definitions (26 active + 3 fallbacks), 23 CI checks, 25 Docker CI harness gates, exit 0
node scripts/check-version-drift.mjs      -> [PASS] All 34 monitored manifest versions match docs/03-version-table.md, exit 0
npx --yes markdownlint-cli2@0.24.0 (docs) -> Summary: 0 error(s), exit 0
npx --yes cspell@10.4.1 (touched files)   -> 0 issues found, exit 0
```

---

## 5. Live Antigravity Built-in `/browser` Verification

**PASS (HOST-VERIFIED, 3 BATCHES)** — Executed against the live clean Docker stack (`http://127.0.0.1:3000`, `5/5` Healthy) across sessions `c501ce7c`, `1ef4668b`, and `5e70502d`:

- **Runtime Hygiene**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`**.
- **Batch 1 (`c501ce7c` — Unauth Guard, Mobile Header & Publish Preparation)**:
  - Unauthenticated `/staff/profile-reviews` redirected cleanly to `/login`.
  - Candidate mobile header at `320x900` and `375x900` across Light & Dark themes: `0` horizontal overflow and **`0` header/content overlap** (`/candidate`: `56.80 <= 118.80`, `/candidate/profile`: `56.80 <= 72.80`).
  - `candidate1` submitted `PRIVATE -> PENDING`; `candidate3` displayed the `V50` rejection reason and resubmitted `REJECTED -> PENDING`; `/candidate/cvs`, `/candidate/skills`, and `/candidate/portfolio` regressions passed cleanly.
- **Batch 2 (`1ef4668b` — Staff Console, `UT-03` Masking, Responsive Matrix & Review Actions)**:
  - Direction A dense console verified (`252` `.rj-*` utility/primitive classes, full Vietnamese diacritics, `0` emoji).
  - Queue rendered FIFO `PENDING` oldest-first (`candidate1` ahead of `candidate3`); server-side `q`/`classCode`/`courseName` filters verified (`q="candidate1@rikkeijobs.test"` returned `0`, confirming no email PII oracle).
  - Recruiter preview enforced `UT-03` contact masking (`hasEmail: false`, `hasPhone: false`, `hasStreetWord: false` in both DOM and JSON payload).
  - **`16/16` combinations** across `7` viewport widths (`320..1920`) + `200%` zoom (`640x450`) in Light & Dark modes passed with `0` horizontal overflow and `0` overlap.
  - Self-declared correction (`PUT /api/v1/staff/profiles/{userId}/self-declared -> 200`): `.rj-dialog` prefill, `Tab`/`Escape` focus trap & trigger focus restoration, `edits` audit history recorded, and `verifiedScore` preserved intact.
  - Rejecting `candidate3` automatically advanced to `candidate1` with `role="status"` focus; approving `candidate1` emptied the queue cleanly into `EmptyState`.
- **Batch 3 (`5e70502d` — Candidate/HR End-to-End Reflection & OpenAPI)**:
  - `candidate3` observed the new rejection reason; `/p/hs04-dev-cand1-backend-token-01` displayed the `PUBLIC` profile including the updated `Giới thiệu` (`0` `email`/`phone`).
  - After `candidate1` withdrew publication (`POST /api/v1/profiles/me/withdraw -> 200`), `/p/hs04-dev-cand1-backend-token-01` immediately rendered `"Hồ sơ không công khai"` and `hr2` on `/hr/applications/1` saw `"Ứng viên chưa công khai hồ sơ"` (`GET /api/v1/profiles/1/portfolio -> 404`).
  - `/api/docs` Swagger UI rendered **`99` opblocks / `27` tags**, `/api/api-docs` exposed **`85` paths / `99` operations**, and `/api/api-docs/public-jobs` exposed **`4` paths / `4` operations**.
