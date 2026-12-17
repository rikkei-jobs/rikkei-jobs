# Verification Evidence — `[AI-03]` T023DDB

Environment: Linux, Java 25 (`/usr/lib/jvm/java-25-openjdk`), Docker Compose stack rebuilt with `--env-file .env.example`, `AI_PROVIDER=mock` (default dev).

---

## 1. Backend

### 1.1. Targeted AI-03 unit tests

```bash
cd backend && ./mvnw test -Dtest=InterviewPracticeServiceTest,RoutePolicyRegistryTest
```

Result: **24 tests run, 0 failures, 0 errors, 0 skipped — BUILD SUCCESS**

- `InterviewPracticeServiceTest` (6): retry-once on invalid question JSON, double-invalid `502 AI_INVALID_RESPONSE`, `409 AI_DISABLED` without retry, blank answer `400` with zero AI calls, 3-criteria average + breakdown feedback, answer evaluation retry/failure.
- `RoutePolicyRegistryTest` (18, including new `ai03InterviewPracticePoliciesAreDeclared`).

### 1.2. Targeted integration + migration tests (Testcontainers)

```bash
cd backend && ./mvnw test -Dtest=InterviewPracticeIntegrationTest,InterviewPracticeMigrationIntegrationTest
```

Result: **7 tests run, 0 failures, 0 errors, 0 skipped — BUILD SUCCESS**

- `InterviewPracticeIntegrationTest` (4):
  - Full mock journey: 5 questions (3 `TECH` + 2 `BEHAVIOR`), blank answer `400` with `ai_logs`/`ai_usage` unchanged, all 5 answers scored with `Đúng:/Đủ:/Rõ ràng:` feedback + suggestion, finish `DONE` overall `7.5`, summary strengths/weaknesses, idempotent finish, `409 PRACTICE_ALREADY_DONE` after finish, history list + detail reopen with all answers/scores/feedback/suggestion.
  - Partial finish: finish with 0 answers `400`; after 1 answer finish `7.5` and summary notes `4 câu chưa trả lời`.
  - Ownership/RBAC/JD validation: closed/missing JD `404`, `jobId=0`/missing `400`, foreign candidate `404`, HR/STAFF/MENTOR/ADMIN `403`, `hr1` `MUST_CHANGE_PASSWORD`, anonymous `401`.
  - Governance: disabled AI `409 AI_DISABLED`, exhausted quota `429 RATE_LIMITED`.
- `InterviewPracticeMigrationIntegrationTest` (3):
  - Prod clean DB: **33 migrations** including `V79`, 0 practice rows, no `V80`.
  - Dev clean DB: **60 migrations**, 1 seeded practice + 5 questions (3 `TECH` + 2 `BEHAVIOR`), sequences advanced, only intra-module FK exists, CHECK constraints reject invalid status/score/type/order/blank question.
  - Upgrade from `V75` baseline with `outOfOrder=false` (`+2` prod / `+3` dev) and direct SQL rerun idempotent.

### 1.3. OpenAPI & AI governance integration tests

```bash
cd backend && ./mvnw test -Dtest=AiGovernanceIntegrationTest,OpenApiCoverageIntegrationTest
```

Result: **20 tests run, 0 failures, 0 errors, 0 skipped — BUILD SUCCESS**

- `AiGovernanceIntegrationTest` (17): `/api/api-docs` exposes **134 paths** including all 5 AI-03 operations; previous 128-path assertion updated for AI-03 + DN-06.
- `OpenApiCoverageIntegrationTest` (3): **134 paths / 154 operations** on default `/api/api-docs`, **4/4** on public-jobs; AI-03 endpoint/response/schema spot checks included.

### 1.4. Full backend test suite

```bash
cd backend && ./mvnw clean test
```

- Pre-merge full run (AI-03 only on `develop` `916e9dc`): **2025 tests, 0 failures, 0 errors, 0 skipped — BUILD SUCCESS**.
- Post-merge full run (with DN-06 `92f1018`): **2044 tests run, 1 failure** in `CompositeCompetencyMigrationIntegrationTest` (expected prod version list missed `79`). Fixed; re-verified with `CompositeCompetencyMigrationIntegrationTest,AiGovernanceIntegrationTest` = **20 tests, 0 failures — BUILD SUCCESS**. CI re-runs the complete suite on the merged branch (`9983c37` + fix commit).
- Migration-count assertions updated across the suite for `V79` (`33` prod) and `V80` (`60` dev), combined with DN-06 `V77`: `33` prod / `60` dev migrations.

### 1.5. Formatting & static analysis

```bash
cd backend && ./mvnw spotless:apply && ./mvnw spotless:check spotbugs:check
```

Result:

```text
Spotless.Java is keeping 822 files clean - 0 needs changes...
BugInstance size is 0
Error size is 0
No errors/warnings found
BUILD SUCCESS
```

### 1.6. Flyway / SQLFluff

- `V79__ai_interview_practice.sql` and `V80__dev_ai_interview_practice_seed.sql` applied successfully in Docker Compose dev stack (`Successfully applied 60 migrations ... now at version v80`).
- SQLFluff lint on the two new migration files produced **0 findings**; the repository-wide SQLFluff run still reports pre-existing violations in legacy seed files (`V4`, `V8`, `V14`, ...), not in `V79`/`V80`.
- `check.sh` SQLFluff gate only lints `backend/src/main/resources/db/migration`; new prod migration is clean.

---

## 2. Frontend

```bash
cd frontend && npm run lint && npm run typecheck && npm test -- --run && npm run build
```

Result:

- `npm run lint`: 0 errors/warnings.
- `npm run typecheck`: 0 TypeScript errors.
- `npm test -- --run`: **96 test files, 1098 tests passed**.
  - New: `InterviewPracticePage.test.tsx` (5), `InterviewPracticeSessionPage.test.tsx` (6).
  - Updated: `RoleHomes`/`SharedAppLayout`/`CandidateShellNav` menu expectations, `roleUtils.test.ts` (46 protected routes, including `/candidate/interview-practice` and `/candidate/interview-practice/:practiceId`).
- `npm run build`: Vite build succeeded (254 modules).
- Bundle size:
  - CSS `index-CmS6UdTT.css`: Node `zlib.gzipSync(level:9)` = **31,737 B** (`<= 31,744 B`), GNU `gzip -9` = **31,557 B**; `+0 B` CSS added (shared `.rj-*` primitives only).
  - No new CSS file introduced.

---

## 3. E2E & Browser

### 3.1. AI-03 E2E suite

```bash
node e2e/tier1-features/test_ai_interview_practice.test.mjs
```

Result: **5 tests / 5 pass**:

- `TC-T1-AI03-01`: mock generates 5 questions (3 `TECH` + 2 `BEHAVIOR`) on open JD.
- `TC-T1-AI03-02`: blank/missing answer `400 VALIDATION_ERROR`, `ai_logs` & `ai_usage` unchanged.
- `TC-T1-AI03-03`: 5 answers scored 0–10 + feedback/suggestion, finish `DONE` overall 7.5 + summary, idempotent finish, `409 PRACTICE_ALREADY_DONE`, history list/detail + frontend proxy + bad pagination `400`.
- `TC-T1-AI03-04`: owner-scoped `404`, RBAC `403`/`MUST_CHANGE_PASSWORD`, anonymous `401`, closed/missing JD `404`, invalid jobId `400`.
- `TC-T1-AI03-05`: frontend `/candidate/interview-practice` shell `200` and `/api/v1/me/interview-practices` proxy works.

### 3.2. OpenAPI E2E suite

```bash
node e2e/tier1-features/test_openapi_docs.test.mjs
```

Result: **6 tests / 6 pass**, including exact **134 paths / 154 operations** across `:8080` and `:3000` plus 4/4 public-jobs.

### 3.3. Full E2E suite caveat

`node e2e/run-all.mjs` discovered **49 suites**. On the long-lived local dev database (previously mutated by earlier E2E runs), **40/49** suites passed; failures were data-drift assertions outside AI-03 (e.g., application 1 already `HIRED`, extra seeded/created offers, internship comment changes), not AI-03 endpoints. CI smoke runs against a fresh Compose database where seed invariants hold. AI-03 and OpenAPI suites pass on the current stack.

### 3.4. Live browser screenshots (`agent-browser`, Chrome 157, 1440×900)

Logged in as `candidate1@rikkeijobs.test`, navigated via SPA to `/candidate/interview-practice`, explicitly selected/used open JD, created practice `7`, submitted answers, viewed score/feedback/suggestion, finished to result page:

- `docs/images/ai03-practice-overview.png` (114,044 bytes)
- `docs/images/ai03-answer-scored.png` (146,801 bytes)
- `docs/images/ai03-result-summary.png` (148,848 bytes)

---

## 4. Documentation & Repository Gates

- `npx markdownlint-cli2@0.24.0` on `docs/ai03/*`, `docs/01-architecture-overview.md`, `docs/conventions.md`, `docs/nt02/permission-matrix.md`: **0 issues**.
- `cspell@10.4.1` + `@cspell/dict-vi-vn@3.0.7` on changed docs/backend/frontend files: **0 issues** (14 files checked).
- `node scripts/validate-agent-config.mjs`: **PASS** (223 artifacts, 10/10 checks).
- `node scripts/sync-agent-config.mjs --check`: **PASS** (175 files, zero drift).
- `node scripts/check-gate-sync.mjs`: **PASS** (29 gate definitions / 26 active / 3 fallback / 23 CI checks / 25 Docker harness gates).
- `node scripts/check-version-drift.mjs`: **PASS** (35 monitored versions).
- `git diff --check`: clean (run before commit).
