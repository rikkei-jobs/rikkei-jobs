# DG-03 (`T023BE4`) Verification Evidence

- **Branch**: `feature/t023be4-Verified-Score` (merged cleanly with `origin/develop`, uncommitted)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status**: M1 (`+ M1-ReviewerPolish`) **PASS** (`148` classes / `1,833` tests), M2 (`+ M2-ChallengerFix`) **PASS** (`81` files / `1,001` tests x3, CSS `31,737 B <= 31,744 B`), M3-E2E **PASS** (`40/40` suites, `413` cases, `3,460` assertions, `20,677` lines), M3-Docs **PASS**, and **`HOST-VERIFIED PASS (2 Batches: 5ff07e97, fc657dcc)`**.

---

## 1. Backend, Flyway (`V61`/`V62`), Rule 13/14 & Real LSP (M1)

- **Flyway Renumbering (`V31/V32 -> V61/V62`)**:
  - `origin/develop` occupies `V1..V60` (`23` prod / `42` dev migrations) with `outOfOrder = false`. Deleted legacy `V31`/`V32` and created **`V61__create_composite_competency_and_badges.sql`** (**`24` prod migrations**) and **`V62__dev_composite_competency_seed.sql`** (**`44` dev migrations**, preserving `HS-01`/`DT-01`/`DT-02`/`DT-03` baselines and seeding 1 closed historical `score_adjustments` audit row for `candidate1`).
  - Updated all `13` existing migration tests and added `CompositeCompetencyMigrationIntegrationTest` (`3` tests verifying `24` prod / `44` dev migrations, zero cross-module FKs, sequence advancement, partial unique indexes, CHECK constraints, sequential upgrade from `V59`/`V60`, and direct SQL idempotency).
- **Rule 13 & Rule 14 Hardening**:
  - **Cross-Module Seams (Rule 14)**: Removed direct `assessment`/`company` entity & repository imports from `CompositeCompetencyService` and `BadgeEvaluationService`, routing through `SkillCatalogService`, `JobQueryService`, `IdentityPublicService#existsById`, and `CandidateInternshipProvider` (`CandidateInternshipView` extended with `BigDecimal finalScore` + delegating 6-arg constructor, populated by `CandidateInternshipProviderImpl`).
  - **Entities, Records & Hygiene (Rule 05 / Rule 13)**: Fixed DTO package mismatch and converted `ScoreAdjustmentRequest`, `BadgeResponse`, and `BadgeRuleDto` to immutable Java `record`s; migrated `UserBadge` PK to `BIGSERIAL` (`@GeneratedValue(strategy = GenerationType.IDENTITY)`, deleted `UserBadgeId.java`, deterministic sort `findByUserIdOrderByGrantedAtDescIdDesc`); changed `ScoreAdjustment` scores to `BigDecimal` (`scale = 2`) and `skillId` to `Integer`; removed `@Repository` from `candidate/repository/` (`0/22` matching `origin/develop`); mapped `Badge.rule` as JSON `String` parsed via `BadgeRuleParser` (`ObjectMapper`).
  - **Concurrency, Flushing & N+1 (Rule 13)**: Added `CandidateSkillLockService#acquireUserLock` + `saveAndFlush` before inserting replacement active adjustments under `uq_score_adjustments_active`; updated `CompositeCompetencyService#recomputeComposite` to merge `existingScores.keySet()` and batch-persist (`saveAll`/`deleteAll`) so `DELETE` on `0`-evidence skills leaves zero orphan `skill_scores`; batch-loaded all badge inputs before iterating in `BadgeEvaluationService`.
  - **HS-05 Two-Key Door & OpenAPI (Rule 07)**: Enforced `existsByUserIdAndPublicProfileTrueAndVisibility(..., ProfileVisibility.PUBLIC)` in both `SkillProfileService` (`/skills`, `/competency`) and `CandidateBadgeService` (`/badges`); registered all 5 `DG-03` operations in `RoutePolicyRegistry` (`/me/competency` before `/{userId}/competency`, plus `PUT`/`DELETE` `/api/v1/admin/users/{id}/skills/{skillId}/score`) with complete `@Operation`/`@ApiResponse` (`400`/`401`/`403` + `MUST_CHANGE_PASSWORD`/`404`).
  - **Reviewer Polish (`M1-ReviewerPolish`)**: Added `StaffProfileReviewIntegrationTest#previewSkillsMatchHrSkillsIncludingSourceContributionsAndManuallyAdjusted` verifying `sourceContributions` & `manuallyAdjusted` parity (`+1` test -> `1,833` total) and corrected 2 `LOW` test comment annotations.
- **Measured Backend Evidence (M1)**:
  - Full Maven Suite (`.\mvnw.cmd spotless:check spotbugs:check clean test`): **`148` `*Test.java` classes, `1,833` tests PASS** (`0` failures/errors/skipped; including `CompositeCompetencyServiceTest` `5`, `BadgeEvaluationServiceTest` `3`, `ScoreAdjustmentServiceTest` `4`, `CompositeCompetencyIntegrationTest` `3`, `CompositeCompetencyMigrationIntegrationTest` `3`, `StaffProfileReviewIntegrationTest` parity check, and updated 6 `HS-01` tests `80.33` / `84.07` / `83.67` / `11.67` / `-25.33` / `GapAnalysisIntegrationTest`).
  - OpenAPI (`dev` profile only): **`97` paths / `114` operations** on `/api/api-docs` + **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (`OpenApiCoverageIntegrationTest` PASS).
  - `spotless:check`: **`683` files clean** (`PASS`).
  - `spotbugs:check`: **`0/0` bugs** (`PASS`).
  - Real Language Servers: `redhat.java` JDT.LS (**`21` files, `0/0`**) and `vmware.vscode-spring-boot` SpringBoot.LS (**`22` files, `0/0`**).

---

## 2. Frontend Direction A & Bundle Budgets (M2)

- **Legacy Removal & Direction A Upgrade**:
  - Restored `frontend/src/features/candidate/skillProfile.css` to `origin/develop` (`471` lines), discarding 206 lines of legacy `.sp-*` CSS and invented tokens (`--rj-color-divider`, `--rj-color-surface`, `--rj-color-border`, `--rj-color-text`).
  - Upgraded `BadgeStrip.tsx` (curated `<Icon />` with `0` emoji/`★`/`×`, `.rj-btn` + `.rj-badge-neutral`, portaled `.rj-dialog` modal with `useScrollLock`, `handleDialogTabTrap`, `restoreDialogFocus`, backdrop close), `SkillItem.tsx` (`.rj-list-reset`, `.rj-surface-card--inset` source contributions, `.rj-badge.rj-badge-info`), and `SkillProfilePage.tsx` (preserved Direction A shell, integrated `OverallCompetency` card + `BadgeStrip` at `headingLevel === 1 ? 2 : 3`, preserved non-`AuthProvider` tests via `isAuthenticated || userId != null` guard).
  - **Challenger Fix (`M2-ChallengerFix`)**: Updated `SkillProfilePage.tsx` (`isOwnProfile`) so passing a `userId` prop for another user calls `fetchUserSkills(resolvedUserId)` instead of `fetchMySkills()` and hides the `"Tính lại từ dữ liệu học tập"` recompute button, verified in `SkillProfilePage.test.tsx`.
- **Measured Frontend Evidence (M2)**:
  - Vitest (`3` consecutive runs): **`81` test files, `1,001` tests PASS** (`3/3` runs, `0` `act()` warnings; including `SkillProfilePage.test.tsx` `17`, `BadgeStrip.test.tsx` `3`).
  - Production CSS `gzip -9`: **`31,737 B`** (`<= 31,744 B` budget, **`+0 B`** vs `origin/develop`, `PASS`).
  - Entry JS `gzip -9`: **`90,215 B`** (`<= 105,000 B` budget, `PASS`).
  - `node scripts/compute-contrast.mjs`: **`149/149` pairs PASS**.

---

## 3. Fresh Docker Stack E2E (`M3-E2E`)

- **Status**: **PASS** — Full opaque-box E2E (`node e2e/run-all.mjs` on clean Docker Compose stack):
  - **`40/40` suites, `413/413` test cases, `3,460/3,460` assertions (`20,677` lines) PASS** (`TC-T1-UT01-15` skipped awaiting Phase 2 `CvPort` adapter).
  - Includes `e2e/tier1-features/test_composite_competency_badges.test.mjs` (`TC-T1-DG03-01..06`, **`6` tests, `114` assertions** PASS, restoring default `score_weights`, `user_badges`, `score_adjustments`, and `skill_scores` in `after()`).
  - Updated `e2e/tier1-features/test_openapi_docs.test.mjs` (`TC-T1-DOCS-01..06`, verifying **`97` paths / `114` operations** + **`4/4` `public-jobs`**) and `e2e/tier2-boundaries/test_rbac_matrix_boundaries.test.mjs` (`TC-T2-RBAC-17`, verifying `401`/`403`/`404` across all 5 `DG-03` endpoints).

---

## 4. Agent Config Sync & Documentation Linters (`M3-Docs`)

- Updated `docs/dg-03/PHASE0_ACK.md` (added `Re-read:` lines for Change Group `M2`, `M3-Docs`, `M1-Hs06ParityFix`, `M3-Docs-E2ESync`, `M1-ReviewerPolish`, `M2-ChallengerFix`, `M3-Docs-FinalSync`, and `M3-Docs-BrowserPass`), `docs/01-architecture-overview.md` (`Candidate Profile` tables + Section `4.12` EN/VI), `agent-config/rules/10-testing-strategy.md` (synced to `.claude/rules/10-testing-strategy.md` and `.gemini/rules/10-testing-strategy.md`, `175/175`), `cspell.json` (`reweighted`), and authored `docs/dg-03/{README,VERIFICATION,ROUND_REPORT,PR_DESCRIPTION}.md`.
- Executed from repository root (`rikkei-jobs`):

```text
node scripts/sync-agent-config.mjs --check   -> PASS: Agent config mirrors strictly synchronized (175/175), exit 0
node scripts/validate-agent-config.mjs      -> Checks 1 through 10: ALL GREEN (223 artifacts, 298 markdown files), exit 0
node scripts/check-gate-sync.mjs            -> [PASS] 29 unique gate definitions (26 active + 3 fallbacks), 23 CI checks, 25 Docker CI harness gates, exit 0
node scripts/check-version-drift.mjs        -> [PASS] All 34 monitored manifest versions match docs/03-version-table.md, exit 0
npx --yes "markdownlint-cli2@0.24.0" "**/*.md" "#**/node_modules/**" "#**/target/**" "#**/dist/**" "#**/.agents/**" -> Linting: 304 files, Summary: 0 issues in 0 files, exit 0
npx --yes --package "cspell@10.4.1" --package "@cspell/dict-vi-vn@3.0.7" cspell --no-progress "**/*.{md,java,ts,tsx,js,mjs,sql,yml,json,jsonc}" -> Files checked: 1275, Issues found: 0 in 0 files, exit 0
git diff --check -- docs agent-config .claude .gemini cspell.json -> exit 0
```

---

## 5. Live Antigravity Built-in `/browser` Verification

- **Status**: **`HOST-VERIFIED PASS (2 Batches: 5ff07e97, fc657dcc)`** — Executed against clean Docker Compose stack (`http://127.0.0.1:3000`):
  - **Runtime Hygiene**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`**.
  - **Batch 1 (`5ff07e97` — Auth Guard, Direction A UI, Badge Modal, 3-Source Breakdown & Target Competency)**:
    - Unauthenticated `/candidate/skills` redirected cleanly to `/login`.
    - Rendered **100% Direction A** (`427` `.rj-*` classes, `0` emoji/`★`/`×`/`.sp-badge-revoked`).
    - Before target selection, overall competency rendered `— /100`; `BadgeStrip` rendered `Hoàn thành IOC`, and clicking it opened the portaled `.rj-dialog` modal (`Tab`/`Shift+Tab` trap, `Escape`, backdrop close -> focus restored cleanly to trigger button).
    - Expanding `Lập trình Java` (`JAVA = 80.33`) rendered the 3-source contribution breakdown matching the hand calculation (`LMS 76.67`, `30%`, `+30.67`; `Bài thi 80`, `20%`, `+21.33`; `Thực tập IOC 85`, `25%`, `+28.33`).
    - After selecting `DT-01` target `Java Backend Fresher`, `Chỉ số năng lực chung` updated to **`57.84 / 100`** (`Khá` / `INTERMEDIATE`), and clicking the recompute button returned HTTP `200`.
  - **Batch 2 (`fc657dcc` — R2 Interactions, 16-Point Responsive Matrix, HS-06 Parity, Regressions & OpenAPI)**:
    - Full R2 interactions (`clicks`, scroll, keyboard, reload/back/forward): `0` errors.
    - **`16/16` PASS** viewport+theme matrix (`320..1920 px` + `200%` zoom `640x450`, Light & Dark): `0` horizontal overflow, `0` overlap across header/`<h1>`/cards and internal `Chỉ số năng lực chung`/`BadgeStrip`/`Đóng góp nguồn`/`.rj-dialog` elements at `320/375px`.
    - `staff1` `HS-06` profile review preview verified parity (`sourceContributions`, `80.33`, contact masked with `0` email/phone leaked).
    - Cross-feature regression checks on `/candidate/learning`, `/candidate/cvs`, and `/candidate/profile`: `0` errors.
    - Swagger UI `/api/docs` exposed **`97` paths / `114` ops** + **`4/4` `public-jobs`**.
