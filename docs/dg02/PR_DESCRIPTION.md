# PR Description — `[DG-02]` Candidate self-assessment vs measured skill comparison

**Proposed PR Title (copy verbatim)**:

```text
[DG-02] Candidate self-assessment vs measured skill comparison
```

- **Task Code**: `T022DB0` (`DG-02` — Candidate Self-Assessment & Skill Comparison)
- **Source Branch**: `feature/t023bc4-self-assement`
- **Target Branch**: `develop`
- **Detailed Guide**: [`docs/dg02/README.md`](README.md)

---

## Part 1: English (Authoritative PR Description)

### 1.1. Summary

This PR implements **DG-02 (Candidate self-assessment vs measured skill comparison)** across PostgreSQL/Flyway, the Spring Boot modular monolith, the React + TypeScript Direction A frontend, opaque-box E2E tests, and bilingual documentation:

- Enables authenticated `CANDIDATE` users to retrieve their resolved self-assessment template and 7-day cooldown status, submit ratings (`0..100`) with optional notes (`<= 500` chars) once every 7 days, and inspect a deterministic Vietnamese-sorted comparison between self-ratings and system-verified (`measured`) skill scores (`OVER`, `UNDER`, `MATCH` with `+/-15.00` inclusive threshold).
- Persists self-ratings durably through `SELF` `skill_evidences` and `SkillRecomputeService` under `CandidateSkillLockService` advisory locking while preserving strict `assessment` <-> `candidate` module boundaries (`CandidatePublicService` only) and isolating `SELF_ASSESSMENT` templates from mentor workflows.
- Integrates the **"Đánh giá năng lực"** section (ARIA tabs **"So sánh"** and **"Tự đánh giá"**) into the candidate's own `SkillProfilePage` using Direction A `--rj-*` tokens, `<Icon />`, `.rj-tabs`, and an accessible `.rj-dialog` confirmation modal.

---

### 1.2. What Changed per Layer

- **Database (`V47` & `V48`, `V7__evaluation.sql` untouched)**:
  - `backend/src/main/resources/db/migration/V47__create_self_assessments.sql` (odd production migration): Idempotently widens `evaluation_templates.context` (`chk_evaluation_templates_context`) to allow `'SELF_ASSESSMENT'`, and creates `self_assessments` (scalar `user_id BIGINT`, no cross-module FK) and `self_assessment_scores` (`score` `0..100`, `note` `<= 500`, `UNIQUE (assessment_id, skill_id)`).
  - `backend/src/main/resources/db/migration-dev/V48__dev_self_assessment_seed.sql` (even dev seed): Seeds the `DEFAULT` `SELF_ASSESSMENT` template and `candidate2` historical assessment data (10 days prior) plus matching `SELF` `skill_evidences`.
  - `V7__evaluation.sql` remains byte-identical to `origin/develop` (`sha256: b79ae86eb418cda387aee091790f1a51cbf75d7c9062c5d8a90c036d2012eb51`).
- **Backend (`assessment`, `candidate`, `common`)**:
  - `SelfAssessmentController`, `SelfAssessmentServiceImpl`, `SelfAssessment`, `SelfAssessmentScore`, and immutable DTO records (`SelfAssessmentTemplateResponse`, `SelfAssessmentRequest`, `SelfAssessmentSubmissionResponse`, `SkillComparisonResponse`).
  - Deterministic template resolution: matches DT-01 target position against active `INTERNSHIP` templates (longest normalized prefix match, tie-break lowest `id`), falls back to `DEFAULT` `SELF_ASSESSMENT`, and returns `409 Conflict` (`SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED`) if none is configured.
  - Lock-first 7-day cooldown check (`OffsetDateTime.now(clock)`, `TIMESTAMPTZ`) returning `409 SELF_ASSESSMENT_TOO_SOON` with formatted `dd/MM/yyyy` next-available date (`Asia/Ho_Chi_Minh`).
  - Cross-module persistence via `CandidatePublicService` (`acquireCandidateSkillLock`, `getTargetPositionName`, `getVerifiedSkillScores`, `recordSelfAssessmentScores`), never importing `candidate` models/repositories/implementations into `assessment`.
  - Mentor isolation: `EvaluationTemplateRepository`, `EvaluationTemplateServiceImpl`, `MentorEvaluationServiceImpl`, and `EvaluationServiceImpl` exclude/reject `SELF_ASSESSMENT` context (`EvaluationSecurityIntegrationTest` asserts `hasSize(2)`).
  - Clean exception mapping (`400 VALIDATION_ERROR`, `409 SELF_ASSESSMENT_TOO_SOON`, `409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED`), `application.yml` datasource port preserved at `5433`, no generic `ResponseStatusException` handler in `GlobalExceptionHandler`, and OpenAPI annotations on all 3 endpoints.
  - **IDE Problems Cleanup (Task D)**: Removed redundant `@Repository` from **33** Spring Data interfaces (retaining the 3 concrete JDBC repository classes), removed redundant `@Autowired` from **3** single-constructor beans (retaining the 3 multi-constructor classes), converted **99** unbound `parameter 'this'` method references (`93` main + `6` test) to equivalent lambdas, added `RepositoryExceptionTranslationIntegrationTest` proving `DataIntegrityViolationException` translation without interface `@Repository`, and fixed real test resource leaks (`SocketChannel`, `ExecutorService`, `HttpClient`, and zip compression resources in `CompanyTestImages`) plus unused imports/fields/locals and redundant `instanceof Object` checks.
  - **Spring Boot `4.2.0` Upgrade (Task E)**: Upgraded `spring-boot-starter-parent` from `4.1.2` to `4.2.0` (`backend/pom.xml`), pulling in BOM-managed Flyway `12.11.0`, Spring Framework `7.1.0`, Spring Security `7.2.0`, Spring Data `4.2.0`, Hibernate ORM `7.4.15.Final`, and Jackson `3.1.8` / `2.21.8`, while retaining `springdoc-openapi-starter-webmvc-ui` `3.2.0` (verified on `/api/api-docs` and `/api/docs`), synchronizing `docs/03-version-table.md` (`32/32` via `check-version-drift.mjs`) and `agent-config/` (`175/175`), and verifying `0` deprecated properties via `spring-boot-properties-migrator` plus `ProdEnvironmentValidator` fail-fast.
  - **Remaining IDE Problems Cleanup (Round DG-02-FIX2, Task C1–C7)**: Replaced `8` `BiFunction` (`C1`) and `2` `Function<String, String>` (`C2`) method references with equivalent lambdas; initialized `otherNumberPositions = EMPTY_POSITIONS` (`new int[0]`) in `PiiMasker` (`C3`, `243/243` `PiiMaskerTest` + `17/17` differential probes with `0` byte mismatches); dropped unnecessary `"deprecation"` suppression while keeping `@SuppressWarnings("removal")` strictly required by JDK 25 `javac -Xlint:all -Werror` in `AuthService` and `ApplicationCvSnapshot` (`C4`); migrated `6` `Sort.by(...)` string sites (`C5`) across `RecruitmentProcessServiceImpl`, `ApplicationServiceImpl`, `JobQueryService`, `PublicJobService`, and `PublicJobServiceTest` to type-safe `PropertyPath.of(...)` (`49/49` ordering tests PASS); bracket-escaped `6` `logging.level` map keys across `application.yml`, `application-dev.yml`, and `application-prod.yml` and added `META-INF/additional-spring-configuration-metadata.json` + `YamlConfigurationMetadataTest` (`3/3` PASS) (`C6`); and fixed `Integer prevId = null` unboxing warning in `SelfAssessmentIntegrationTest` (`C7`).
- **Frontend (`frontend/src/features/candidate/`)**:
  - Added `api/selfAssessment.ts`, `components/CandidateSkillAssessment.tsx`, `components/CandidateSelfAssessment.tsx`, `components/CandidateSkillComparison.tsx`, and unit/integration test suites (`CandidateSelfAssessment.test.tsx`, `CandidateSkillAssessment.test.tsx`, `CandidateSkillComparison.test.tsx`).
  - Embedded in `SkillProfilePage.tsx` (own profile only) with `skillProfile.css` styles using `--rj-*` tokens only (zero raw color literals, zero emojis, `<Icon />` only, `.rj-tabs`, `.rj-dialog` with `useScrollLock`, focus trap, `Escape`, and focus restoration).
  - Formatted all 5 DG-02 frontend source and test files with Prettier (`npx prettier --check` clean).
- **E2E & Documentation**:
  - Added `e2e/tier1-features/test_self_assessment.test.mjs` covering `candidate2` comparison & `201`/`409`, `candidate1` validation matrix & `recompute` durability, `401`/`403` RBAC matrix, mentor isolation, and OpenAPI `/api/api-docs`. Uses `loginUser` (`/api/v1/auth/login`) so the suite spends 0 mock SSO requests.
  - **Dev/E2E Rate-Limit Headroom Configuration (`docker-compose.yml` & `.env.example`)**: Added `APP_SECURITY_RATE_LIMIT_LOGIN_MAX_REQUESTS_PER_IP` (default `160`) and `APP_SECURITY_RATE_LIMIT_SSO_MAX_REQUESTS_PER_IP` (default `60`) pass-through environment variables in `docker-compose.yml`, and set `400` / `120` **only in `.env.example`** as **configuration for the dev/E2E stack only** (because a full 33-suite E2E run inside a single 60-second window consumes ~165 `POST /api/v1/auth/login` and ~57 `POST /api/v1/auth/sso` requests). **Production defaults (`160` login / `60` SSO in `AuthRateLimitProperties`) are completely unchanged**, and production must NOT set these headroom overrides.
  - Added bilingual guide [`docs/dg02/README.md`](README.md), PR description [`docs/dg02/PR_DESCRIPTION.md`](PR_DESCRIPTION.md), and 7 verified screenshots in `docs/dg02/screenshots/`.

---

### 1.3. Migration Numbering & Merge Order Note (F1)

Open pull requests already reserve migration versions `V35..V46`:

- `PR 32` (`HS-05`): `V35`, `V36`
- `PR 36` (`HS-04`): `V37`, `V38`
- `PR 37` (`AI-02`): `V39`, `V40`
- `PR 40` (`DT-02`): `V41`, `V42`
- `PR 41` (`HS-06`): `V43`, `V44`
- `PR 43` (`DT-03`): `V45`, `V46`

Therefore, DG-02 uses **`V47__create_self_assessments.sql`** (prod, odd) and **`V48__dev_self_assessment_seed.sql`** (dev, even). **Merge order requirement**: this PR must be merged **after** those lower-numbered PRs, or renumbered again by the Team Lead if another PR claims `V47`/`V48` first. Because Flyway runs without out-of-order migration, the `V35..V46` gap is harmless on a fresh database.

---

### 1.4. How to Run Locally

#### 1. Start the Fresh Docker Compose Stack

Run from `rikkei-jobs/` with `--env-file .env.example` (a fresh volume is required for re-running `test_self_assessment.test.mjs` because `candidate1` enters the 7-day cooldown during the test; `.env.example` supplies `400` login / `120` SSO dev/E2E rate-limit headroom only, while production defaults remain `160` / `60`):

- **Windows PowerShell**:

  ```powershell
  $env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
  docker compose -p rikkei-jobs --env-file .env.example down -v
  docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
  ```

- **Linux / macOS (Bash)**:

  ```bash
  APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true docker compose -p rikkei-jobs --env-file .env.example down -v
  APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
  ```

- **Teardown**:

  ```bash
  docker compose -p rikkei-jobs --env-file .env.example down -v
  ```

#### 2. Access URLs

- **Frontend Web UI**: `http://127.0.0.1:3000` (sign in as a candidate and open the Skill Profile page -> **"Đánh giá năng lực"**)
- **Backend API Base**: `http://127.0.0.1:8080`
- **Swagger / OpenAPI UI (`dev` profile only)**: `http://127.0.0.1:8080/api/docs` and `http://127.0.0.1:3000/api/docs`

#### 3. Seeded Accounts (Dev Profile — No Passwords Here)

Do **not** duplicate credentials in PR text. Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for dev credentials:

- `candidate1@rikkeijobs.test` (`CANDIDATE`): First-time self-assessment submission (`canSubmit = true`)
- `candidate2@rikkeijobs.test` (`CANDIDATE`): Pre-seeded historical comparison & re-submission (`canSubmit = true`)
- `hr2@rikkeijobs.test` (`HR`), `mentor1@rikkeijobs.test` (`MENTOR`), `staff1@rikkeijobs.test` (`STAFF`), `admin1@rikkeijobs.test` (`ADMIN`): Verify `403 FORBIDDEN` on all 3 DG-02 routes and mentor template isolation

---

### 1.5. Sample Data (`V48__dev_self_assessment_seed.sql`)

- **`candidate1` (`user_id = 1`)**: No rows in `self_assessments` -> `canSubmit = true`, `lastSubmittedAt = null`, all sliders initialize at `"Chưa chấm"`. Submitting returns `201 Created`, updates `skill_scores.self_score` via `SELF` `skill_evidences`, transitions the UI immediately to the 7-day cooldown panel, and survives `POST /api/v1/profiles/me/skills/recompute`.
- **`candidate2` (`user_id = 2`)**: 1 historical self-assessment (`submitted_at = NOW() - INTERVAL '10 days'`, so `canSubmit = true` for immediate re-submission) + 5 `self_assessment_scores` + 5 matching `SELF` `skill_evidences`:
  - `OVER` (`gap > +15.00`): `JAVA` (`self 85.00` vs `measured 65.00`, `gap = +20.00`)
  - `UNDER` (`gap < -15.00`): `TEAMWORK` (`self 55.00` vs `measured 80.00`, `gap = -25.00`)
  - `MATCH` at exact `+15.00` boundary: `GIT` (`self 95.00` vs `measured 80.00`, `gap = +15.00`)
  - Self-only (`measured = null`, `gap = null`, `flag = null`): `SPRING_BOOT` (`70.00`), `SQL` (`60.00`) (plus `COMMUNICATION` `80.00` from `V4`)
  - Measured-only (`self = null`, `gap = null`, `flag = null`): `HTML_CSS` (`90.00`), `JAVASCRIPT` (`88.13`), `REACTJS` (`82.06`), `OOP` (`65.00`)

---

### 1.6. OpenAPI Updated Endpoints

Exposed in `/api/api-docs` and Swagger UI `/api/docs` (`dev` profile only; disabled in `prod`):

| Method & Path | Role | Responses Documented |
|---|---|---|
| `GET /api/v1/me/self-assessment/template` | `CANDIDATE` | `200 OK`, `401 UNAUTHORIZED`, `403 FORBIDDEN / MUST_CHANGE_PASSWORD`, `409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED` |
| `POST /api/v1/me/self-assessments` | `CANDIDATE` | `201 Created`, `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN / MUST_CHANGE_PASSWORD`, `409 SELF_ASSESSMENT_TOO_SOON / SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED` |
| `GET /api/v1/me/skill-comparison` | `CANDIDATE` | `200 OK`, `401 UNAUTHORIZED`, `403 FORBIDDEN / MUST_CHANGE_PASSWORD` |

---

### 1.7. Screenshots (Upload from `docs/dg02/screenshots/`)

All 7 screenshots are verified on disk (`<= 300 kB`, zero secrets/PII) for Team Lead upload into the GitHub PR:

1. `docs/dg02/screenshots/01-self-assessment-light.png` (`80,377 B`) — Self-Assessment tab (Light theme)
2. `docs/dg02/screenshots/02-self-assessment-dark.png` (`77,955 B`) — Self-Assessment tab (Dark theme)
3. `docs/dg02/screenshots/03-comparison-light.png` (`77,853 B`) — Comparison tab (Light theme: `OVER`, `UNDER`, `MATCH`, self-only, measured-only)
4. `docs/dg02/screenshots/04-comparison-dark.png` (`76,395 B`) — Comparison tab (Dark theme)
5. `docs/dg02/screenshots/05-too-soon.png` (`101,954 B`) — 7-day cooldown blocked status panel (`SELF_ASSESSMENT_TOO_SOON`)
6. `docs/dg02/screenshots/06-confirm-dialog.png` (`85,170 B`) — Accessible `.rj-dialog` submission confirmation modal
7. `docs/dg02/screenshots/07-mobile-375.png` (`80,556 B`) — Mobile `375px` responsive layout (zero horizontal overflow)

---

### 1.8. Test Results (All Gates, Upgrade & Browser Checks Verified)

- **Backend (`backend/`)**:
  - `.\mvnw.cmd spotless:check spotbugs:check clean test` on Spring Boot `4.2.0` + Java `25.0.5`: **PASS** (`BUILD SUCCESS`; Spotless `548` files clean; SpotBugs `0` violations; `-Xlint:all -Werror` `419` main + `129` test sources clean; Surefire **`1,588` tests / `126` classes**, `0` failures, `0` errors, `0` skipped — including `YamlConfigurationMetadataTest` `3/3`, `AuthRateLimitProdValidatorTest` `21/21`, `ProdEnvironmentValidatorTest` `68/68`, `PiiMaskerTest` `243/243` + `17/17` differential byte-identity probes, and `49/49` `Sort` ordering tests).
  - ECJ `3.46.200` / `3.47.100` (`org.springframework.lang.*` null analysis) & Spring Boot LS verification: `0` remaining C1/C2/C3/C5/C6/C7 problems (`2` `@SuppressWarnings("removal")` warnings kept strictly because JDK 25 `javac -Xlint:all -Werror` fails without them).
  - `spring-boot-properties-migrator` check (`dev` & `prod`): **PASS** (`0` deprecated/removed property warnings); `ProdEnvironmentValidator` fail-fast (`exit 1` on default secrets) and Task A3 `SPRING_PROFILES_ACTIVE=prod` default rate-limit proof (`160` login / `60` SSO per `60s` window) verified.
- **Frontend (`frontend/`)**:
  - `git diff HEAD -- frontend/` = `0` lines (untouched in Round DG-02-FIX2).
  - `npx prettier --check` on the 5 DG-02 files: **PASS** (exit `0`, all 5 files clean).
  - `npm run lint --prefix frontend` & `npm run typecheck --prefix frontend`: **PASS** (exit `0`).
  - `npm run test --prefix frontend -- --run`: **PASS** (`Test Files 72 passed (72)`, `Tests 898 passed (898)`, `0` `act()` warnings).
  - `npm run build --prefix frontend`: **PASS** (exit `0`, `vite v8.3.7`, `198` modules); GNU `gzip -9n` CSS = **`31,164 B`** (`<= 31,744 B` budget), entry JS = **`89,425 B`** (`<= 107,520 B` budget).
  - `node scripts/compute-contrast.mjs`: **PASS** (`149` color pairs audited, `0` WCAG/surface/border violations).
- **E2E (`e2e/`)**:
  - Task A2 relaxed-binding proof (`400`/`120` in `rikkei-backend` container env and bound `AuthRateLimitProperties`) + Task A4(a) instrumented run (`:00`, `62.70s` runner / `65.51s` wall): **PASS** (`33/33` suites, `375` cases, `2,676` assertions; measured **`165`** `POST /api/v1/auth/login` (`134` x `200`, `29` x `401`, `2` x `400`) and **`57`** `POST /api/v1/auth/sso` (`39` x `200`, `13` x `401`, `3` x `400`, `2` x `409`)).
  - Task A4(b) causal negative control (`160`/`60` override at `:00`, `49.40s` runner): reproduced HTTP **`429`** failure in `test_company_scenarios.test.mjs` (`32/33`, exit `1`).
  - Task A4(c) 3 consecutive fresh-rebuild runs (`down -v` + `up -d --build --wait`) with committed `.env.example` (`400`/`120`) started at `:00`, `:30`, `:45`: **PASS (3/3)** — **`33/33` suites**, **`375` cases**, **`2,676` assertions**, `0` failures (**`49.38s`**, **`49.26s`**, **`48.79s`**, all `< 55s`, proving single-window reliability without rollover).
  - Task B5 falsifiability (`test_self_assessment.test.mjs` `409` expectation mutation): **PASS** (`RED_EXIT=1` on mutation, restored SHA-256 verified).
- **Docs, Version Drift & Quality Gates**:
  - `node scripts/check-version-drift.mjs`: **PASS** (`32/32` monitored manifest versions match `docs/03-version-table.md` across English and Vietnamese sections).
  - `node scripts/check-gate-sync.mjs`: **PASS** (`29` definitions: `26` active + `3` fallbacks, `23` CI checks, `25` Docker harness gates).
  - `node scripts/sync-agent-config.mjs --check` (`175/175`) & `node scripts/validate-agent-config.mjs` (`10/10`): **PASS**.
  - `npx --yes markdownlint-cli2@0.24.0` (`0` errors) & `npx --yes --package cspell@10.4.1 --package @cspell/dict-vi-vn@3.0.7 cspell` (`0` issues) on all modified docs.
  - `.\check.ps1`: **PASS (`26/26` PASS)** (`exit 0`, `12m37s`).
  - `./check.sh` (Git Bash): **PASS (`26/26` PASS)** (`exit 0`, `11m55s`).
- **Independent Gate 2 Review & Challenge**:
  - `teamwork_reviewer` Shard 1 & Shard 2: **PASS**.
  - `teamwork_challenger` (empirical & differential probes): **PASS**.
- **Browser Verification**:
  - Round DG-02 Check #1 & Check #2 (Spring Boot `4.2.0` + Flyway `12.11.0`): **ALL PASS**.
  - Round DG-02-FIX2 Smoke Test on live stack (`http://127.0.0.1:3000`, Chromium/Edge): **PASS** — wrong-password login returns `401` (never `429`); `candidate1` & `candidate2` (`/candidate/skills` keyboard-only tabs/sliders/dialog/`Escape`, `/candidate/profile`, `/candidate/portfolio`) and `hr2` (`/hr/recruitment` + `/hr/applications` fallback `-> /login`) render cleanly at `375` & `1280` in Light & Dark themes with `0` overflow and `0` unexpected console/network errors (only pre-existing `404 GET /api/v1/me/target` on `/candidate` when no target is set).

---

### 1.9. Known Limitations

1. **7-Day Cooldown Window & Timezone Display**: The 7-day cooldown checks `lastSubmittedAt.plusDays(7)` in UTC (`TIMESTAMPTZ` against injected `Clock`), while the `dd/MM/yyyy` next-allowed date in the `409` message and frontend UI formats in `Asia/Ho_Chi_Minh`. Submitted assessments are immutable during cooldown.
2. **HS-01 "Latest `SELF` Evidence Wins"**: Updating self-declared skills via HS-01 (`PUT /api/v1/profiles/me/self-skills`) replaces `SELF` `skill_evidences` with newer timestamps and updates `skill_scores.self_score`, while `self_assessments` history remains intact.
3. **Production Unseeded Behavior**: Unseeded `prod` environments return `409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED` until an active `INTERNSHIP` or `DEFAULT` `SELF_ASSESSMENT` template exists.
4. **Fresh Stack Required for E2E Re-run**: `test_self_assessment.test.mjs` submits for `candidate1`, so re-running the E2E suite requires recreating a clean database volume (`docker compose down -v` then `up -d`).

---

### 1.10. Test Plan Checklist

- [x] `V47`/`V48` clean-DB migration and `V47` direct SQL re-run idempotency verified in `prod` and `dev` profiles (`SelfAssessmentMigrationIntegrationTest`).
- [x] Task D IDE Problems cleanup (`33` `@Repository` interfaces, `3` single-constructor `@Autowired`, `99` `parameter 'this'` -> lambdas, `RepositoryExceptionTranslationIntegrationTest`, real test leak fixes) verified.
- [x] Task E Spring Boot `4.1.2 -> 4.2.0` upgrade (`Flyway 12.11.0`, `springdoc 3.2.0`, `check-version-drift.mjs` `32/32`, backend `1585` tests / `125` classes `0` failures) verified.
- [x] Frontend `prettier --check` (5 DG-02 files), `lint`, `typecheck`, `Vitest` x3 (`72` files / `898` tests, `0` `act()` warnings), `build` (`CSS 31,164 B <= 31,744 B` gzip, `Entry JS 89,443 B`), and `compute-contrast.mjs` (`149/149` pairs) verified.
- [x] `test_self_assessment.test.mjs` switched to `loginUser` (0 SSO calls), Task B5 falsifiability passed, and 3 consecutive fresh-stack E2E runs (`:00`, `:30`, `:45` -> `33/33` suites, `375` cases, `2,676` assertions) + `/browser` Check #1 (`ALL PASS`) verified.
- [x] Final Gate 1 (`.\check.ps1` `26/26` PASS & `./check.sh` `26/26` PASS), Gate 2 (Reviewer & Challenger PASS), and `/browser` Check #1 & Check #2 on Spring Boot `4.2.0` + Flyway `12.11.0` clean stack verified (`ALL PASS`).
- [x] Round DG-02-FIX2 verified: dev/E2E rate-limit headroom (`400`/`120` in `.env.example`, prod defaults `160`/`60` proven via `A3` + `429` negative control in `49.40s` + `3` consecutive `< 55s` clean-rebuild `33/33` E2E runs `49.38s` / `49.26s` / `48.79s`), Task B Spring Boot `4.2.0` / Flyway `12.11.0` doc refresh, Task C1–C7 IDE Problems cleanup (`1,588` tests / `126` classes `0` failures), and live browser smoke test (`candidate1`, `candidate2`, `hr2`, wrong-password `401`).

---

## Part 2: Tiếng Việt (Bản Mô Tả PR Chi Tiết)

### 2.1. Tóm Tắt

PR này hoàn thiện phân hệ **DG-02 (Ứng viên tự đánh giá năng lực và đối chiếu với kết quả đo)** xuyên suốt từ lược đồ PostgreSQL/Flyway, backend modular monolith Spring Boot, giao diện frontend React + TypeScript theo chuẩn Direction A, bộ kiểm thử E2E hộp đen và tài liệu song ngữ:

- Cho phép vai trò `CANDIDATE` xem mẫu tiêu chí được phân giải tất định kèm trạng thái chu kỳ 7 ngày, nộp điểm tự đánh giá (`0..100`) cùng ghi chú tùy chọn (`<= 500` ký tự) tối đa mỗi 7 ngày một lần, và xem bảng so sánh giữa điểm tự đánh giá với điểm đã xác minh (`measured`), sắp xếp theo `Collator` tiếng Việt cùng nhãn `OVER`, `UNDER`, `MATCH` (ngưỡng biên `+/-15.00` tính là `MATCH`).
- Lưu trữ bền vững qua `skill_evidences` nguồn `SELF` và `SkillRecomputeService` dưới khóa `CandidateSkillLockService`, bảo toàn tuyệt đối ranh giới module `assessment` <-> `candidate` (chỉ giao tiếp qua `CandidatePublicService`) và cô lập mẫu `SELF_ASSESSMENT` khỏi luồng mentor.
- Tích hợp mục **"Đánh giá năng lực"** (2 tab ARIA **"So sánh"** và **"Tự đánh giá"**) vào trang Hồ sơ kỹ năng (`SkillProfilePage`) với token `--rj-*`, `<Icon />`, `.rj-tabs` và hộp thoại xác nhận `.rj-dialog` hỗ trợ truy cập bàn phím đầy đủ.

---

### 2.2. Thay Đổi Theo Từng Tầng

- **Cơ sở dữ liệu (`V47` & `V48`, giữ nguyên `V7__evaluation.sql`)**:
  - `backend/src/main/resources/db/migration/V47__create_self_assessments.sql` (migration production số lẻ): Mở rộng ràng buộc `chk_evaluation_templates_context` một cách idempotent để chấp nhận `'SELF_ASSESSMENT'`; tạo bảng `self_assessments` (cột `user_id BIGINT` không tạo FK liên module) và `self_assessment_scores` (`score` `0..100`, `note` `<= 500`, `UNIQUE (assessment_id, skill_id)`).
  - `backend/src/main/resources/db/migration-dev/V48__dev_self_assessment_seed.sql` (seed dev số chẵn): Khởi tạo mẫu `DEFAULT` `SELF_ASSESSMENT` cùng dữ liệu lịch sử 10 ngày trước và các bằng chứng `SELF` tương ứng cho `candidate2`.
  - `V7__evaluation.sql` giữ nguyên từng byte so với `origin/develop`.
- **Backend (`assessment`, `candidate`, `common`)**:
  - `SelfAssessmentController`, `SelfAssessmentServiceImpl`, entity `SelfAssessment`, `SelfAssessmentScore` và các DTO `record` bất biến.
  - Phân giải mẫu tất định: ưu tiên khớp vị trí mục tiêu DT-01 với mẫu `INTERNSHIP` đang hoạt động (tiền tố chuẩn hóa dài nhất, phá hòa bằng `id` nhỏ nhất), fallback về mẫu `DEFAULT` `SELF_ASSESSMENT`, trả `409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED` nếu chưa cấu hình.
  - Khóa trước khi kiểm tra chu kỳ 7 ngày (`OffsetDateTime.now(clock)`, `TIMESTAMPTZ`), trả `409 SELF_ASSESSMENT_TOO_SOON` kèm ngày `dd/MM/yyyy` theo múi giờ `Asia/Ho_Chi_Minh`.
  - Tách biệt ranh giới module qua `CandidatePublicService`, cô lập `SELF_ASSESSMENT` khỏi API mentor (`hasSize(2)`), giữ `application.yml` cổng `5433`, loại bỏ `ResponseStatusException` chung ở `GlobalExceptionHandler` và hoàn thiện tài liệu OpenAPI.
  - **Dọn IDE Problems (Task D)**: Gỡ `@Repository` thừa trên **33** interface Spring Data (giữ nguyên 3 class JDBC cụ thể), gỡ `@Autowired` thừa trên **3** bean 1 constructor (giữ nguyên 3 class nhiều constructor), chuyển **99** tham chiếu phương thức `parameter 'this'` (`93` main + `6` test) sang lambda tương đương, bổ sung `RepositoryExceptionTranslationIntegrationTest` chứng minh dịch ngoại lệ `DataIntegrityViolationException` không cần `@Repository` trên interface, và khắc phục rò rỉ tài nguyên thực trong test (`SocketChannel`, `ExecutorService`, `HttpClient`, and zip compression resources in `CompanyTestImages`) cùng các biến/import thừa và kiểm tra `instanceof Object` thừa.
  - **Nâng cấp Spring Boot `4.2.0` (Task E)**: Nâng `spring-boot-starter-parent` từ `4.1.2` lên `4.2.0` (`backend/pom.xml`), kéo theo Flyway `12.11.0`, Spring Framework `7.1.0`, Spring Security `7.2.0`, Spring Data `4.2.0`, Hibernate ORM `7.4.15.Final` và Jackson `3.1.8` / `2.21.8` từ BOM, giữ `springdoc-openapi-starter-webmvc-ui` `3.2.0` (đã xác minh `/api/api-docs` và `/api/docs`), đồng bộ `docs/03-version-table.md` (`32/32` qua `check-version-drift.mjs`) cùng `agent-config/` (`175/175`), và kiểm chứng `0` cảnh báo cấu hình lỗi thời qua `spring-boot-properties-migrator` cũng như `ProdEnvironmentValidator` fail-fast.
  - **Dọn IDE Problems còn lại (Round DG-02-FIX2, Task C1–C7)**: Chuyển `8` tham chiếu `BiFunction` (`C1`) và `2` `Function<String, String>` (`C2`) sang lambda tương đương; khởi tạo `otherNumberPositions = EMPTY_POSITIONS` (`new int[0]`) trong `PiiMasker` (`C3`, `243/243` ca `PiiMaskerTest` + `17/17` đối chiếu từng byte đều khớp `0` sai khác); gỡ `"deprecation"` thừa nhưng giữ `@SuppressWarnings("removal")` bắt buộc với `javac -Xlint:all -Werror` JDK 25 tại `AuthService` và `ApplicationCvSnapshot` (`C4`); chuyển `6` điểm `Sort.by(...)` chuỗi (`C5`) tại `RecruitmentProcessServiceImpl`, `ApplicationServiceImpl`, `JobQueryService`, `PublicJobService` và `PublicJobServiceTest` sang `PropertyPath.of(...)` an toàn kiểu (`49/49` test sắp xếp PASS); escape `[...]` cho `6` khóa `logging.level` trong `application.yml`, `application-dev.yml`, `application-prod.yml` và bổ sung `META-INF/additional-spring-configuration-metadata.json` + `YamlConfigurationMetadataTest` (`3/3` PASS) (`C6`); sửa cảnh báo unboxing `Integer prevId = null` trong `SelfAssessmentIntegrationTest` (`C7`).
- **Frontend (`frontend/src/features/candidate/`)**:
  - Bổ sung `api/selfAssessment.ts`, `CandidateSkillAssessment.tsx`, `CandidateSelfAssessment.tsx`, `CandidateSkillComparison.tsx`, gắn vào `SkillProfilePage.tsx` (chỉ khi xem hồ sơ của chính mình), dùng `--rj-*` trong `skillProfile.css`, `<Icon />`, `.rj-tabs`, `.rj-dialog`, `AbortController` và bộ test Vitest tương ứng.
  - Đã format Prettier chuẩn chỉnh cho đúng 5 tệp DG-02 liên quan.
- **E2E & Tài liệu**:
  - Bổ sung `e2e/tier1-features/test_self_assessment.test.mjs`, chuyển sang dùng `loginUser` (`/api/v1/auth/login`) để không tiêu tốn ngân sách `/api/v1/auth/sso`, ghi rõ chú thích yêu cầu stack sạch đầu tệp.
  - **Cấu hình Headroom Giới hạn Tần suất chỉ dành cho Dev/E2E (`docker-compose.yml` & `.env.example`)**: Thêm 2 biến pass-through `APP_SECURITY_RATE_LIMIT_LOGIN_MAX_REQUESTS_PER_IP` (mặc định `160`) và `APP_SECURITY_RATE_LIMIT_SSO_MAX_REQUESTS_PER_IP` (mặc định `60`) trong `docker-compose.yml`, đồng thời đặt `400` / `120` **chỉ trong `.env.example`** như **cấu hình riêng cho stack dev/E2E** (do một lượt chạy đủ 33 suite E2E trong 1 cửa sổ 60 giây tiêu thụ ~165 lượt `POST /api/v1/auth/login` và ~57 lượt `POST /api/v1/auth/sso`). **Giá trị mặc định trên production (`160` đăng nhập / `60` SSO trong `AuthRateLimitProperties`) hoàn toàn không thay đổi** và production tuyệt đối không đặt các biến ghi đè headroom này.
  - Bổ sung tài liệu [`docs/dg02/README.md`](README.md), [`docs/dg02/PR_DESCRIPTION.md`](PR_DESCRIPTION.md) và 7 ảnh minh họa trong `docs/dg02/screenshots/`.

---

### 2.3. Lưu Ý Đánh Số Migration & Thứ Tự Merge (F1)

Các PR đang mở đã giữ chỗ dải `V35..V46` (`PR 32 HS-05` `V35/V36`, `PR 36 HS-04` `V37/V38`, `PR 37 AI-02` `V39/V40`, `PR 40 DT-02` `V41/V42`, `PR 41 HS-06` `V43/V44`, `PR 43 DT-03` `V45/V46`). Do đó DG-02 dùng **`V47__create_self_assessments.sql`** và **`V48__dev_self_assessment_seed.sql`**, và **phải được merge sau các PR có số thứ tự thấp hơn** (hoặc được Team Lead đánh số lại nếu có PR khác lấy `V47`/`V48` trước). Trên CSDL sạch, khoảng trống `V35..V46` không ảnh hưởng vì Flyway chạy không bật out-of-order.

---

### 2.4. Hướng Dẫn Chạy Cục Bộ & Tài Khoản Mẫu

- **Khởi chạy stack sạch với `--env-file .env.example` (bắt buộc tạo volume mới mỗi lần chạy E2E; `.env.example` chỉ cấp headroom `400` đăng nhập / `120` SSO cho stack dev/E2E, mặc định production giữ nguyên `160` / `60`)**:

  ```powershell
  $env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
  docker compose -p rikkei-jobs --env-file .env.example down -v
  docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
  ```

- **Đường dẫn truy cập**:
  - Frontend: `http://127.0.0.1:3000`
  - Backend API: `http://127.0.0.1:8080`
  - Swagger / OpenAPI (`dev` profile): `http://127.0.0.1:8080/api/docs` và `http://127.0.0.1:3000/api/docs`
- **Tài khoản seed**: Không ghi mật khẩu trong PR; xem đầy đủ danh sách và mật khẩu phát triển mặc định tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile).
  - `candidate1@rikkeijobs.test` (`CANDIDATE`): Kiểm thử nộp tự đánh giá lần đầu (`canSubmit = true`).
  - `candidate2@rikkeijobs.test` (`CANDIDATE`): Có sẵn dữ liệu so sánh từ `V48` (10 ngày trước, `canSubmit = true`): `JAVA` (`OVER` `85` vs `65`), `TEAMWORK` (`UNDER` `55` vs `80`), `GIT` (`MATCH` tại biên `+15.00`: `95` vs `80`), chỉ có tự đánh giá (`SPRING_BOOT` `70`, `SQL` `60`, `COMMUNICATION` `80`), chỉ có điểm đo (`HTML_CSS`, `JAVASCRIPT`, `REACTJS`, `OOP`).
  - `hr2@rikkeijobs.test`, `mentor1@rikkeijobs.test`, `staff1@rikkeijobs.test`, `admin1@rikkeijobs.test`: Kiểm tra `403 FORBIDDEN` và cô lập mẫu mentor.

---

### 2.5. OpenAPI, Ảnh Chụp Màn Hình & Kết Quả Kiểm Thử

- **OpenAPI đã cập nhật**: `GET /api/v1/me/self-assessment/template`, `POST /api/v1/me/self-assessments`, `GET /api/v1/me/skill-comparison` (bật ở `dev`, tắt ở `prod`).
- **7 ảnh chụp màn hình (`docs/dg02/screenshots/`, tất cả `<= 300 kB`, để Team Lead tải lên PR)**:
  - `01-self-assessment-light.png` (`80,377 B`)
  - `02-self-assessment-dark.png` (`77,955 B`)
  - `03-comparison-light.png` (`77,853 B`)
  - `04-comparison-dark.png` (`76,395 B`)
  - `05-too-soon.png` (`101,954 B`)
  - `06-confirm-dialog.png` (`85,170 B`)
  - `07-mobile-375.png` (`80,556 B`)
- **Kết quả kiểm thử đã xác minh đầy đủ** *(Gate 1, Gate 2 và Smoke Test trình duyệt trực tiếp trên cây mã nguồn cuối Round DG-02-FIX2 đều PASS)*:
  - Backend (`.\mvnw.cmd spotless:check spotbugs:check clean test` trên Spring Boot `4.2.0`, Java `25.0.5`): **PASS** (`BUILD SUCCESS`; Spotless `548` tệp sạch; SpotBugs `0` vi phạm; `-Xlint:all -Werror` sạch `419` tệp main + `129` tệp test; Surefire **`1,588` test / `126` class**, `0` lỗi, `0` thất bại, `0` bỏ qua — gồm `YamlConfigurationMetadataTest` `3/3`, `AuthRateLimitProdValidatorTest` `21/21`, `ProdEnvironmentValidatorTest` `68/68`, `PiiMaskerTest` `243/243` + `17/17` đối chiếu vi sai và `49/49` test thứ tự `Sort`). Quét ECJ (`org.springframework.lang.*`) & Spring Boot LS còn `0` cảnh báo C1/C2/C3/C5/C6/C7 (`2` cảnh báo `@SuppressWarnings("removal")` giữ lại do JDK 25 `javac -Xlint:all -Werror` bắt buộc).
  - `spring-boot-properties-migrator` (`dev` & `prod`): **PASS** (`0` thuộc tính lỗi thời/bị xóa); `ProdEnvironmentValidator` fail-fast **PASS** (`exit 1` khi dùng secret mặc định); Task A3 chứng minh `SPRING_PROFILES_ACTIVE=prod` khi không truyền biến headroom giữ nguyên giới hạn hiệu lực `160` đăng nhập / `60` SSO mỗi `60s`.
  - Frontend (`0` dòng thay đổi trong Round DG-02-FIX2): Prettier 5 tệp DG-02 **PASS** (`0` lỗi); ESLint & TypeScript **PASS** (`exit 0`); Vitest **PASS** (`72` tệp / `898` test, `0` cảnh báo `act()`); Build & `gzip -9n` **PASS** (`vite v8.3.7`, `198` module; CSS **`31,164 B`** `<= 31,744 B`, Entry JS **`89,425 B`** `<= 107,520 B`); `compute-contrast.mjs` **PASS** (`149/149` cặp màu).
  - E2E (`e2e/`):
    - Task A2 (env `rikkei-backend` & binding `400`/`120`) + Task A4(a) đo đếm (`:00`, `62.70s` runner / `65.51s` wall): **PASS** (`33/33` suite, `375` ca, `2,676` assertion; đo thực tế **`165`** `POST /api/v1/auth/login` (`134` x `200`, `29` x `401`, `2` x `400`) và **`57`** `POST /api/v1/auth/sso` (`39` x `200`, `13` x `401`, `3` x `400`, `2` x `409`)).
    - Task A4(b) phản chứng âm (`160`/`60` ở `:00`, `49.40s` runner): tái hiện lỗi HTTP **`429`** tại `test_company_scenarios.test.mjs` (`32/33`, `exit 1`).
    - Task A4(c) 3 lần dựng mới stack liên tiếp (`down -v` + `up -d --build --wait`) với `.env.example` (`400`/`120`) ở `:00`, `:30`, `:45`: **PASS (3/3)** — **`33/33` suite**, **`375` ca**, **`2,676` assertion**, `0` lỗi (**`49.38s`**, **`49.26s`**, **`48.79s`**, đều `< 55s` nằm trọn trong một cửa sổ 60 giây).
    - Kiểm chứng phản nghiệm Task B5 (`409`) **PASS** (`RED_EXIT=1`).
  - Kiểm tra phiên bản, đồng bộ & cổng chất lượng: `check-version-drift.mjs` (`32/32`), `check-gate-sync.mjs` (`29` định nghĩa / `26` hoạt động), `sync-agent-config.mjs --check` (`175/175`), `validate-agent-config.mjs` (`10/10`), `markdownlint-cli2` (`0` lỗi), `cspell` (`0` lỗi), `.\check.ps1` (`26/26` PASS, `12m37s`), `./check.sh` (`26/26` PASS, `11m55s`).
  - Gate 2 Độc lập: `teamwork_reviewer` & `teamwork_challenger` **PASS**.
  - Kiểm thử trình duyệt: Check #1 & Check #2 (**ALL PASS**) + Smoke Test trực tiếp Round DG-02-FIX2 tại `http://127.0.0.1:3000` (Chromium/Edge): sai mật khẩu trả `401` (không `429`), `candidate1` & `candidate2` (`/candidate/skills` chỉ dùng bàn phím qua tab/slider/dialog/`Escape`, `/candidate/profile`, `/candidate/portfolio`) và `hr2` (`/hr/recruitment` & `/hr/applications` fallback `-> /login`) ở `375` & `1280`, Light/Dark đạt `0` tràn ngang và `0` lỗi ngoài dự kiến (chỉ có `404 GET /api/v1/me/target` có sẵn ở `/candidate` khi chưa đặt mục tiêu).

---

### 2.6. Giới Hạn Đã Biết & Danh Sách Kiểm Tra

1. Chu kỳ 7 ngày tính theo `Clock` UTC (`TIMESTAMPTZ`) còn ngày hiển thị `dd/MM/yyyy` định dạng theo `Asia/Ho_Chi_Minh`; phiếu đã nộp không chỉnh sửa trong thời gian chờ.
2. Cập nhật kỹ năng tự khai qua HS-01 (`PUT /api/v1/profiles/me/self-skills`) áp dụng quy tắc "bằng chứng `SELF` mới nhất thắng" lên `skill_scores.self_score`, giữ nguyên lịch sử `self_assessments`.
3. Môi trường `prod` chưa seed mẫu sẽ trả `409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED`.
4. Bộ E2E `test_self_assessment.test.mjs` cần stack Docker/DB mới cho mỗi lần chạy lại.

- [x] Kiểm chứng migration sạch `V47`/`V48` và tính idempotent khi chạy lại `V47` ở cả 2 profile `prod` và `dev`.
- [x] Kiểm chứng Task D dọn IDE Problems (`33` `@Repository`, `3` `@Autowired` 1 constructor, `99` `parameter 'this'` -> lambda, `RepositoryExceptionTranslationIntegrationTest`, sửa rò rỉ trong test).
- [x] Kiểm chứng Task E nâng cấp Spring Boot `4.1.2 -> 4.2.0` (`Flyway 12.11.0`, `springdoc 3.2.0`, `check-version-drift.mjs` `32/32`, Backend `1585` test / `125` class `0` thất bại).
- [x] Kiểm chứng Prettier 5 tệp DG-02, ESLint, TypeScript, Vitest x3 (`72` tệp / `898` test, `0` cảnh báo `act()`), Build (`CSS 31,164 B <= 31,744 B` gzip, `Entry JS 89,443 B`) và `compute-contrast.mjs` (`149/149` cặp màu).
- [x] Chuyển `test_self_assessment.test.mjs` sang `loginUser` (`0` lượt SSO), đạt kiểm chứng phản nghiệm Task B5, `3` lần E2E stack sạch (`:00`, `:30`, `:45` -> `33/33` suite, `375` ca, `2,676` assertion) và `/browser` Check #1 (`ALL PASS`).
- [x] Hoàn tất Gate 1 (`.\check.ps1` `26/26` PASS & `./check.sh` `26/26` PASS), Gate 2 (Reviewer & Challenger PASS) và `/browser` Check #1 & Check #2 trên stack sạch Spring Boot `4.2.0` + Flyway `12.11.0` (`ALL PASS`).
- [x] Kiểm chứng Round DG-02-FIX2: headroom rate-limit dev/E2E (`400`/`120` trong `.env.example`, mặc định production `160`/`60` qua `A3` + tái hiện `429` trong `49.40s` + `3` lần dựng mới `33/33` dưới `55s`: `49.38s` / `49.26s` / `48.79s`), làm mới tài liệu Spring Boot `4.2.0` / Flyway `12.11.0`, dọn IDE Problems `C1–C7` (`1,588` test / `126` class `0` thất bại) và smoke test trình duyệt trực tiếp (`candidate1`, `candidate2`, `hr2`, sai mật khẩu `401`).
