# Verification Evidence — `[AI-03]` T023DDB (Post-Merge `origin/develop`)

> **Status**: **ALL GATES VERIFIED PASS** — Final Gate 1 (`.\check.ps1`, `./check.sh`, Backend Maven/Spotless/SpotBugs/LSP, Frontend Vitest/Build/Budgets/Contrast, Fresh Docker Compose E2E `51` suites + Repeat Run 2), Final Gate 2 (`Reviewer` + `Challenger`, `0` defects), and Post-Merge Host `/browser` Verification (`Batch 1` & `Batch 2`) **ALL PASSED 100%**.

---

## 1. Post-Merge Hardening Summary

After merging `origin/develop` (`DN-02`, `DN-05`, `DN-06`, `DN-03` + `Option A CvPort`) into `feature/T023DDB-ai-interview-practice`:

- Removed stray root file `=` (`git rm -- "="`).
- Renumbered Flyway migrations from `V79`/`V80` to **`V80__ai_interview_practice.sql`** / **`V81__dev_ai_interview_practice_seed.sql`** (`34` prod / `61` dev migrations, avoiding collision with `DN-03` `V79__shortlists_and_job_invitations.sql`).
- Replaced `JobQueryService#getOpenJob` with **`JobQueryService#getOpenPublicJob`** in `InterviewPracticeService` so JDs owned by `CompanyStatus.LOCKED` enterprises are blocked (`404 NOT_FOUND`).
- Added `@NoControlCharacters(allowNewlines = true)` to `SubmitPracticeAnswerRequest.answer` (`400 VALIDATION_ERROR` on NUL/control bytes before DB or AI calls).
- Switched `MockAiClient` task marker detection to `prompt.startsWith(...)` so answer bodies containing `TASK:INTERVIEW_QUESTIONS` cannot misclassify scoring calls.
- Merged `RoutePolicyRegistry`, `roleMenuConfig.ts` (`14` candidate nav items including both `'Lời mời ứng tuyển'` and `'Luyện phỏng vấn'`), `routePolicies.ts` (`48` protected routes), and `18` Backend migration/governance/OpenAPI tests (`141` paths / `162` operations + `4/4` `public-jobs`).

---

## 2. Final Gate 1 — Repository CI & Build Evidence

| Milestone / Gate | Command / Tool | Outcome | Evidence & Raw Numbers |
| :--- | :--- | :--- | :--- |
| Windows Gate Runner | `.\check.ps1` | **PASS** | **`26/26`** active runtime gates passed (`exit 0`, duration `32m35s`). |
| POSIX Gate Runner | `./check.sh` | **PASS** | **`26/26`** active runtime gates passed (`exit 0`, duration `23m6s`, Git Bash without `MSYS_NO_PATHCONV`). |
| Backend Full Suite | `.\mvnw.cmd spotless:check clean test-compile spotbugs:check test` | **PASS** | **`2,065/2,065`** Maven tests passed (`Failures: 0, Errors: 0, Skipped: 0`); Spotless **`867` files clean**; `SpotBugs` **`0/0`**; `-Xlint:all -Werror` `0` warnings. |
| SQL Lint | `sqlfluff lint backend/.../V80__ai_interview_practice.sql backend/.../V81__dev_ai_interview_practice_seed.sql --dialect postgres` | **PASS** | **`0`** SQLFluff violations (`V80` & `V81`); schema totals verified at **`34` prod / `61` dev**. |
| Real Java LSP | `redhat.java` + `vmware.vscode-spring-boot` | **PASS** | **`91/91`** Java files verified with **`0/0`** errors/warnings and **`0` Eclipse debris**. |
| OpenAPI Contract | `OpenApiCoverageIntegrationTest` & `AiGovernanceIntegrationTest` | **PASS** | **`141` paths / `162` operations** on `/api/api-docs` (`4/4` on `/api/api-docs/public-jobs`). |
| Frontend Vitest (x3) | `npm --prefix frontend run test -- --run` (3 consecutive runs) | **PASS** | **`99/99`** test files, **`1,114/1,114`** tests passed x3, **`0 act()`** warnings. |
| CSS Gzip Budget | `npm --prefix frontend run build` (`dist/assets/index-*.css`) | **PASS** | **`31,692 B` Node `zlib -9`** / **`31,557 B` GNU `gzip -9`** (`<= 31,744 B`, **`+0 B` new CSS**). |
| Entry JS Gzip Budget | `npm --prefix frontend run build` (`dist/assets/index-*.js`) | **PASS** | **`92,067 B` Node `zlib -9`** / **`91,904 B` GNU `gzip -9`** (`<= 105,000 B`). |
| Contrast Audit | `node scripts/compute-contrast.mjs` | **PASS** | **`149/149`** color pairs, `0` violations. |
| Docs & Config Lint | `markdownlint-cli2`, `cspell`, agent-config validators | **PASS** | `docs/ai03/*`, `docs/01-architecture-overview.md`, `docs/nt02/permission-matrix.md` verified with **`0`** lint/spell/config errors. |

---

## 3. Fresh Docker Compose & E2E Evidence (`51` Suites + Repeat Run 2)

- **Clean Run 1 (`docker compose --env-file .env.example up -d --build --wait` -> `node e2e/run-all.mjs`)**: **`51/51` suites PASS**, **`486` cases**, **`4,723` assertions** (`120.36s`).
- **Repeat Run 2 on live stack (without DB reset)**:
  - `test_ai_interview_practice.test.mjs` (**`6` cases / `78` assertions**), `test_ai_governance_admin.test.mjs` (**`5/57`**), `test_openapi_docs.test.mjs` (**`6/243`**, verifying `141` paths / `162` ops + `4/4` `public-jobs`), `test_dn03_hr_sourcing.test.mjs` (**`6/93`**), and `test_internship_placements.test.mjs` (**`7/108`**) all **PASSED x2** (`PRACTICES=1:DONE`, `PRACTICE_LOGS=0`, `APPS=1..9` untouched).
- Post-run hygiene: `mock/data.json` = `0` diff; after `docker compose down -v`, `0/0/0` `rikkei*` containers/volumes/networks.

---

## 4. Final Gate 2 — Independent Review Evidence

- **Reviewer (`2c97d784`) + Challenger (`ca470c89`)**: **PASS — `0` defects** across DB, Backend, Frontend, OpenAPI, E2E, and Docs.

---

## 5. Host `/browser` Verification (`PASS 100%`)

Executed live against the merged Docker Compose stack (`http://127.0.0.1:3000`, `0` `console.error`, `0` `pageerror`, `0` HTTP `429`, `0` HTTP `>= 500`):

- **Batch 1 (`e2e02258`) — PASS 100%**:
  - [x] Unauthenticated routes redirect cleanly to `/login`.
  - [x] `candidate1` keeps all **`14`** nav items (including both `"Lời mời ứng tuyển"` and `"Luyện phỏng vấn"`, with `"Trợ lý AI"` remaining disabled for `AI-04`); seeded practice `id=1` renders `DONE`, `7.4/10`, `5` questions (`3 TECH + 2 BEHAVIOR`), 3-criteria breakdown, strictly read-only.
  - [x] `candidate2` isolation confirmed (zero access to `candidate1` practice `id=1`); created new `AI_PROVIDER=mock` session on `"Fresher Java Developer"` (`201`, `id=2`), client-side blank answer guard blocks submission with `0` network requests, scored all 5 answers including multiline `\n` text (`7.5/10`), `finish` returns `200`, and completed session persists across logout/login.
- **Batch 2 (`44068815`) — PASS 100%**:
  - [x] `16/16` responsive viewport matrix (`320..1920` + `640x450`, Light & Dark) for `/candidate/interview-practice` and `/candidate/interview-practice/1`: **`0` horizontal overflow**, **`0` element overlaps**.
  - [x] Keyboard accessibility & regression checks (`DN-06`, `DN-02`/`DN-03`) PASS.
  - [x] Swagger UI (`/api/docs`) displays all `5/5` `AI-03` endpoints (`AI Interview Practice`) & `public-jobs` (`4/4`).
  - Pre-existing observation transferred to `NT-11_BACKLOG.md`: minor wrapping in the Candidate top navigation bar at `320px` width is pre-existing (not a regression, as `AI-03` adds `+0 B` CSS).

### Pre-Merge Reference Screenshots (Baseline `fb17382`)

- `docs/images/ai03-practice-overview.png` (`114,044` bytes)
- `docs/images/ai03-answer-scored.png` (`146,801` bytes)
- `docs/images/ai03-result-summary.png` (`148,848` bytes)
