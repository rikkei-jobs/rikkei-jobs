# DT-03 (`T023D55`) Verification Evidence

- **Branch**: `feature/T023D55-learning-path` (merged with `origin/develop` `fe0ca68`, uncommitted)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status**: **ALL GATES PASS** — M1 (`+ M1-ChallengerFix`), M2 (`+ M2-ChallengerFix`), M3-E2E (`39/39` suites, `406` cases, `3,331` assertions), M3-Docs, and **`HOST-VERIFIED PASS (2 Batches: 29b928bf, d44ab485)`**.

---

## 1. Backend, Flyway (`V59`/`V60`), Rule 13/14 & Real LSP (M1)

- **Flyway Renumbering (`V45/V46 -> V59/V60`)**:
  - `origin/develop` (`fe0ca68`) occupies `V1..V58` (`22` prod / `40` dev migrations) with `outOfOrder = false`. Deleted legacy `V45`/`V46` and created **`V59__learning_paths.sql`** (**`23` prod migrations**) and **`V60__dev_learning_path_seed.sql`** (**`42` dev migrations**, `ON CONFLICT DO NOTHING`, `SELECT setval(...)`, `9` dev users preserved, `candidate1` & `candidate2` seeds isolated from `DT-01`/`DT-02` assertions).
- **Rule 13 & Rule 14 Hardening**:
  - **Persistence Split & TOCTOU Fix (`LearningPersistenceService`)**: `LearningService` carries zero `@Transactional` annotations and zero repository fields. `LearningService#generateLearningPath` fetches optional `GET /lms/courses` outside TX, then `LearningPersistenceService#saveGeneratedPath` acquires `CandidatePublicService#acquireCandidateSkillLock` (`pg_advisory_xact_lock`) **before** calling `getGapSnapshot(userId)`.
  - **Target Evaluation & Auto-Archive Event (`CandidatePublicService`, `CandidateTargetChangedEvent`)**: Added `getTargetEvaluation(userId, targetType, targetId)` and batch `getTargetSummaries(targets)` so `GET /api/v1/me/learning-path` never throws `404` when `candidate_targets` is absent. `GapAnalysisService#chooseTarget` uses `@Transactional(rollbackFor = Exception.class)` + `saveAndFlush` and publishes `CandidateTargetChangedEvent` handled synchronously (DB-only) by `LearningTargetChangeListener#onTargetChanged`.
  - **`@Version` No-Op Guard & Spring Data Hygiene**: `LearningPathStep#syncWithEnrollment` returns `boolean changed` so unchanged status/`doneAt` syncs do not bump `@Version`. Removed `@Repository` from `LearningPathRepository` and `LearningPathStepRepository`.
  - **Gate 2 Challenger Fix (`M1-ChallengerFix`)**: Added `candidatePublicService.acquireCandidateSkillLock(userId)` (`pg_advisory_xact_lock`) inside `LearningPersistenceService#saveNewEnrollment` (verified with `InOrder` ordering in `LearningServiceTest`) and removed leftover Eclipse/JDT workspace files (`backend/.classpath`, `backend/.project`, `backend/.settings/`).
- **Measured Backend Evidence (M1)**:
  - Full Maven Suite (`.\mvnw.cmd spotless:check spotbugs:check clean test`): **`143` Surefire test classes, `1,785` tests PASS** (`0` failures/errors/skipped; including `LearningServiceTest` `24`, `LearningControllerIntegrationTest` `18`, `LearningPathMigrationIntegrationTest` `3`).
  - OpenAPI (`dev` profile only): **`93` paths / `109` operations** on `/api/api-docs` + **`4` paths / `4` operations** on `/api/api-docs/public-jobs`.
  - `spotless:check`: **`658` files clean** (`PASS`).
  - `spotbugs:check`: **`0/0` bugs** (`PASS`).
  - Real Language Servers: `redhat.java` JDT.LS (**`36` files, `0/0`**) and `vmware.vscode-spring-boot` SpringBoot.LS (**`24` files, `0/0`**).

---

## 2. Frontend Direction A, 2-Layer Radar & Bundle Budgets (M2)

- **Legacy Removal & Direction A Upgrade**:
  - Accepted deletion of `frontend/src/features/learning/learning.css` (`UD`), removing all legacy Blue/sidebar rules and custom styles.
  - Upgraded `LearningPathSection.tsx` and `CandidateLearningPage.tsx` to 100% shared Direction A `.rj-*` primitives: circular `%` readiness ring (`role="progressbar"`), path progress bar, 2-layer SVG radar (`viewBox="0 0 460 320"` with `overflow: hidden` — avoiding `.rj-competency-radar-svg` to keep `0` clipping/overflow at `320px`/`375px`/`200%` zoom — plus accessible bar fallback when `< 3` skills and keyboard/click detail box), step timeline (`Ghi danh` / `Tiếp tục học`), `100%` completion celebration banner, `Lịch sử lộ trình` (`ARCHIVED`), `404` CTA to `/candidate/gap-analysis`, and 2-way sync (`pathSyncKey`/`suggestionsSyncKey`) with `CourseSuggestionsSection.tsx`.
  - **Gate 2 Challenger Fix (`M2-ChallengerFix`)**: Updated `LearningPathSection.tsx` flex wrapping (`flex: '1 1 16rem'` / `'1 1 13rem'`) to prevent badge squeeze/overlap at `320px`/`375px` viewports, separated `selectedRadarSkillId` / `hoveredRadarSkillId` / `focusedRadarSkillId` state so `onFocus` and `onClick` no longer conflict, and standardized radar gap badge copy to `Thiếu X điểm` (`CSS gzip -9 = 31,737 B` unchanged).
- **Measured Frontend Evidence (M2)**:
  - Vitest (`3` consecutive runs): **`80` test files, `994` tests PASS** (`3/3` runs, `0` `act()` warnings; `LearningPathSection.test.tsx` `12`, `CourseSuggestionsSection.test.tsx` `17`, `CandidateLearningPage.test.tsx` `1`).
  - Production CSS `gzip -9`: **`31,737 B`** (`<= 31,744 B` budget, **`+0 B`** vs `origin/develop`, `PASS`).
  - Entry JS `gzip -9`: **`90,208 B`** (`<= 105,000 B` budget, `PASS`).
  - `node scripts/compute-contrast.mjs`: **`149/149` pairs PASS**.

---

## 3. Fresh Docker Stack E2E (`M3-E2E`)

- **Status**: **PASS** — Full opaque-box E2E (`node e2e/run-all.mjs` on clean Docker Compose stack):
  - **`39/39` suites, `406/406` test cases, `3,331/3,331` assertions (`19,882` lines) PASS** (`TC-T1-UT01-15` skipped awaiting Phase 2 `CvPort` adapter).
  - Includes `e2e/tier1-features/test_learning_path.test.mjs` (`TC-T1-DT03-01..06`, **`6` tests, `130` assertions** PASS, with `after()` cleanup restoring `V60` seed state + `mock/reset` + `recompute`).
  - Verified API-only reference cases for upcoming `/browser` checks: **`TC-T1-DT03-01..06`**, **`TC-T1-DOCS-01..06`** (`93` paths / `109` ops + `4/4` `public-jobs`), **`TC-T2-RBAC-01/04/16`**, and **`TC-T1-DT02-01..05`**.

---

## 4. Agent Config Sync & Documentation Linters (`M3-Docs`)

- Deleted `2` obsolete legacy screenshots (`docs/images/dt-03-learning-path-seeded.png` and `docs/images/dt-03-learning-path-generated.png`).
- Updated `docs/dt-03/PHASE0_ACK.md` (added `Re-read:` lines for Change Group `M2` and `M3-Docs`), `docs/dt-03/PR_DESCRIPTION.md` (removed robot emoji, removed dead screenshot links, removed plaintext password, synced `V59/V60`, `23/42`, `93/109`, Direction A `31,737 B`), `docs/01-architecture-overview.md` (`V59` + Section `4.11` EN/VI), `agent-config/rules/10-testing-strategy.md` (synced to `.claude/rules/10-testing-strategy.md` and `.gemini/rules/10-testing-strategy.md`, `175/175`), and authored `docs/dt-03/{README,VERIFICATION,ROUND_REPORT}.md`.
- Executed from repository root (`rikkei-jobs`):

```text
node scripts/sync-agent-config.mjs --check   -> PASS: Agent config mirrors strictly synchronized (175/175), exit 0
node scripts/validate-agent-config.mjs      -> Checks 1 through 10: ALL GREEN (223 artifacts, 293 markdown files), exit 0
node scripts/check-gate-sync.mjs            -> [PASS] 29 unique gate definitions (26 active + 3 fallbacks), 23 CI checks, 25 Docker CI harness gates, exit 0
node scripts/check-version-drift.mjs        -> [PASS] All 34 monitored manifest versions match docs/03-version-table.md, exit 0
npx --yes "markdownlint-cli2@0.24.0" "**/*.md" "#**/node_modules/**" "#**/target/**" "#**/dist/**" "#**/.agents/**" -> Linting: 299 files, Summary: 0 issues in 0 files, exit 0
npx --yes --package "cspell@10.4.1" --package "@cspell/dict-vi-vn@3.0.7" cspell --no-progress "**/*.{md,java,ts,tsx,js,mjs,sql,yml,json,jsonc}" -> Files checked: 1240, Issues found: 0 in 0 files, exit 0
git diff --check -- docs agent-config .claude .gemini cspell.json -> exit 0
```

---

## 5. Live Antigravity Built-in `/browser` Verification

- **Status**: **`HOST-VERIFIED PASS (2 Batches: 29b928bf, d44ab485)`** — Executed against clean Docker Compose stack (`http://127.0.0.1:3000`):
  - **Runtime Hygiene**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`**.
  - **Batch 1 (`29b928bf` — Auth Guard, CTA, Direction A, 2-Layer Radar, Target Switch & 2-Way Sync)**:
    - Unauthenticated `/candidate/learning` redirected cleanly to `/login`.
    - `candidate3` empty state (`404`) rendered CTA `/candidate/gap-analysis` -> selected `Java Backend Fresher` -> generated `5` mandatory steps sorted by gap descending (`70.00 -> 5.00`).
    - `candidate1` rendered **100% Direction A** (`232` `.rj-*` classes, `0` `.learn-*`), `71%` circular readiness ring, `ARCHIVED` history (`20%`), and 2-layer SVG radar (`required` dashed vs `current` solid). First click on radar vertex set `aria-pressed="true"` and populated `.rj-radar-detail-box` (confirming `onFocus`+`onClick` conflict fix); second click toggled `aria-pressed="false"`. Switching target archived the old path into `ARCHIVED`; clicking `Ghi danh` synchronized 2-way to `Đang học 0%` and `Đã ghi danh`.
    - `candidate2` rendered `DONE` step (`100%` completion) + celebration banner.
    - *Honest non-blocking observation*: Activating a radar vertex solely via `Enter`/`Space` without mouse hover toggles `aria-pressed="true"`, while `.rj-radar-detail-box` does not auto-populate until hover.
  - **Batch 2 (`d44ab485` — R2 Interactions, 16-Point Responsive Matrix, Regressions & OpenAPI)**:
    - Full R2 interactions (clicks, scroll, keyboard, reload/back/forward): `0` errors.
    - `/candidate/learning` **`16/16` PASS** viewport+theme matrix (`320..1920 px` + `200%` zoom `640x450`, Light & Dark): `0` horizontal overflow, `0` overlap across header/`<h1>`/cards/`%` ring/step badges, and `0` clipping/overflow on Radar SVG labels at `320/375px`.
    - Cross-feature regression checks on `/candidate/gap-analysis`, `/candidate/cvs`, and `/candidate/profile`: `0` errors.
    - Swagger UI `/api/docs` exposed **`93` paths / `109` ops** + **`4/4` `public-jobs`**.
