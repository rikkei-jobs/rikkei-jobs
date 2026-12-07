# Phase 0 Acknowledgement — Round UIUX-SCALE

- **Round**: `UIUX-SCALE`
- **Commit Prefix**: `UIUX:`
- **Branch**: `feature/uiux-compact-scale` (prepared from `develop` `816a7d0`, PR #25 `DG-04` and PR #29 `NT-05` merged)
- **Phase 0 HEAD**: `816a7d0` (`Merge pull request #29 from rikkei-jobs/feature/t022c02-ket-noi-du-lieu`)
- **Scope**: Desktop compact scale (`87.5%` root under `@media (min-width: 1024px) and (pointer: fine)`), `px`-to-`rem`/token refactor, `12px` text floor (`max(rem, 12px)`), real dense mode for `HR`/`STAFF`/`ADMIN`, `1360px` container balance, mobile/touch preservation, and S8 docs/rules/skills alignment (`S1`–`S11`), leaving all changes uncommitted.

## 1. Exact List of Files Read

### Authoritative Round Specifications

- `../.agents/PROMPT_BASE_RULES_EN.txt` (R0, R1, R2, R3)
- `../.agents/PROMPT_UISCALE_EN.txt` (Sections 0–6, Decisions S1–S11)

### Repository Entrypoints

- `CLAUDE.md`
- `GEMINI.md`
- `AGENTS.md`

### Enterprise Rules (`.claude/rules/`, all 16 files read in full)

1. `.claude/rules/01-project-context.md`
2. `.claude/rules/02-git-and-delivery.md`
3. `.claude/rules/03-safety-and-secrets.md`
4. `.claude/rules/04-honest-verification.md`
5. `.claude/rules/05-backend-java.md`
6. `.claude/rules/06-database-flyway.md`
7. `.claude/rules/07-security-rbac.md`
8. `.claude/rules/08-frontend-engineering.md`
9. `.claude/rules/09-frontend-design-bar.md`
10. `.claude/rules/10-testing-strategy.md`
11. `.claude/rules/11-docs-and-bilingual.md`
12. `.claude/rules/12-ci-and-quality-gates.md`
13. `.claude/rules/13-backend-data-access-performance.md`
14. `.claude/rules/14-backend-module-boundaries.md`
15. `.claude/rules/15-backend-observability-ops.md`
16. `.claude/rules/16-backend-integrations.md`

### Canonical `agent-config` Skills & Supporting Files Read in Full

- `agent-config/skills/using-rikkei-skills/SKILL.md`
- `agent-config/skills/writing-implementation-plans/SKILL.md`
- `agent-config/skills/executing-plans/SKILL.md`
- `agent-config/skills/test-driven-development/SKILL.md`
- `agent-config/skills/systematic-debugging/SKILL.md`
- `agent-config/skills/frontend-feature-slice/SKILL.md`
- `agent-config/skills/frontend-visual-design/SKILL.md` (and `references/token-tables.md`, `references/anti-ai-rubric.md`, `references/screenshot-protocol.md`)
- `agent-config/skills/frontend-accessibility-audit/SKILL.md` (and `references/a11y-checklist.md`)
- `agent-config/skills/frontend-taste-anti-slop/SKILL.md` (and `references/conflict-table.md`)
- `agent-config/skills/frontend-motion-design/SKILL.md`
- `agent-config/skills/frontend-iconography/SKILL.md`
- `agent-config/skills/docs-bilingual-update/SKILL.md`
- `agent-config/skills/writing-skills/SKILL.md`
- `agent-config/skills/ci-local-and-debug/SKILL.md`
- `agent-config/skills/verification-before-completion/SKILL.md`
- `agent-config/skills/handoff-to-team-lead/SKILL.md`

### Frontend, Docs & Tooling Files Inspected

- `docs/design/DESIGN_SYSTEM.md` (full, including Sections 6.3, 12, 13, 14)
- `frontend/src/App.tsx`
- `frontend/src/features/identity/config/routePolicies.ts`
- `frontend/src/features/identity/context/RoleShellContext.tsx`
- `frontend/src/features/identity/config/roleMenuConfig.ts`
- `frontend/src/features/identity/components/SharedAppLayout.tsx`
- `frontend/src/features/identity/context/AuthContext.tsx`
- `frontend/src/shared/api/httpClient.ts`
- `frontend/src/shared/components/Select.tsx`
- `frontend/src/shared/context/UnsavedChangesContext.tsx`
- `frontend/package.json`
- `.gitignore`, `README.md`, `cspell.json`, `.markdownlint-cli2.jsonc`
- `scripts/sync-agent-config.mjs`, `scripts/validate-agent-config.mjs`, `check.ps1`

## 2. Mandatory Working Method (Verbatim from `PROMPT_BASE_RULES_EN.txt` line 31)

```text
Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi.
```

## 3. Enterprise Rules (01–16): Concrete Constraints & Verification Proofs

| Rule | Concrete Constraint for UIUX-SCALE | How It Will Be Proved |
|---|---|---|
| `01-project-context` | Preserve pinned stack versions and modular architecture; touch only allowed paths (`frontend`, `docs`, `README.md`, `cspell.json`, `.gitignore`, and `agent-config` synced to mirrors). | `git status --short` shows only allowed paths; `node scripts/check-version-drift.mjs` exits 0; `package.json` and `pom.xml` diff is empty. |
| `02-git-and-delivery` | Stay on `feature/uiux-compact-scale`, keep Git strictly read-only (zero commit/push/stage/stash/restore/switch), leave all changes uncommitted, and propose 4 atomic English commits prefixed `UIUX:` (one per step). | `git branch --show-current` is `feature/uiux-compact-scale`; `git diff --cached --name-only` is empty; `git log -1 --oneline` remains `816a7d0`. |
| `03-safety-and-secrets` | Never open or print `.env`, `*.pem`, `first-key.pem`, `Tai lieu du an`, or `.vscode`; never write to `.agents/teamwork/` or leak machine paths; put raw baseline/after evidence in OS temp as instructed and remove no required evidence before acceptance. | Secret scan and machine-path scan in `./check.sh` and `.\check.ps1` pass with 0 findings. |
| `04-honest-verification` | Capture untouched baseline first; never claim PASS without running the command and reporting raw outputs; mark anything `/browser` cannot verify (e.g., coarse pointer `>= 1024px`, browser default font, PNG save if unsupported) honestly as `NOT VERIFIED`. | Raw outputs of `./check.sh`, `.\check.ps1`, 20 consecutive Vitest runs, bundle sizes, Docker E2E, and `/browser` measurements recorded verbatim. |
| `05-backend-java` | Backend Java source and `pom.xml` are strictly out of scope and unmodified. | `git diff -- backend/` is empty; `./mvnw test` keeps 1488 tests / 109 report files green inside `check.ps1`/`check.sh`. |
| `06-database-flyway` | Database migrations and dev seeds are strictly out of scope and immutable. | `git diff -- backend/src/main/resources/db/` is empty; Flyway migration tests remain green. |
| `07-security-rbac` | Keep all 5-role RBAC route policies, `RequireAuth`, `RequireRole`, and `httpClient.ts` auth/401/403 behavior intact; test 403 and expired-session states. | `RoutePolicies` and guards unchanged; `adversarial_security.test.tsx`, `guards.test.tsx`, and `/browser` 403/expired-session checks pass. |
| `08-frontend-engineering` | Keep strict TypeScript (`no any`, no `@ts-ignore`), single `httpClient.ts`, memory-only token storage, feature-slice barrels, and WCAG 2.2 AA compliance while converting `px` to `rem`/tokens and auditing JS pixel constants (S2). | `npm run lint --prefix frontend`, `npm run typecheck --prefix frontend`, `npm run build --prefix frontend`, and 20 consecutive `npm run test --prefix frontend -- --reporter=verbose` runs pass with 0 failures and 0 `act()` warnings. |
| `09-frontend-design-bar` | Enforce zero emojis, tokenized colors only, `<Icon name=... />` 24px grid, typography/diacritics `line-height >= 1.5`, motion budgets unchanged (S6/Section 4), zero horizontal overflow, and update `09-frontend-design-bar.md` in `agent-config` + mirrors for S8 desktop dense/airy sizes. | `node scripts/compute-contrast.mjs`, `node scripts/validate-agent-config.mjs`, `node scripts/sync-agent-config.mjs --check`, and `/browser` checks across 375/768/1024/1440/1536/1920 px (light & dark) pass. |
| `10-testing-strategy` | Keep existing stylesheet/layout test contracts green unmodified (`overlayLayeringContract.test.ts`, `StaffDataSyncPage.test.tsx` F6/F7, `MentorEvaluations.test.tsx`, e2e `test_round_b_*`); authorize assertion updates ONLY for sizes explicitly changed by S1–S11 (listed file by file, before/after). | 20 consecutive Vitest runs (659+ tests / 52+ files) + fresh Docker Compose `--env-file .env.example` `node e2e/run-all.mjs` (32 suites / 371 cases / 2592 assertions, 159 password logins, 57 SSO sign-ins) + `docker compose down -v` clean teardown pass. |
| `11-docs-and-bilingual` | Update `docs/design/DESIGN_SYSTEM.md` Sections 6.3 and 14 (fixing MENTOR to airy) and bilingual docs/skills cleanly with full Vietnamese diacritics, zero emojis, valid `markdownlint-cli2`, and clean `cspell` (registering legitimate terms in `cspell.json`). | `npx markdownlint-cli2`, `npx cspell`, and `node scripts/check-version-drift.mjs` pass inside `./check.sh` and `.\check.ps1`. |
| `12-ci-and-quality-gates` | Add zero new quality gates; keep 29 gate definitions (26 active + 3 fallbacks) and 23 CI checks synchronized; do not run `scripts/run-ci-in-docker.*`. | `node scripts/check-gate-sync.mjs`, `./check.sh`, and `.\check.ps1` pass 26/26 with identical gate counts. |
| `13-backend-data-access-performance` | Backend JPA/persistence layer is out of scope and untouched. | `git diff -- backend/` is empty. |
| `14-backend-module-boundaries` | Backend module boundaries and public services are out of scope and untouched. | `git diff -- backend/` is empty. |
| `15-backend-observability-ops` | Backend logging and actuator configuration are out of scope and untouched. | `git diff -- backend/` is empty. |
| `16-backend-integrations` | Backend integrations, `mock/`, and `package.json` dependencies are out of scope and untouched. | `git diff -- backend/ mock/ frontend/package.json` is empty. |

## 4. Applicable & Non-Applicable Skills Matrix (All 29 Repository Skills)

### Applicable Skills (16)

| # | Skill | Why It Applies & Concrete Constraint | How It Will Be Proved |
|---|---|---|---|
| 1 | `using-rikkei-skills` | Mandatory bootstrap and phase-transition governance; enforces Rules 01–16 over skills and `Re-read:` logging before every change group. | `docs/uiux-scale/PHASE0_ACK.md` created before any edit with `Re-read:` lines logged before Steps 1, 2, 3, and 4. |
| 2 | `writing-implementation-plans` | Governs the strict 4-step incremental plan (Step 1 pure `px`-to-`rem` refactor; Step 2 S1/S3/S5; Step 3 S4; Step 4 S8 docs/rules/skills) with OS-temp SHA-256 backups instead of git rollback. | Each step verified independently against its acceptance gate before advancing; OS-temp baseline backups/measurements tracked cleanly. |
| 3 | `executing-plans` | Governs step-by-step execution in strict sequence without batching across steps or advancing past a failed check. | Step 1 `0.5px` parity proof completed before Step 2; Step 2 verified before Step 3; Step 3 verified before Step 4. |
| 4 | `test-driven-development` | Governs adding/updating unit tests for new tokens, `rem`/floor/dense/portal behaviors without weakening existing assertions or using `Thread.sleep`. | Vitest suite (`--reporter=verbose`) passes 20 consecutive runs with 0 failures and 0 `act()` warnings. |
| 5 | `systematic-debugging` | Governs root-cause diagnosis if Step 1 parity (`<= 0.5px`), S4 dense table column fit at `1536px`, or stylesheet contract tests fail. | Raw reproduction and root-cause evidence recorded before any fix; zero magic overrides or `!important` hacks (S6). |
| 6 | `frontend-feature-slice` | Governs edits across `frontend/src/shared/` and `frontend/src/features/*` while keeping slice boundaries, 4 async states, and strict TypeScript intact. | `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run build` pass cleanly across all slices. |
| 7 | `frontend-visual-design` | Directly governs S1–S11 token/scale/density/container engineering (`design-tokens.css`, `identity.css`, `App.css`, 17 stylesheets), SVG/radar inspection, `1360px` container balance, and S8 updates to `SKILL.md` + `references/token-tables.md` + `references/screenshot-protocol.md`. | `/browser` before/after measurements (5.3 a–f), `node scripts/compute-contrast.mjs`, and `docs/uiux-scale/pr-screenshots/` visual audit pass. |
| 8 | `frontend-accessibility-audit` | Directly governs S3/S11 `12px` text floor, S7 `44px` touch targets, `>= 24x24px` desktop targets, `200%` browser zoom at `1536px`, default browser font scaling via `87.5%` root, keyboard navigation, focus rings, modal focus traps, and S8 skill update. | `/browser` real-user keyboard/zoom/target/a11y walkthroughs and Vitest a11y suites pass; unemulatable items marked `NOT VERIFIED`. |
| 9 | `frontend-taste-anti-slop` | Directly governs visual restraint, anti-slop discipline, single `<h1>`, `<= 2` box nesting, dense vs airy integrity, `375px` zero overflow, and S8 skill update. | `/browser` multi-breakpoint audit (`375/768/1024/1440/1536/1920 px`, light & dark) confirms zero overflow and clean visual hierarchy. |
| 10 | `frontend-motion-design` | Prohibits altering motion timings/budgets (Section 4) while ensuring `SharedAppLayout` / `Select` / modal / `view-transition` stacking and `CLS = 0` stay intact after scaling. | `motion.test.ts`, `overlayLayeringContract.test.ts`, and `/browser` resize/transition/hover checks confirm unchanged motion budgets and `CLS = 0`. |
| 11 | `frontend-iconography` | Ensures `<Icon />` 24px grid, stroke width, and SVG sizing (plus `CompetencyRadarVisual` and `UsageChart` scaled SVG text `>= 12px` under S1) comply with S2/S11 without chart redesign. | Computed SVG text sizes reported on desktop and `< 1024px`; `Icon.test.tsx` and `/browser` visual check pass. |
| 12 | `ci-local-and-debug` | Governs running `./check.sh`, `.\check.ps1`, Prettier check on changed files, and isolated Docker Compose `--env-file .env.example` E2E run + `docker compose down -v` without touching external containers. | Both `./check.sh` and `.\check.ps1` pass 26/26; Docker E2E matches baseline counts and leaves zero `rikkei` containers/volumes. |
| 13 | `docs-bilingual-update` | Governs S8 bilingual updates to `docs/design/DESIGN_SYSTEM.md` (Sections 6.3 & 14, fixing MENTOR to airy), `docs/uiux-scale/`, `.gitignore`, `README.md`, and `cspell.json`. | `npx markdownlint-cli2`, `npx cspell`, and `node scripts/check-version-drift.mjs` exit 0. |
| 14 | `writing-skills` | Governs S8 modifications to `agent-config/rules/09-frontend-design-bar.md` and `agent-config/skills/frontend-{visual-design,accessibility-audit,taste-anti-slop}/SKILL.md` (`<= 500` lines, LF, zero emojis, valid links). | `node scripts/sync-agent-config.mjs` + `--check` and `node scripts/validate-agent-config.mjs` pass 10/10 checks. |
| 15 | `verification-before-completion` | Enforces raw command evidence, 20 consecutive clean Vitest runs (restarted after any frontend edit), and honest `NOT VERIFIED` reporting before completion. | Every acceptance box in `PROMPT_UISCALE_EN.txt` Section 5 backed by raw terminal/`/browser` evidence or explicit `NOT VERIFIED`. |
| 16 | `handoff-to-team-lead` | Governs final Vietnamese report, S1–S11 and 5.3 a–f before/after tables, S2 JS audit list, raw gate outputs, changed files list, 4 `UIUX:` commit proposals, and clean uncommitted working tree. | `git status --short` shows only allowed uncommitted files; `UIUX:` commit proposals ready for Team Lead. |

### Non-Applicable Skills (13)

| # | Skill | Reason Not Applicable to UIUX-SCALE |
|---|---|---|
| 1 | `brainstorming-before-building` | Architecture and decisions S1–S11 are already fully specified and binding in `PROMPT_UISCALE_EN.txt`. |
| 2 | `dispatching-parallel-agents` | Orchestrator coordination pattern, not an implementation rule for frontend/docs execution (though parallel exploration follows its read-only partitioning). |
| 3 | `requesting-code-review` | Replaced by `handoff-to-team-lead` and `verification-before-completion` in the uncommitted Team Lead review workflow. |
| 4 | `receiving-code-review` | Round starts from fresh Team Lead specification on clean `feature/uiux-compact-scale`, not a PR review response cycle. |
| 5 | `backend-module-feature` | Backend code is strictly out of scope (Section 0). |
| 6 | `backend-module-boundaries` | Backend code is strictly out of scope (Section 0). |
| 7 | `backend-persistence-performance` | Backend persistence and queries are strictly out of scope (Section 0). |
| 8 | `flyway-migration-authoring` | Flyway migrations are strictly out of scope and immutable (R0, Section 0). |
| 9 | `spring-security-rbac-endpoint` | Backend security/endpoints are strictly out of scope (Section 0). |
| 10 | `api-contract-and-errors` | Backend/OpenAPI contracts and error payloads are strictly out of scope (Section 0). |
| 11 | `external-system-integration-and-mock` | Mock server and `ExternalApiClient` are strictly out of scope (Section 0). |
| 12 | `security-review-checklist` | No backend/auth/mock/secrets logic is being modified; existing frontend token/XSS invariants remain untouched under Rule `08`. |
| 13 | `module-domain-knowledge` | Business domain requirements are not changing; only visual scale, density, and S8 docs are in scope. |

## 5. Untouched Baseline Checklist (Captured Before First Edit)

- **Git branch & HEAD**: `feature/uiux-compact-scale` at `816a7d0` (clean working tree) — PASS
- **Quality gate runners**:
  - `.\check.ps1`: **26/26 PASS** (29 definitions: 26 active + 3 fallback guards)
  - `./check.sh`: **26/26 PASS** (29 definitions: 26 active + 3 fallback guards)
- **Backend JUnit**: **1488 tests / 109 report files** (0 errors, 0 failures, 0 skipped) — matches baseline
- **Frontend Vitest (`--reporter=verbose`)**: **659 tests / 52 files**, 0 failures, 0 `act()` warnings — matches baseline
- **Entry bundle gzip sizes**: `89.70 kB` JS (`index-B5_iyz-Q.js`), `14.68 kB` CSS (`index-BFKeqB4d.css`) — matches baseline
- **Docker E2E (`node e2e/run-all.mjs` started at `:00` with `--env-file .env.example`)**: **32/32 suites, 371 cases, 2592 assertions**, **159 password logins**, **57 SSO sign-ins**, **0 `RateLimitException`** — matches baseline
- **`/browser` Milestone A untouched baseline**:
  - **35 raw geometry/DOM JSON files** saved in OS temp at `%LOCALAPPDATA%\Temp\uiux-scale-evidence\baseline\` (covering `public`, `candidate`, `mentor`, `hr`, `staff`, `admin` routes across `375`, `768`, `1024`, `1440`, `1536`, `1920` px)
  - **112 `before-*.png` screenshots** saved in OS temp at `%LOCALAPPDATA%\Temp\uiux-scale-evidence\baseline\screenshots\` and mirrored to `docs/uiux-scale/pr-screenshots/` (git-ignored)
  - *Sandbox limit note (Mandatory Addition #5)*: Antigravity `webview_browser` runs in desktop pointer mode (`pointer: fine`); genuine touch/`pointer: coarse` hardware emulation and OS/browser default font-size preference overrides cannot be natively switched inside `webview_browser` and are tracked transparently as `NOT VERIFIED` unless hardware-tested separately.

## 6. Re-read Log

- `Re-read: Rules 01-16, using-rikkei-skills, writing-implementation-plans, executing-plans, test-driven-development, frontend-feature-slice, frontend-visual-design, frontend-accessibility-audit, frontend-taste-anti-slop, frontend-motion-design, frontend-iconography, verification-before-completion, before Step 1 pure px-to-rem/token refactor`
- `Re-read: Rules 01-16, PROMPT_BASE_RULES_EN.txt, PROMPT_UISCALE_EN.txt, using-rikkei-skills, executing-plans, frontend-feature-slice, frontend-visual-design, frontend-accessibility-audit, frontend-taste-anti-slop, frontend-iconography, test-driven-development, verification-before-completion, before Step 2 S1/S3/S11/S5/S9 changes`
- `Re-read: Rules 04, 08, 09, 10, PROMPT_BASE_RULES_EN.txt, PROMPT_UISCALE_EN.txt, frontend-visual-design, frontend-accessibility-audit, verification-before-completion, before Step 2 fix for .ai-admin small and .ai-admin table small in aiAdmin.css`
- `Re-read: Rules 01, 02, 03, 04, 08, 09, 10, 11, PROMPT_BASE_RULES_EN.txt, PROMPT_UISCALE_EN.txt, frontend-visual-design, frontend-accessibility-audit, verification-before-completion, before Step 2 fix for .ai-admin code and .ai-admin .ai-field small specificity in aiAdmin.css`
- `Re-read: Rules 01-16, PROMPT_BASE_RULES_EN.txt, PROMPT_UISCALE_EN.txt, using-rikkei-skills, executing-plans, frontend-feature-slice, frontend-visual-design, frontend-accessibility-audit, frontend-taste-anti-slop, test-driven-development, verification-before-completion, before Step 3 S4/S10 dense mode and B1/B2 5.3c table implementation`
- `Re-read: Rules 01-16, PROMPT_BASE_RULES_EN.txt, PROMPT_UISCALE_EN.txt, using-rikkei-skills, test-driven-development, systematic-debugging, frontend-visual-design, frontend-accessibility-audit, verification-before-completion, handoff-to-team-lead, before Step 3 revision per [TEAM LEAD DECISION 2]`
- `Re-read: Rules 01-16, PROMPT_BASE_RULES_EN.txt, PROMPT_UISCALE_EN.txt, docs-bilingual-update, writing-skills, frontend-accessibility-audit, frontend-taste-anti-slop, frontend-visual-design, ci-local-and-debug, verification-before-completion, handoff-to-team-lead, before Step 4 S8 docs/rules/skills updates`
- `Re-read: Rules 01-16, PROMPT_BASE_RULES_EN.txt, PROMPT_UISCALE_EN.txt, using-rikkei-skills, docs-bilingual-update, writing-skills, frontend-visual-design, frontend-taste-anti-slop, frontend-accessibility-audit, verification-before-completion, handoff-to-team-lead, before Step 4 S8 references/ fix (2026-11-29T16:26:02Z)`
- `Re-read: Rules 01-16, PROMPT_BASE_RULES_EN.txt, PROMPT_UISCALE_EN.txt, using-rikkei-skills, docs-bilingual-update, writing-skills, frontend-taste-anti-slop, frontend-visual-design, frontend-accessibility-audit, verification-before-completion, handoff-to-team-lead, before Step 4 v3 S8 SKILL.md:81 fix (2026-11-29T17:16:00Z)`

---

## Round FIX — Phase 0 Acknowledgement (`UIUX-SCALE-FIX`)

- **Round**: `UIUX-SCALE-FIX`
- **Commit Prefix**: `UIUX:` (all changes left uncommitted; Git strictly read-only)
- **Branch & Baseline HEAD**: `feature/uiux-compact-scale` at `816a7d0` (`origin/develop`)
- **Precedence**: `../.agents/PROMPT_UISCALE_FIX_EN.txt` wins over `../.agents/PROMPT_UISCALE_EN.txt` on any conflict; `../.agents/PROMPT_BASE_RULES_EN.txt` (`R0`–`R3`) remains binding.
- **Scope**: Remediate defects `F1`–`F6` (`F1` Vietnamese diacritic clipping headroom keeping `line-height: 1.25` on dense cells; `F2` `UsageChart` CSS-only container-query label scaling to `12px–16px` on desktop; `F3` `aiAdmin.css` mobile parity restoring `<1024px` rules while enforcing `12px` floor on desktop without overriding `font-family`; `F4` dense table row heights `<= 44px` 2-line / `36–38px` 1-line; `F5` docs/Rule 09/skills alignment; `F6` evidence & report corrections + regression tests).

### 1. Exact List of Files Read (Round FIX)

- `../.agents/PROMPT_BASE_RULES_EN.txt`
- `../.agents/PROMPT_UISCALE_EN.txt`
- `../.agents/PROMPT_UISCALE_FIX_EN.txt`
- `CLAUDE.md`, `GEMINI.md`, `AGENTS.md`
- `.claude/rules/01-project-context.md` through `.claude/rules/16-backend-integrations.md` (all 16 rules)
- `.claude/skills/`: `using-rikkei-skills`, `writing-implementation-plans`, `executing-plans`, `test-driven-development`, `systematic-debugging`, `frontend-feature-slice`, `frontend-visual-design`, `frontend-accessibility-audit`, `frontend-taste-anti-slop`, `frontend-iconography`, `frontend-motion-design`, `docs-bilingual-update`, `writing-skills`, `ci-local-and-debug`, `verification-before-completion`, `handoff-to-team-lead`
- `docs/uiux-scale/PHASE0_ACK.md`
- M0 Explorer handoff reports (`teamwork_explorer_m0_1/handoff.md`, `teamwork_explorer_m0_2/handoff.md`)

### 2. Enterprise Rules (01–16): Round FIX Concrete Constraints & Proofs

| Rule | Concrete Constraint for Round FIX | How It Will Be Proved |
|---|---|---|
| `01-project-context` | Preserve pinned stack versions and modular slices; edit only allowed paths (`frontend/`, `docs/uiux-scale/PHASE0_ACK.md` in M2; `docs/design/DESIGN_SYSTEM.md` and `agent-config/` in M3). | `git status --short -u` shows only allowed paths; `node scripts/check-version-drift.mjs` exits 0; `package.json` and `pom.xml` untouched. |
| `02-git-and-delivery` | Stay on `feature/uiux-compact-scale` (`816a7d0`); zero write git commands; never overwrite existing files with HEAD/develop versions; leave all changes uncommitted. | `git branch --show-current` = `feature/uiux-compact-scale`; `git rev-parse --short HEAD` = `816a7d0`; `git diff --cached` empty. |
| `03-safety-and-secrets` | Never read `.env`, `*.pem`, `first-key.pem`, `Tai lieu du an`, `.agents`, or `.vscode`; never touch `%TEMP%\uiux-scale-evidence` or `%TEMP%\uiux-scale-fix-evidence`; never write source/tests to `.agents/teamwork/`. | Secret and machine-path scans in `./check.sh` and `.\check.ps1` pass with 0 violations. |
| `04-honest-verification` | Report only directly observed raw command outputs and measurements; mark anything unmeasured as `NOT VERIFIED`. | Raw outputs of `npx prettier --check`, `npm run lint`, `npm run typecheck`, `npm run build`, and `npm test -- --reporter=verbose` captured verbatim. |
| `05-backend-java` | Backend Java source and `pom.xml` remain strictly untouched. | `git diff -- backend/` empty; `1488 / 109` backend test baseline intact. |
| `06-database-flyway` | Flyway migrations and dev seeds remain strictly immutable and untouched. | `git diff -- backend/src/main/resources/db/` empty. |
| `07-security-rbac` | Keep all 5-role RBAC route policies, guards, and `httpClient.ts` auth behavior intact. | Security and guard Vitest suites pass cleanly. |
| `08-frontend-engineering` | Implement F1–F4 under `@media (min-width: 1024px) and (pointer: fine)` (except F3 `.ai-admin table small` 12px at all widths) with zero `zoom`, `transform: scale`, `!important`, `any`, or `@ts-ignore`; Prettier clean on modified files. | `npx prettier --check`, `npm run lint`, `npm run typecheck`, `npm run build`, and `npm test -- --reporter=verbose` (`0 act()` warnings) pass. |
| `09-frontend-design-bar` | Zero emojis, tokenized colors/spacing, no Vietnamese diacritic clipping (`padding-top: 3px; margin-top: -3px` headroom while keeping `line-height: 1.25` on dense cells), `UsageChart` desktop labels `12px–16px`, F5 sync deferred to M3. | CSS inspection, contract tests, and live `/browser` checks confirm compliance. |
| `10-testing-strategy` | Keep all `develop` assertions untouched and existing CSS/contract tests green (`overlayLayeringContract.test.ts`, `StaffDataSyncPage.test.tsx`, `MentorEvaluations.test.tsx`, etc.); add regression/contract tests for F1–F4 that fail on real regressions. | `npm test -- --reporter=verbose` passes all existing + new regression tests with `0 act()` warnings. |
| `11-docs-and-bilingual` | Maintain clean markdown formatting (`MD024`/`MD025`) and CSpell compliance in `docs/uiux-scale/PHASE0_ACK.md`; keep F5 docs updates scoped to M3. | `npx markdownlint-cli2` and `npx cspell` pass in `check.ps1`/`check.sh`. |
| `12-ci-and-quality-gates` | Add zero new quality gates; keep 29 definitions / 26 active / 23 CI checks identical; never run `scripts/run-ci-in-docker.*`. | `node scripts/check-gate-sync.mjs`, `.\check.ps1`, and `./check.sh` remain 26/26 synchronized. |
| `13-backend-data-access-performance` | Backend JPA/persistence layer remains untouched. | `git diff -- backend/` empty. |
| `14-backend-module-boundaries` | Backend module boundaries remain untouched. | `git diff -- backend/` empty. |
| `15-backend-observability-ops` | Backend logging and actuator configuration remain untouched. | `git diff -- backend/` empty. |
| `16-backend-integrations` | `mock/` and `frontend/package.json` dependencies remain untouched. | `git diff -- backend/ mock/ frontend/package.json` empty. |

### 3. Applicable Skills (Round FIX)

| Skill | Concrete Constraint & Proof |
|---|---|
| `using-rikkei-skills` | Enforces Rules 01–16 precedence and `Re-read:` logging in `docs/uiux-scale/PHASE0_ACK.md` before each change group (F1–F4 CSS/TSX, F1–F4 regression tests). |
| `writing-implementation-plans` | Structures M2 cleanly: Phase 0 ack -> F1–F4 implementation -> F1–F4 regression tests -> Prettier/lint/typecheck/build/test verification. |
| `executing-plans` | Executes sequentially without skipping failing checks or mutating Git state. |
| `test-driven-development` | Adds failing/falsifiable regression and CSS contract tests for F1–F4 without weakening any `develop` assertion; 0 `act()` warnings and 0 static sleeps. |
| `systematic-debugging` | Audits every clipping selector in `frontend/src`, inspects `SharedAppLayout.tsx`/`identity.css` sidebar behavior at `1024px`, and verifies `<time>` wrapping on `/admin/ai-logs`. |
| `frontend-feature-slice` | Keeps fixes cleanly scoped inside owning feature slices (`recruitment`, `candidate`, `identity`, `ai/admin`) and `shared/components/Select.css`. |
| `frontend-visual-design` | Applies F1 headroom without raising `line-height: 1.25` on dense cells, F2 `@container` `UsageChart` steps, F3 mobile parity, and F4 dense row height limits (`<= 44px` 2-line, `36–38px` 1-line). |
| `frontend-accessibility-audit` | Ensures `>= 12px` text floor on desktop (including `UsageChart` `12–16px` and `.ai-admin small`/`code` `12px`), preserves `< 1024px` parity, and prevents clipped Vietnamese diacritics. |
| `frontend-taste-anti-slop` | Preserves typography hierarchy, single `<h1>`, clean dense/airy differentiation, and zero horizontal overflow. |
| `frontend-iconography` | Keeps `<Icon />` 24px grid intact and tunes `UsageChart` SVG `<text>` purely via CSS wrapper + container queries without changing `viewBox` or coordinates. |
| `frontend-motion-design` | Preserves all motion budgets, `.rj-sidebar` collapse transitions, and `CLS = 0` (`margin-top: -3px; padding-top: 3px` causes zero net box shift). |
| `docs-bilingual-update` | Keeps `PHASE0_ACK.md` markdownlint/cspell compliant; F5 bilingual updates handled in M3. |
| `writing-skills` | Skill edits for F5 deferred to M3; M2 leaves `agent-config/` untouched. |
| `ci-local-and-debug` | Verifies modified frontend files with `npx prettier --check`, `npm run lint`, `npm run typecheck`, `npm run build`, and `npm test -- --reporter=verbose`. |
| `verification-before-completion` | Records exact raw command outputs, gzip bundle sizes, test counts, and selector audit results before handoff. |
| `handoff-to-team-lead` | Produces self-contained 5-component `handoff.md` and leaves all M2 changes uncommitted on `feature/uiux-compact-scale`. |

### 4. Verified Round FIX Baseline & Re-read Log

- **Round FIX Baseline**: `feature/uiux-compact-scale` @ `816a7d0`, `git status --short -u` = 58 entries (56 `M` + 2 `??`), `.\check.ps1` and `./check.sh` = 26/26 PASS, backend = `1488` tests / `109` report files, frontend Vitest = `663` tests / `52` files (`0 act()` warnings), Vite entry bundle = `89.69 kB` JS / `15.07 kB` CSS gzip, M1 before-evidence captured in `%TEMP%\uiux-scale-fix-evidence`.
- `Re-read: PROMPT_BASE_RULES_EN.txt, PROMPT_UISCALE_EN.txt, PROMPT_UISCALE_FIX_EN.txt, Rules 01-16, using-rikkei-skills, test-driven-development, systematic-debugging, frontend-feature-slice, frontend-visual-design, frontend-accessibility-audit, frontend-taste-anti-slop, before F1-F4 CSS/TSX changes.`
- `Re-read: PROMPT_BASE_RULES_EN.txt, PROMPT_UISCALE_FIX_EN.txt, Rule 08, Rule 10, test-driven-development, before F1-F4 regression tests.`
- `Re-read: PROMPT_BASE_RULES_EN.txt, PROMPT_UISCALE_EN.txt, PROMPT_UISCALE_FIX_EN.txt, Rules 01, 02, 03, 04, 08, 09, 11, 12, using-rikkei-skills, docs-bilingual-update, writing-skills, frontend-visual-design, frontend-accessibility-audit, frontend-taste-anti-slop, before F5 docs, Rule 09, and skills sync.`
- `Re-read: PROMPT_BASE_RULES_EN.txt, PROMPT_UISCALE_EN.txt, PROMPT_UISCALE_FIX_EN.txt, Rules 04, 08, 09, 10, 11, using-rikkei-skills, frontend-visual-design, docs-bilingual-update, verification-before-completion, before F2 display:block parity fix and yMax doc accuracy update.`
