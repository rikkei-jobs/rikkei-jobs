# PR Description — `[DG-04]` `T023B5F`: mentor evaluation tasks and evaluation form

**Proposed PR Title (copy verbatim)**:

```text
[DG-04] T023B5F: mentor evaluation tasks and evaluation form
```

---

## Task Reference

- **Task ID**: `T023B5F` (`DG-04` — Mentor evaluation tasks & evaluation form)
- **Source Branch**: `feature/t023b5f-mentor-assessment` (PR `#25`, base `develop` at `17b1ae8`)
- **Dependencies**: `DG-01` (`evaluations`, `evaluation_templates`, `evaluation_criteria`, `evaluation_scores`), `TT-01` (`internships`, `internship_tasks`), `UT-02` (`interview_rounds`)
- **Detailed Guide & K17 Walkthrough**: [`docs/dg04/README.md`](README.md)
- **Live `/browser` Observations & Official Screenshots**: [`docs/dg04/BROWSER_OBSERVATIONS.md`](BROWSER_OBSERVATIONS.md) (`docs/dg04/pr-screenshots/`)

---

## Purpose & Scope of Changes

This PR completes and hardens `[DG-04]` ("Giao diện mentor: danh sách cần đánh giá, nhập phiếu") across database migrations, backend modular-monolith services, frontend UX/accessibility, automated E2E coverage, and documentation so that `feature/t023b5f-mentor-assessment` is ready to merge into `develop`:

- **Delivery & Schema Hardening (`K1–K6`, `D1`)**:
  - Restored `V7__evaluation.sql`, `V8__dev_evaluation_seed.sql`, `V24__dev_interview_rounds_seed.sql`, `backend/pom.xml` (removed Lombok), `backend/src/main/resources/application.yml` (port `5433`), and `cspell.json` (`ignorePaths` preserved as `origin/develop`, added only proven domain/screenshot-filename tokens: `hashtextextended`, `unscored`, `bisectable`, `topbar`, `beforeunload`, `relogin`, `formtop`, `submitmodal`, `leavemodal`, `formbottom`).
  - Added forward migrations `V25__dg04_mentor_evaluation.sql` (`evaluations.batch_id` widened from `BIGINT` to `VARCHAR(255)`, composite index `idx_evaluations_mentor_id_status`) and `V26__dev_dg04_seed.sql` (guarded `UPDATE`-only dev seed alignment).
  - Resolved SpotBugs `NP_NULL_ON_SOME_PATH_FROM_RETURN_VALUE` (`K6`) via `@AuthenticationPrincipal UserPrincipal`, eliminating formatting churn in `test_openapi_docs.test.mjs` and `RoleHomes.test.tsx` (`K5`).
- **Backend Boundaries, Security & Concurrency (`K7–K17`, `D2–D4`)**:
  - Decoupled `assessment` from `identity`, `internship`, `recruitment`, and `candidate` using public service interfaces returning immutable records (`InternshipPublicService`, `RecruitmentPublicService`, `IdentityPublicService`, `CandidatePublicService`) with `0` cross-module entity/repository imports (`Rule 14`).
  - Enforced server-side assignment ownership (`400 VALIDATION_ERROR` for invalid/contradictory parameters, indistinguishable `404 NOT_FOUND` for missing or unassigned tasks), `255`-char `batchId` validation (`400`), `pg_advisory_xact_lock` on create (`409` under 10 concurrent threads), `PESSIMISTIC_WRITE` (`findByIdForUpdate`) + `@Version` on update/submit (`409` on concurrent submit race), deterministic task matching (`SUBMITTED` first, then highest `id`), `roundNo`/`roundName`/`deadline` fields, inactive template loading (`K16`), O(1) batch hydration, and the `MENTOR`-only PII-free `GET /api/v1/mentor/evaluation-tasks/candidate-summary` endpoint (`K14`).
- **Frontend Routes, Autosave, Leave Guard & Accessibility (`K18–K29`, `D5`)**:
  - Dedicated protected routes `/mentor/evaluations`, `/mentor/evaluations/new`, `/mentor/evaluations/:id` within `BrowserRouter`.
  - Non-resetting 30s autosave + on-blur save + serialized versioned `flushSaves()` with Vietnamese error & retry + submit waiting for in-flight saves (`K18`, `K19`).
  - Comprehensive unsaved-changes leave guard (`UnsavedChangesProvider` covering `Đóng`, sidebar/header links, logout, `/change-password`, browser Back/Forward via `useLayoutEffect([])` capture `popstate` with `history.go(-delta)` restoration, and `beforeunload`, `K20`).
  - Explicit `0` vs `Chưa chấm` numeric input (`148px` width so `Chưa chấm` never clips) + criterion-named sliders, inline missing-criteria focus alert inside the first missing criterion card (with `scroll-margin-top` clearing the `161.9px` sticky mobile header), footer save-error banner with `"Thử lại"` button and exponential backoff (`8s -> 13s -> 23s -> 33s`), round prefix deduplication, portal submit confirmation modal (`useScrollLock`, focus trap, `Escape`, focus restore), responsive `@container` layout at `375/768/1024/1440 px` (card stack `< 780px` container width + email breaking only after `@` with zero table `min-width` overflow), `--rj-*` tokens only (no `color-scheme: light`, no raw `rgba`), WAI-ARIA `tablist`/`tabpanel`, `<Icon />`, updated `MentorHomePage` copy, and Prettier formatting.
  - Note on `/browser` Run 1 `F-G` (sidebar collapse tooltip overlapping `<h1>` and `150ms` transition on `.rj-skip-link`): verified via `git diff origin/develop` to pre-exist on `origin/develop` (`0` changes to `identity.css` and no skip-link/tooltip changes in `SharedAppLayout.tsx`), so `origin/develop` baseline is preserved.
- **DG-04-FIX Defect Closure (`F1–F8`, `D6`)**:
  - `F1 / D6`: Updated `EvaluationServiceImpl#updateEvaluation` so every item present in `scores` replaces the criterion's stored score (`0..100` integer stores it; `null` or omitted `score` clears it to unscored), while unlisted criteria remain untouched and `null` comments/overallComment stay unchanged; hardened frontend numeric score input against rejected characters (`e`, `E`, `+`, `-`, `.`, `,`) and `validity.badInput`.
  - `F2`: Updated `docs/dg04/README.md` (Sections 1–5) and `docs/dg04/PR_DESCRIPTION.md` with exact UI labels (`Thực tập IOC` at `/candidate/internships`, icon button `Tạo phiếu`, `Chọn mẫu đánh giá` + `Mẫu đánh giá` + `Tạo phiếu`, `Tài khoản doanh nghiệp` as the primary login path on Docker `:3000` since `Công cụ kiểm thử nhanh (Dev)` only renders on local `npm run dev`), clear separation of UI vs API steps, and executed the full 9-step click-by-click `/browser` walkthrough on a fresh Docker Compose stack (`dg04_fix_f2_01..09_*.png`).
  - `F3`: Criterion cards display the criterion description visibly once at the heading, use concise visible labels (`Điểm`, `Nhận xét`), and retain full accessible names on slider, numeric input, and textarea.
  - `F4`: Candidate summary hides the `"Không xác định"` badge when `skill.level` is `null`, keeping `"Xác thực: Chưa có"`.
  - `F5`: In `CREATE` mode (`/mentor/evaluations/new`), `Chọn mẫu đánh giá` renders before `Tóm tắt ứng viên` in DOM and viewport order so it is visible without scrolling at `1440x900` (`y=273.30..487.20 <= 900`) and `375x812` (`y=371.50..585.40 <= 812`); existing evaluation order remains unchanged.
  - `F6`: Unknown `batchId` in `/mentor/evaluations?context=INTERNSHIP&batchId=...` is removed from the URL (`replace`, no new history entry) once the unfiltered batch list loads successfully, restoring `"Tất cả các đợt"` with full tasks and `remainingCount` (never dropped on request failure).
  - `F7a / F7b`: Corrected `MentorEvaluationController` 403 OpenAPI descriptions (`FORBIDDEN, MUST_CHANGE_PASSWORD`) and unified missing-criteria banner formatting in `MentorEvaluationWorkspace.tsx` (`"; "` separator, trailing punctuation stripped, single trailing `.`).
  - `F8`: Documented `D6` in `EvaluationController` OpenAPI (`PUT /api/v1/evaluations/{id}`), `docs/dg04/README.md`, and `docs/dg01/README.md` (English & Vietnamese cells); merged commit proposal groups 1 and 2 into 4 bisectable commits (`T023B5F:`); preserved `NOT VERIFIED` with Team Lead verification note; finalized backend (`1445/96`), frontend (`624/51`, `89.56 kB / 14.68 kB`), E2E (`31/364/2475`, `159/54`), `/browser` Run 4 (`66` verified PNGs), and synchronized `README.md` & `agent-config/` baselines.

---

## Branch & Target Verification

- [x] Targeted branch is strictly `develop` (Feature branches MUST NEVER merge directly into `main`).
- [x] Source branch follows convention: `feature/t023b5f-mentor-assessment` (DG-04 hardening committed on top of `fdc918f`).
- [x] PR Title starts with Task ID / feature tag: `[DG-04] T023B5F: mentor evaluation tasks and evaluation form`.

---

## Definition of Done (DoD) Checklist

- [x] **Compilation & Build**: Backend `.\mvnw.cmd clean test-compile` passes with `-Xlint:all -Werror` (`0` warnings); Frontend `npm run build` passes cleanly.
- [x] **Automated Tests**: Backend (`1445/96`), Frontend (`624/51`, 20 consecutive Vitest runs with `0` failures and `0` `act()` warnings), and full-stack E2E (`31` suites / `364` cases / `2475` assertions, `159` password & `54` SSO sign-ins) pass cleanly.
- [x] **Linting & Formatting**: Spotless, SpotBugs (`0` bugs), ESLint (`0` errors/warnings), TypeScript strict (`0` errors), Prettier (`--check` pass on DG-04 files), SQLFluff (`V25`/`V26`), Markdownlint, CSpell, and `validate-agent-config` pass.
- [x] **Clean Code & Security**: Zero hardcoded secrets, zero developer machine paths, zero lingering `TODO`/`FIXME`, anti-IDOR `404` parity verified, zero PII in `candidate-summary`.
- [x] **Architecture Boundaries**: Rule 14 audit confirms `0` cross-module entity/repository imports in `assessment`; `0` cross-module SQL joins or physical FKs.
- [x] **Documentation**: `docs/dg01/README.md` (D6 EN/VI), `docs/dg04/README.md`, `docs/dg04/PR_DESCRIPTION.md`, `docs/dg04/BROWSER_OBSERVATIONS.md`, `docs/01-architecture-overview.md`, `docs/conventions.md`, `docs/erd/README.md`, `README.md`, and `agent-config/rules/{05,06,10,13}*.md` (synced to `.claude/` and `.gemini/`) updated.

---

## How to Run & Sample Data

```powershell
# Start full stack (dev profile, always pass --env-file .env.example)
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait

# Stop and remove containers + volumes afterwards
docker compose -p rikkei-jobs --env-file .env.example down -v
```

- **Sample Data (`V24` + `V26` + Mock LMS)**:
  - `mentor1@rikkeijobs.test` (`Test@123`, `lms-mt-001`): Interview rounds `1, 2, 3`; Internship batch `IOC-JB-2026-09` (appears once `candidate1@rikkeijobs.test` syncs internships via `GET /api/v1/profiles/me/internships` or the Candidate IOC Internships UI `Thực tập IOC` at `/candidate/internships`).
  - `mentor2@rikkeijobs.test` (`Test@123`, `lms-mt-002`): Interview round `4` only (`Vòng 2: Phỏng vấn quản lý kỹ thuật`).
  - Rounds `5, 6` remain assigned to external reviewer emails (`fe-lead@cmcglobal.test`, `reviewer@nashtech.test`).
  - On Docker Compose (`http://127.0.0.1:3000/login`), the `frontend` container serves the Vite production build (`import.meta.env.DEV === false`), so `Công cụ kiểm thử nhanh (Dev)` is not rendered; sign in via the **`Tài khoản doanh nghiệp`** tab (`Test@123`). `Công cụ kiểm thử nhanh (Dev)` is available when running `npm run dev` locally.
  - Step-by-step UI walkthrough, separated API verification steps (no `psql`), and captured HTTP outputs are documented in [`docs/dg04/README.md`](README.md).

---

## Acceptance Criteria (`A1–A6`)

| Criterion | Status | Verification Evidence |
|---|---|---|
| `A1` `mentor1` sees only own interns & interview rounds | **PASS** (BE/FE/E2E/Live API + `/browser` Run 3/4) | `MentorEvaluationIntegrationTest`, `test_mentor_evaluation_dg04.test.mjs` (`TC-T1-DG04-01`), K17 live API, `/browser` Run 3 & Run 4 (`mentor2` empty Internship `1440`/`375`, Interview round `4` only, `/mentor/evaluations/4` -> `404`; `dg04_r3_mentor2_*`, `dg04_fix_f2_09_mentor2_isolation_1440.png`) |
| `A2` Partial draft survives page reload | **PASS** (BE/FE/E2E + `/browser` Run 1/3/4) | `MentorEvaluations.test.tsx`, `TC-T1-DG04-02`, `/browser` Run 4: reload -> `/login` -> re-login returns to `/mentor/evaluations/:id` with server draft and cleared score intact (`dg04_fix_f1_03_after_reload_empty_1440.png`, `dg04_fix_f6_valid_batch_persists_1440.png`) |
| `A3` Submit sets `SUBMITTED` & locks edits | **PASS** (BE/FE/E2E/Live API + `/browser` Run 3/4) | `EvaluationSubmitVsUpdateConcurrencyIntegrationTest` (`40` race iterations -> `0` corruption), `TC-T1-DG04-02` (`409`), `/browser` Run 4 portal modal + `POST /submit -> 200` + `Chi tiết phiếu đánh giá` read-only across reload (`dg04_r3_submit_modal_1440.png`, `dg04_r3_submitted_readonly_1440.png`, `dg04_fix_f2_07_round2_submitted_1440.png`) |
| `A4` Leaving dirty form warns user | **PASS** (FE Vitest + `/browser` Run 2/3/4) | `MentorEvaluations.test.tsx` + `/browser` Run 2/3/4 (`Đóng`, `X`, `Quay lại danh sách`, sidebar `Trang chủ`/`Cần đánh giá`, logo, `Đăng xuất`, `goBack`, `goForward`, `beforeunload`; `"Ở lại"` preserves state, `"Rời trang"` navigates; `dg04_r3_dark_leavemodal_375.png`) |
| `A5` Remaining count accurate per tab | **PASS** (BE/FE/E2E/Live API + `/browser` Run 1/3/4) | `MentorEvaluationServiceImpl#countRemaining`, `TC-T1-DG04-02`, K17 live API (`2` on INTERVIEW, `1` on INTERNSHIP), `/browser` Run 3/4 (`Phiếu còn lại = 2` with 1 Draft + 1 Submitted + 1 Not Started; `dg04_fix_f2_08_mentor1_3statuses_1440.png`) |
| `A6` PR includes run steps, sample data, screenshots, OpenAPI | **PASS** (OpenAPI, Docs, `/browser` Run 4 & 66 PNGs verified) | `docs/dg01/README.md` (D6), `docs/dg04/README.md` (UI vs API separated), `docs/dg04/PR_DESCRIPTION.md`, `docs/dg04/BROWSER_OBSERVATIONS.md`, OpenAPI `47` paths / `51` operations, and **66** visually verified PNGs in `docs/dg04/pr-screenshots/` |

---

## Defects Resolution Matrix (`K1–K30` & `DG-04-FIX` `F1–F8`)

| ID | Summary | Evidence (RED -> GREEN / Before -> After) |
|---|---|---|
| `K1` | Restore `V7`, `V8`, `V24` byte-identical to `origin/develop`; add `V25` & `V26` | `git hash-object` matches `origin/develop`; RED `EvaluationV24UpgradeIntegrationTest` -> GREEN `1/1`; live Docker volume upgrade `origin/develop` (`V24`) -> branch (`V25+V26`) `UP` & healthy |
| `K2` | Restore `application.yml` (port `5433`) | `git hash-object` matches `origin/develop` |
| `K3` | Restore `backend/pom.xml` (remove Lombok) | `git hash-object` matches `origin/develop` |
| `K4` | Restore `cspell.json` without weakening `ignorePaths` | Only `10` proven words added (`hashtextextended`, `unscored`, `bisectable`, `topbar`, `beforeunload`, `relogin`, `formtop`, `submitmodal`, `leavemodal`, `formbottom`); `cspell` `0` issues |
| `K5` | Remove formatting churn in `test_openapi_docs` & `RoleHomes.test.tsx` | `test_openapi_docs.test.mjs`: `34+ / 10-`; `RoleHomes.test.tsx`: `8 +-` lines |
| `K6` | Fix SpotBugs `NP_NULL_ON_SOME_PATH_FROM_RETURN_VALUE` | Clean build `.\mvnw.cmd clean test-compile spotless:check spotbugs:check` -> `BugInstance size is 0`, exit `0` |
| `K7` | Rule 14 module boundaries (`*PublicService`) | Regex scan on `assessment/**` -> `0` cross-module entity/repo imports |
| `K8` | Server-side assignment validation (`400` / indistinguishable `404`) | RED `201` -> GREEN `MentorEvaluationIntegrationTest` (`400`/`404` byte-identical) & `TC-T1-DG04-03` |
| `K9` | Over-long `batchId` -> `400 VALIDATION_ERROR` | RED `409` -> GREEN `255` ok / `256` -> `400` in `MentorEvaluationIntegrationTest` |
| `K10` | Parallel create lock (`1x 201`, `9x 409`) | RED `10x 201` -> GREEN `pg_advisory_xact_lock` (`1x 201`, `9x 409`) |
| `K11` | Submit vs autosave `PUT` race integrity | RED `Iteration 0: score 5 diverged from 80.00` -> GREEN `40` `CyclicBarrier(2)` iterations `0` divergence |
| `K12` | Candidate + task matching & deterministic legacy choice | RED `SUBMITTED` -> GREEN `NOT_STARTED`; `V26` clears inconsistent seed `evaluation 2` |
| `K13` | `deadline`, `roundNo`, `roundName`, `INTERVIEW` rejects `batchId`, clean OpenAPI | `MentorEvaluationTasksResponse` fields + `400 VALIDATION_ERROR` + `0` phantom OpenAPI error codes |
| `K14` | `MENTOR`-only PII-free `candidate-summary` endpoint | `GET /api/v1/mentor/evaluation-tasks/candidate-summary` (`200` skills + tasks, `404` anti-IDOR, no email/phone) |
| `K15` | `@AuthenticationPrincipal`, O(1) queries, `@EntityGraph`, `readOnly`, no wildcards/dup `@SecurityScheme` | `MentorEvaluationAntiNPlusOneIntegrationTest` (`4/4` PASS), `RoutePolicyRegistryTest` PASS |
| `K16` | Inactive template evaluations remain readable/editable | `EvaluationResponse` includes `templateCriteria`; inactive template tests PASS in BE & FE |
| `K17` | Sample data for both tabs, 2 mentors, all 3 statuses | `V26` + API steps verified via HTTP API on fresh Docker stack (no `psql`); UI walkthrough corrected in `docs/dg04/README.md` (`Tài khoản doanh nghiệp` on `:3000`, `Thực tập IOC`, `Tạo phiếu`, `Chọn mẫu`) and executed click-by-click in `/browser` Run 4 (`dg04_fix_f2_01..09_*.png`) |
| `K18` | Autosave fires every `30s` independent of typing + on blur | RED `0 PUTs in 70s` -> GREEN `>= 2 PUTs` in `MentorEvaluations.test.tsx` (fake timers) + `/browser` `> 60s` typing (`dg04_form_autosave_continuous_1440.png`) |
| `K19` | Serialized & versioned saves, failed save retry, submit waits for in-flight save | RED lost update -> GREEN `editVersionRef`/`savedVersionRef` loop & retry + exponential backoff (`8s->13s->23s->33s`) verified in `MentorEvaluations.test.tsx` & `/browser` Run 2 |
| `K20` | Unsaved-changes leave guard inside `BrowserRouter` | RED immediate navigation + `F-A` -> GREEN `UnsavedChangesProvider` verified on all exit paths in Vitest & `/browser` Run 2/3/4 (`dg04_r3_dark_leavemodal_375.png`) |
| `K21` | `0` vs `Chưa chấm`, criterion-named sliders, missing-score focus | RED `Home` stayed `Chưa chấm` + `F-B`/`F-E`/`G2` -> GREEN `148px` numeric input + slider + `scroll-margin-top` banner verified in `/browser` Run 4 (`dg04_form_zero_vs_unscored_1440.png`, `dg04_r2_missing_banner_1440.png`, `dg04_r3_missing_banner_375.png`, `dg04_r3_dark_missing_banner_375.png`) |
| `K22` | Dedicated `/mentor/evaluations/*` route + portal confirmation modal (`D5`) | `MentorEvaluationFormPage` + portal modal (`useScrollLock`, focus trap, `Escape`, focus restore) verified in `/browser` Run 4 (`dg04_r3_submit_modal_1440.png`, `dg04_r3_dark_submitmodal_375.png`) |
| `K23` | Separate `.me-badge` vs `.me-state-panel` styles | Dedicated `.me-state-panel` & `.me-badge` classes verified in `/browser` Run 1/3 (`dg04_r3_mentor2_internship_empty_*`, `dg04_state_error_list_*`) |
| `K24` | Responsive task list without horizontal overflow (`375..1440 px`) | Fixed `G1` regression (`F-F`): `@container` card stack `< 780px`, `@` email break; all `7` viewport/sidebar combinations GREEN in `/browser` Run 3 (`dg04_r3_list_*`) |
| `K25` | Dark mode tokens only (no `color-scheme: light`, no raw `rgba`) | `compute-contrast.mjs` (`120` pairs PASS) + `0` raw color literals in CSS + `/browser` dark mode across form/list/home/modals (`dg04_r3_dark_*`, `dg04_dark_*`) |
| `K26` | `Hạn` column, `Vòng {roundNo}: {roundName}`, `batchName`, candidate summary UI | Fixed `F-C` duplicate round prefix; verified in `/browser` Run 1/3/4 (`dg04_internship_summary_*`, `dg04_r2_formtop_*`, `dg04_r3_list_*`) |
| `K27` | WAI-ARIA tabs, accessible row labels, `<Icon />`, labeled `<Select>`, URL filter persistence | Verified in `MentorEvaluationTabs.tsx`, `MentorEvaluations.tsx`, `MentorEvaluationWorkspace.tsx` & `/browser` keyboard runs (`dg04_fix_f5_keyboard_focus_1440.png`, `dg04_keyboard_focus_ring_1440.png`, `dg04_r2_missing_banner_keyboard_1440.png`) |
| `K28` | `MentorHomePage` real copy & link, 1 templates call, restored `evaluationTemplates.ts` | Updated `MentorHomePage.tsx` + `RoleHomes.test.tsx` (`8 +-` lines) + `/browser` (`dg04_home_mentor1_1440.png`, `dg04_dark_home_*`) |
| `K29` | Prettier formatting on new/changed frontend files | `npx prettier --check` on all new/changed DG-04 frontend files -> `All matched files use Prettier code style!` |
| `K30` | BE/FE/E2E tests, OpenAPI, docs, baselines & `.gitignore` | BE `1445/96`, FE `624/51`, E2E `31/364/2475` (`159/54`), **66** verified screenshots, docs & rules synced |
| `F1` | `D6` null score clearing (`PUT` clears, `submit -> 400`) & FE `badInput` guard | Backend `MentorEvaluationIntegrationTest` + FE `MentorEvaluations.test.tsx` + E2E `TC-T1-DG04-02` + `/browser` Run 4 (`80` -> clear -> reload empty -> submit blocked; `-`/`e` rejected; `dg04_fix_f1_01..05_*.png`) |
| `F2` | Fix UI walkthrough (`Thực tập IOC`, `Tạo phiếu`, `Chọn mẫu`, `Tài khoản doanh nghiệp`) & separate UI vs API | `docs/dg04/README.md` (Sections 1–5) & `docs/dg04/PR_DESCRIPTION.md` updated + full 9-step `/browser` walkthrough executed (`dg04_fix_f2_01..09_*.png`) |
| `F3` | Criterion text once per card; concise `Điểm`/`Nhận xét` labels + full accessible names | `MentorEvaluationWorkspace.tsx` + `MentorEvaluations.test.tsx` + `/browser` Run 4 (`dg04_internship_form_*`, `dg04_form_zero_vs_unscored_1440.png`, `dg04_dark_formbottom_*`) |
| `F4` | Hide `"Không xác định"` badge when `skill.level` is `null`; keep `"Xác thực: Chưa có"` | `MentorEvaluationWorkspace.tsx` + `types.ts` + `MentorEvaluations.test.tsx` + `/browser` Run 4 (`dg04_internship_summary_*`, `dg04_r2_formtop_*`, `dg04_r3_dark_formtop_1440.png`) |
| `F5` | Place `Chọn mẫu đánh giá` before candidate summary in `CREATE` mode | `MentorEvaluationWorkspace.tsx` + `MentorEvaluations.test.tsx` + `/browser` Run 4 (`1440x900` `y=273.30..487.20 <= 900`, `375x812` `y=371.50..585.40 <= 812`, `dg04_fix_f5_*.png`) |
| `F6` | Remove unknown `batchId` via URL `replace` and restore `Tất cả các đợt` | `MentorEvaluations.tsx` + `MentorEvaluations.test.tsx` + `/browser` Run 4 (`dg04_fix_f6_*.png`) |
| `F7` | Fix 403 OpenAPI codes (`FORBIDDEN`, `MUST_CHANGE_PASSWORD`) & missing-criteria punctuation | `MentorEvaluationController.java`, `evaluationFormatters.ts`, `MentorEvaluationWorkspace.tsx`, `MentorEvaluations.test.tsx` + `/browser` Run 4 (`"; "` + `.`, `375` Light `y=232 >= 161.9`, Dark `y=372.8 >= 161.9`) |
| `F8` | Bisectable commits, D6 OpenAPI/`docs/dg01`/`docs/dg04`, `NOT VERIFIED` note, baselines & screenshots | `EvaluationController.java`, `docs/dg01/README.md`, `docs/dg04/README.md`, `docs/dg04/BROWSER_OBSERVATIONS.md`, `docs/dg04/PR_DESCRIPTION.md`, `README.md`, `agent-config/rules/{05,10}*.md` synced, **66** PNGs verified |

---

## Verification & Evidence

- **Backend (`cd backend; .\mvnw.cmd clean test-compile spotless:check spotbugs:check test`)**:
  - Compiled cleanly (`0` warnings under `-Xlint:all -Werror`); Spotless clean; SpotBugs `0` bugs; **1445 tests / 96 classes PASS** (`+35` tests / `+4` classes vs `1410/92` `develop` baseline).
  - SQLFluff `4.5.0` on `V25` & `V26`: exit `0`; Rule 14 import scan: `0` cross-module entity/repository imports.
- **Frontend (`frontend/`)**:
  - `npm run lint`: `0` errors, `0` warnings; `npm run typecheck`: `0` errors; `npx prettier --check`: PASS.
  - `npm run build`: entry JS `89.56 kB` gzip (`+1.93 kB` vs `87.63 kB` `develop` baseline), entry CSS `14.68 kB` gzip (`+0.45 kB` vs `14.23 kB` `develop` baseline).
  - `npx vitest run --reporter=verbose`: `51/51` files, **`624/624` tests PASS** across **20 consecutive runs**, `0` failures, `0` `act()` warnings (`+22` tests / `+1` file vs `602/50` `develop` baseline).
  - `node scripts/compute-contrast.mjs`: `ALL GREEN (PASS)` (`120` pairs).
- **K1 Live Docker Volume Upgrade (`origin/develop` `V24` -> branch `V25+V26`)**:
  - Started `origin/develop` (`max_flyway_version = 24`, `evaluations.batch_id = bigint`), stopped keeping `rikkei_postgres_data`, started branch -> `UP` healthy, `V25` & `V26` applied, `batch_id` widened to `varchar(255)`, `idx_evaluations_mentor_id_status` created, `docker compose down -v` clean (`0` containers/volumes).
- **Full-Stack E2E (`node e2e/run-all.mjs` started at `:00` on fresh stack)**:
  - Final DG-04-FIX run: **31 / 31 suites PASS**, **`364` cases**, **`2475` assertions** in `51.83s` (`159` password, `54` SSO sign-ins verified via OS-temp preload, including `TC-T1-DG04-02` `D6` clear-then-read assertions), followed by clean `docker compose -p rikkei-jobs --env-file .env.example down -v`.
- **K17 Live API Demo (Fresh Stack, No `psql`)**:
  - Executed exact API steps in [`docs/dg04/README.md`](README.md) Section 4.2: `candidate1` synced `IOC-JB-2026-09` (`200`); `mentor1` showed `INTERNSHIP` (`NOT_STARTED`, `remainingCount=1`) and `INTERVIEW` (`DRAFT` round 1, `SUBMITTED` round 2, `NOT_STARTED` round 3, `remainingCount=2`); `mentor2` showed only round 4 (`NOT_STARTED`, `remainingCount=1`) and `0` internship tasks.
- **Antigravity `/browser` Verification (Runs 1–4 — Official Report in [`docs/dg04/BROWSER_OBSERVATIONS.md`](BROWSER_OBSERVATIONS.md))**:
  - Run 4 (`DG-04-FIX`, fresh Docker Compose stack): `0` console errors, only expected `GET /api/v1/me/target -> 404` on `/candidate`, `F1–F7` and full Section `4.1` walkthrough PASS across `375/768/1024/1440 px` Light & Dark + keyboard-only navigation (`F5` offsets `1440x900` `y=273.30..487.20 <= 900` and `375x812` `y=371.50..585.40 <= 812`; `F7b` banner `375` Light `y=232 >= 161.9` and Dark `y=372.8 >= 161.9`).
  - Official screenshot set in `docs/dg04/pr-screenshots/` audited to **66** valid PNGs (`21` new `dg04_fix_*`, `22` retaken, `23` unaffected Run 1/3 list/home/empty/error/login PNGs; `22` outdated/superseded/broken Run 1–3 PNGs removed).
- **Local Quality Gates & Governance**:
  - `node scripts/sync-agent-config.mjs --check`, `node scripts/validate-agent-config.mjs`, `node scripts/check-gate-sync.mjs`, `node scripts/check-version-drift.mjs`, `.\check.ps1`, and `./check.sh` (`26/26` gates) verified on the final tree.

---

## `NOT VERIFIED` Items (Honest Disclosure)

- **Antigravity `/browser` Sandbox Limits**:
  - `(1)` **Trạng thái đang tải (skeleton) bằng độ trễ giả lập** và `(2)` **hết phiên giữa chừng bằng 401 thật** — `NOT VERIFIED` trên trình duyệt thực vì sandbox `/browser` không có `page.route`.
  - **Bù đắp thực tế đã kiểm chứng**: mất token khi tải lại trang -> chuyển `/login` -> đăng nhập lại quay đúng URL phiếu đánh giá (`dg04_fix_f1_03_after_reload_empty_1440.png`, `dg04_fix_f6_valid_batch_persists_1440.png`); dừng backend -> lỗi danh sách `502` và lỗi đăng nhập `502` hiển thị đúng (`dg04_state_error_list_*`, `dg04_state_login_backend_down_375.png`); nhánh lỗi lưu nháp + backoff và các nhánh loading/401 được phủ tự động trong `MentorEvaluations.test.tsx`.
  - Team Lead verification on 2026-11-29: the loading state and an expired session (simulated 401) were checked in a real browser.

---

## Changed Files & Bisectable Commit Proposals (`T023B5F:`)

1. `T023B5F: feat(backend): align V7/V8/V24 baselines, add V25/V26, mentor evaluation APIs, D6 null-score clear, and tests`
   - `backend/src/main/resources/db/migration/V7__evaluation.sql`, `backend/src/main/resources/db/migration-dev/V8__dev_evaluation_seed.sql`, `backend/src/main/resources/db/migration-dev/V24__dev_interview_rounds_seed.sql`, `backend/src/main/resources/application.yml`, `backend/pom.xml`, `cspell.json`, `backend/src/main/resources/db/migration/V25__dg04_mentor_evaluation.sql`, `backend/src/main/resources/db/migration-dev/V26__dev_dg04_seed.sql`, `backend/src/main/java/**` (`assessment/`, `candidate/`, `internship/`, `recruitment/`, `common/security/RoutePolicyRegistry.java`), `backend/src/test/java/**` (compiles cleanly with `-Xlint:all -Werror`, Spotless/SpotBugs clean, and passes `./mvnw test` at Commit 1).
2. `T023B5F: feat(frontend): add mentor evaluation UI, F1-F7 fixes, leave guards, accessibility, and tests`
   - `frontend/src/**` (passes `lint`, `typecheck`, `build`, `prettier --check`, and Vitest at Commit 2).
3. `T023B5F: test(e2e): add DG-04 suite, F1 D6 clear-score step, OpenAPI doc assertions, and RBAC boundary coverage`
   - `e2e/**` (passes full-stack `node e2e/run-all.mjs` against fresh Docker stack at Commit 3).
4. `T023B5F: docs(dg04): add runbook, D6 API contract docs, browser notes, PR summary, and sync rules`
   - `docs/**`, `.gitignore`, `README.md`, `agent-config/**`, `.claude/**`, `.gemini/**` (passes all 26 local quality gates at Commit 4).
