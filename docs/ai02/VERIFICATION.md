# AI-02 (`T023DBC`) Verification Evidence

- **Branch**: `feature/T023DBC-ai-cv-verified-data` (reconciled uncommitted on `origin/develop` `ae1fdd0`)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status**: **ALL GATES PASS** — M1, M2, M3-E2E, Doc/Config Linters, Final Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`, Fresh E2E `37/37`), Gate 2 Reviewer **PASS**, Gate 2 Challenger **PASS**, and **`HOST-VERIFIED PASS (2 Batches: 535ae13b, 984cff6a)`**.

---

## 1. Backend, Flyway (`V55`/`V56`), Anti-Fabrication & Real LSP (M1)

- **`origin/develop` (`ae1fdd0`) Merge Conflict Resolution & Migration Renumber (`V39/V40 -> V55/V56`)**:
  - `origin/develop` (`ae1fdd0`) already occupies `V1..V54` (`V47/V48` `DG-02`, `V49/V50` `HS-05`, `V51/V52` `HS-04`, `V53/V54` `HS-06`) with `flyway.out-of-order = false`. Keeping `V39/V40` would fail Flyway validation (`FlywayValidateException`).
  - Deleted `V39__ai_cv_drafts.sql` and `V40__dev_ai_drafts_seed.sql`; created **`V55__ai_cv_drafts.sql`** (`21` prod migrations total) and **`V56__dev_ai_drafts_seed.sql`** (`38` dev migrations total, adding `SELECT setval('ai_drafts_id_seq', COALESCE((SELECT MAX(id) FROM ai_drafts), 1))` and leaving `candidate_profiles.summary`, `visibility`, and `portfolio_projects.description` untouched).
  - Resolved all `7` backend `UU` merge conflicts (`AiGovernanceIntegrationTest`, `CompanyMigrationIntegrationTest`, `DefaultProfileIntegrationTest`, `InternshipMigrationIntegrationTest`, `ProfileSeparationIntegrationTest`, `RecruitmentMigrationIntegrationTest`, `SecurityHardeningIntegrationTest`) and updated `CvMigrationIntegrationTest`, `SelfAssessmentMigrationIntegrationTest`, `StaffProfileReviewIntegrationTest`, `OpenApiCoverageIntegrationTest`, and `RoutePolicyRegistryTest` for `21` prod / `38` dev migrations and `89` paths / `103` operations + `4/4` `public-jobs`.
- **LMS Defect Fixes & Hardening**:
  - **Verified Skills Only (`CandidateCvAiServiceImpl#skillFacts`)**: Skips any `SkillScore` where `getVerifiedScore() == null`; self-declared-only skills (`verified = false`) never enter `CvAiSnapshot.skills()` or prompt context.
  - **Candidate-Only Fabrication Allowlist (`AiFabricationValidator`)**: Removed `context.jobSkills()` from `haystack()` so unprofiled JD skills still trigger `UNSUPPORTED_CLAIM`, filtered `snapshot.skills()` defensively by `Skill::verified`, and added `tech("React", "react")` to `TECH_TERMS` matching `reactjs -> react` normalization.
  - **Single-Use Concurrency & Narrow Mutator**: Removed `@Repository` on `AiDraftRepository`, added `@Lock(LockModeType.PESSIMISTIC_WRITE)` query `findByIdAndUserIdForUpdate`, added `CandidateProfile#updateSummary(String summary, OffsetDateTime now)`, and proved parallel `POST /api/v1/ai-drafts/{id}/accept` racing strictly yields one `200` and one `409 AI_DRAFT_ALREADY_RESOLVED`.
  - **OpenAPI `history()` Schema (`AiCvDraftController`)**: Removed invalid `@Content(schema = @Schema(implementation = AiDraftResponse.class))` override on `@ApiResponse(responseCode = "200")` so SpringDoc generates `PageResponseAiDraftResponse`.
- **Backend Test & Static Analysis Results**:
  - Full Maven Suite (`.\mvnw.cmd spotless:check spotbugs:check clean test`): **`139` test classes, `1,712` tests run, `0` failures, `0` errors, `0` skipped** (`BUILD SUCCESS`), including `AiCvDraftIntegrationTest` (`10` tests), `AiFabricationValidatorTest` (`11` tests, including Gate 2 Challenger fixes for 4+ digit / thousands-separator / decimal-comma numeric boundaries, `ASP.NET`/`VB.NET` `.NET` normalization, and symmetric tech aliases), `AiCvPromptBuilderTest` (`5` tests), and `AiCvDraftMigrationIntegrationTest` (`3` tests).
  - `spotless:check`: **`620/620` files clean** (`0` violations, `PASS`).
  - `spotbugs:check`: **`0/0` bugs** (`PASS`).
  - SQLFluff (`sqlfluff/sqlfluff:4.5.0` on `V55` and `V56`): **`All Finished!` (`0` issues, `PASS`)**.
  - Real Language Servers: `redhat.java` JDT.LS (**`23` files, `0/0`**) and `vmware.vscode-spring-boot` SpringBoot.LS (**`8` files, `0/0`**).

---

## 2. Frontend Direction A, A11y & Bundle Budgets (M2)

- **Conflict Resolution & Direction A Refactor (`AiDraftDialog.tsx`, `MyCvsPage.tsx`, `cvApi.ts`, `cv.css`)**:
  - Resolved `UU` conflicts in `cvApi.ts` and `MyCvsPage.tsx` preserving 100% of `origin/develop` (`catalogState` union, `pendingDelete` + `DeleteCvDialog`, `isItemChecked`, `.trim()`, `catalogStatus` loading/error UI) and removing the duplicate `import '../cv.css'`.
  - Refactored `AiDraftDialog.tsx` to shared Direction A `.rj-*` primitives (`.rj-dialog-backdrop`, `.rj-dialog`, `.rj-dialog-header`, `.rj-alert-danger` with `<strong className="rj-error-state-prefix">Lỗi:</strong>`, `.rj-split-console.rj-split-50-50`, `.rj-surface-card--inset`, `.rj-surface-card`, `.rj-alert-warning`, `.rj-badge-*`, `.rj-dialog-actions`), `formatDisplayDate`, `useScrollLock`, `handleDialogTabTrap`, `restoreDialogFocus`, `skipRestoreFocusRef`, `inFlightRef`, `abortRef`, and `(?<!\d)...(?!\d)` numeric boundary highlighting sorted longest-first.
  - Placed `"AI viết giúp"` project buttons outside `<label class="hs04-item">` as siblings inside `<li class="rj-stack-xs">` with `>= 44x44 px` mobile tap targets (`0` raw color literals, `0` `window.confirm`/`alert`, `0` emoji).
  - Removed ~300 lines of legacy `.hs04-ai-*` CSS from `cv.css`, keeping only `.hs04-ai-dialog`, `.hs04-ai-text`, and `.hs04-ai-warn`.
- **Frontend Build, Contrast & Vitest Results**:
  - ESLint & TypeScript (`npm run lint --prefix frontend`, `npm run typecheck --prefix frontend`): **`0` errors** (`PASS`).
  - Prettier check on touched FE files: **`0` issues** (`PASS`).
  - Vitest (`npm run test --prefix frontend -- --run`, **3 consecutive runs**): **`77/77` test files, `964/964` tests PASS** (`0` `act()` warnings; `AiDraftDialog.test.tsx`: `13` tests including Unicode word boundary / decimal comma / `1500` boundary / safe tech aliases; `MyCvsPage.test.tsx`: `17` tests including repeated `SUMMARY` accept focus-banner persistence and `headline` fallback when `summary` is blank, resolving the Gate 2 Challenger Vitest focus race).
  - Production CSS `gzip -9`: **`31,737 B`** (`<= 31,744 B` budget, `PASS`).
  - Entry JS `gzip -9`: **`90,110 B`** (`<= 105 kB` budget, `PASS`).
  - `node scripts/compute-contrast.mjs`: **`149/149` pairs PASS**.

---

## 3. Fresh Docker Stack E2E (`:00` Single-Window) (M3-E2E)

- Resolved `UU` conflict in `e2e/tier1-features/test_openapi_docs.test.mjs` (**`89` paths / `103` operations** on `/api/api-docs` + **`4/4`** on `/api/api-docs/public-jobs`).
- Added `e2e/tier1-features/test_ai_cv_drafts.test.mjs` (`5` cases: `TC-T1-AI02-01..05` covering RBAC/IDOR/`MUST_CHANGE_PASSWORD`, invalid section/project/closed JD validation + open `jobId=4`, `SUMMARY` verified-only draft with `Kubernetes`/`30` warnings + accept updating profile/CV/PDF + `409` replay, `PROJECT` discard + `409` replay + accept, 1-based history pagination + `V56` seed rows, and `after()` state restoration), registered as suite `37` in `e2e/run-all.mjs` and documented in `e2e/README.md`.
- Full Opaque-Box E2E (`node e2e/run-all.mjs` on fresh Docker stack at `:00`, cleanly torn down with `docker compose down -v`):
  - **M3-E2E Run**: **`37/37` suites, `394/394` test cases, `3,116/3,116` assertions, `18,664` lines in `50.06s`** (`< 55s` single rate-limit window; `TC-T1-UT01-15` skipped awaiting Phase 2 `CvPort` adapter).
  - **Final Gate 1 Run (at `:00.133`)**: **`37/37` suites, `394/394` test cases, `3,116/3,116` assertions** ALL PASS in **`57.57s`**.
- **Repository Gate Runners & Final Gate 2 Reviews**:
  - `.\check.ps1`: **`26/26 PASS`** (`17m33s`).
  - `./check.sh`: **`26/26 PASS`** (`19m02s`).
  - Gate 2 Reviewer: **PASS**; Gate 2 Challenger (after TDD repair rounds `M1-Repair` + `M2-Repair`): **PASS**.

---

## 4. Agent Config Sync & Documentation Linters (M3-Docs)

Executed from repository root (`rikkei-jobs`):

```text
node scripts/sync-agent-config.mjs --check   -> PASS: Agent config mirrors strictly synchronized (175/175), exit 0
node scripts/validate-agent-config.mjs      -> Checks 1 through 10: ALL GREEN (223 artifacts, 278 markdown files), exit 0
node scripts/check-gate-sync.mjs            -> [PASS] 29 unique gate definitions (26 active + 3 fallbacks), 23 CI checks, 25 Docker CI harness gates, exit 0
node scripts/check-version-drift.mjs        -> [PASS] All 34 monitored manifest versions match docs/03-version-table.md, exit 0
npx --yes markdownlint-cli2@0.24.0 (docs)   -> Summary: 0 error(s), exit 0
npx --yes cspell@10.4.1 (repo scope)        -> 0 issues found, exit 0
git diff --check -- docs agent-config .claude .gemini cspell.json -> exit 0
```

---

## 5. Live Antigravity Built-in `/browser` Verification

**`HOST-VERIFIED PASS (2 Batches: 535ae13b, 984cff6a)`** — Executed against the live clean Docker stack (`http://127.0.0.1:3000`):

- **Runtime Hygiene**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`**.
- **Batch 1 (`535ae13b` — Unauth Guard, Direction A, `SUMMARY` & `PROJECT` AI Flows, PDF Delta)**:
  - Unauthenticated `/candidate/cvs` redirected cleanly to `/login`.
  - Direction A layout verified (`302` `.rj-*` classes, full Vietnamese diacritics, `0` emoji); baseline exported PDF measured `38,912 B`.
  - `SUMMARY` `.rj-dialog` verified: 2-column compare (`Hiện tại | AI đề xuất`), yellow `<mark>` highlights for `["Kubernetes", "30"]`, `V56` draft history (`ACCEPTED` & `DISCARDED`), `Tab`/`Shift+Tab` focus trap, and `Escape` restoring focus to the trigger button.
  - `Viết lại` (`POST /ai-write -> 201`) -> `Bỏ` (`POST /discard -> 200 DISCARDED`, CV content unchanged).
  - `Dùng bản này` #1 (`POST /accept -> 200`, `role="status"` banner focused, live Preview updated & exported PDF grew `38,912 B -> 39,756 B` `+844 B`); consecutive `Dùng bản này` #2 kept focus on `role="status"` banner.
  - `PROJECT` `"AI viết giúp"` triggers verified outside `<label>` (`insideLabelCount: 0`), with both `Bỏ` and `Dùng bản này` succeeding cleanly.
- **Batch 2 (`984cff6a` — R2 Interactions, Responsive Matrices, Regression & OpenAPI)**:
  - Full R2 interaction checks (left/right/double click, scroll, keyboard, reload/back/forward): `0` errors.
  - `/candidate/cvs` **16/16** viewport+theme matrix (`320..1920 px` + `200%` zoom, Light & Dark): `0` horizontal overflow and `0` overlap.
  - `.rj-dialog` **8/8** matrix (`320`, `375`, `640x450`, `1280` across Light & Dark): all `8/8` fit cleanly inside viewport with `0` overlap.
  - Cross-feature regression checks on `HS-05`, `HS-04`, and `HS-06`: `0` errors.
  - Swagger UI `/api/docs` rendered **`103` opblocks**, `/api/api-docs` exposed **`89` paths / `103` operations**, and `/api/api-docs/public-jobs` exposed **`4` paths / `4` operations**.
