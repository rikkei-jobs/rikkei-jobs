# UT-03 (`T02372F`) — Verification Evidence (Post-Merge `origin/develop`)

> **Status**: **ALL GATES VERIFIED PASS** — Final Gate 1 (`.\check.ps1`, `./check.sh`, Backend Maven/Spotless/SpotBugs/LSP, Frontend Vitest/Build/Budgets/Contrast, Fresh Docker Compose E2E `52` suites + Repeat Run 2), Final Gate 2 (`Reviewer` + `Challenger`, `0` defects), and Host `/browser` Verification (`Batch 1` & `Batch 2`) **ALL PASSED 100%**.

---

## 1. Post-Merge Hardening & Direction A Upgrades Verified

- **Flyway Renumbering (`V82` / `V83`)**: Resolved collision with `TT-04` `V71` and `TT-03` `V72` by moving migrations to `V82__contact_requests_and_access_logs.sql` (adding PostgreSQL `CHECK` constraints) and `V83__dev_ut03_contact_seed.sql`, reaching **`35` prod / `63` dev** migrations (`0` SQLFluff violations).
- **Backend Security & Concurrency Fixes**:
  - Enforced `HS-05` `isProfilePublic(userId)` + `IdentityPublicService#getActiveCandidateIds` across `createContactRequest`, `searchCandidatesForHr`, `getCandidateDetailForHr`, and `revealCandidateContact` (`404` on `PRIVATE`, `REJECTED`, or `LOCKED`).
  - Enforced `JobVerificationClient#isCompanyLocked` (`409`) on `createContactRequest` without breaking Rule 14 module boundaries.
  - Added `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`findByIdForUpdate`) in `approveContactRequest` / `rejectContactRequest` and `@NoControlCharacters(allowNewlines = true)` on request reason payloads + `q` search validation.
  - Batch-enriched `DN-03`'s `SourcedCandidateDto` and `ShortlistCandidateDto` with `canSeeContact`, `accessVia`, and `latestContactRequest` via `ContactAccessService#getCandidateContactStatuses` (`O(1)` SQL, zero `email`/`phone`, `8/9`-arg `HrSourcingServiceImpl` & `12`-arg `RecruitmentProcessServiceImpl` constructors preserved).
- **Frontend Option A & Direction A Upgrades (`+0 B` CSS)**:
  - Extracted shared `CandidateContactPanel.tsx` into both `HrCandidatesPage.tsx` (`/hr/candidates`) and `DN-03` `HrJobCandidateSearchPage.tsx` (`/hr/jobs/:jobId/candidates`).
  - Upgraded all 5 `UT-03` FE pages/modals (`HrCandidatesPage`, `StaffContactRequestsPage`, `StaffContactLogsPage`, `CandidateContactLogsPage`, `RequestContactModal`) to verified Direction A primitives (`<section className="rj-page rj-stack-lg"><PageHeader>`, `.rj-data-table`, `.rj-label`, `.rj-row`, `.rj-alert-danger`, `.rj-form-hint`, Vietnamese enum labels, and `APPROVED` non-expired JDs in `RequestContactModal`), removing `RoleHomeLayout`, `.rj-stack-0`, and 5 non-existent CSS classes, plus adding nested `[role="dialog"]` Escape/focus handling between `HrCandidatesPage` drawer and `RequestContactModal`.

---

## 2. Final Gate 1 — Repository CI & Build Evidence

| Milestone / Gate | Command / Tool | Outcome | Evidence & Raw Numbers |
| :--- | :--- | :--- | :--- |
| Windows Gate Runner | `.\check.ps1` | **PASS** | **`26/26`** active runtime gates passed (`exit 0`, duration `17m44s`). |
| POSIX Gate Runner | `./check.sh` | **PASS** | **`26/26`** active runtime gates passed (`exit 0`, duration `17m45s`, Git Bash without `MSYS_NO_PATHCONV`). |
| Backend Full Suite | `.\mvnw.cmd spotless:check clean test-compile spotbugs:check test` | **PASS** | **`2,076/2,076`** Maven tests passed (`Failures: 0, Errors: 0, Skipped: 0`); Spotless **`891` files clean**; `SpotBugs` **`0/0`**; `-Xlint:all -Werror` `0` warnings. |
| SQL Lint | `sqlfluff lint backend/.../V82__contact_requests_and_access_logs.sql backend/.../V83__dev_ut03_contact_seed.sql --dialect postgres` | **PASS** | **`0`** SQLFluff violations (`35` prod / `63` dev). |
| Real Java LSP | `redhat.java` + `vmware.vscode-spring-boot` | **PASS** | **`229/229`** Java files verified with **`0/0`** errors/warnings and **`0` Eclipse debris**. |
| OpenAPI Contract | `OpenApiCoverageIntegrationTest` & `AiGovernanceIntegrationTest` | **PASS** | **`150` paths / `171` operations** on `/api/api-docs` (`4/4` on `/api/api-docs/public-jobs`). |
| Frontend Vitest (x3) | `npm --prefix frontend run test -- --run` (3 consecutive runs) | **PASS** | **`101/101`** test files, **`1,122/1,122`** tests passed x3, **`0 act()`** warnings. |
| CSS Gzip Budget | `npm --prefix frontend run build` (`dist/assets/index-*.css`) | **PASS** | **`31,692 B` Node `zlib -9`** / **`31,557 B` GNU `gzip -9`** (`<= 31,744 B`, **`+0 B` new CSS**). |
| Entry JS Gzip Budget | `npm --prefix frontend run build` (`dist/assets/index-*.js`) | **PASS** | **`92,519 B` Node `zlib -9`** / **`92,304 B` GNU `gzip -9`** (`<= 105,000 B`). |
| Contrast Audit | `node scripts/compute-contrast.mjs` | **PASS** | **`149/149`** color pairs, `0` violations. |
| Docs & Config Lint | `markdownlint-cli2`, `cspell`, agent-config validators | **PASS** | `docs/ut03/*`, `docs/01-architecture-overview.md`, `docs/nt02/permission-matrix.md`, `docs/conventions.md`, `README.md` verified with **`0`** lint/spell/config errors. |

---

## 3. Fresh Docker Compose & E2E Evidence (`52` Suites + Repeat Run 2)

- **Clean Run 1 (`docker compose --env-file .env.example up -d --build --wait` -> `node e2e/run-all.mjs`)**: **`52/52` suites PASS**, **`490` cases**, **`4,805` assertions** (`94.23s`).
- **Repeat Run 2 on live stack (without DB reset)**: **`48/52` PASS** — `test_ut03_contact_protection` (**`4` cases / `80` assertions**), `test_dn03_hr_sourcing` (**`6/93`**), `test_ai_interview_practice` (**`6/78`**), `test_openapi_docs` (**`6/245`**), and `test_internship_placements` (**`7/108`**) all **PASSED x2** (`LEAKED_UT03=0`, `CONTACT_REQUESTS=1:PENDING`, `CONTACT_LOGS=1`, `PRACTICES=1:DONE`, `APPS=1..9`, `HR1_MCP=true`).
- Post-run hygiene: `mock/data.json` = `0` diff; after `docker compose down -v`, `0/0/0` `rikkei*` containers/volumes/networks.

---

## 4. Final Gate 2 — Independent Review Evidence

- **Reviewer (`26cfb798`) + Challenger (`57adb4c3`)**: **PASS — `0` defects** (verified after tightening `userId` cleanup in `test_ut03_contact_protection.test.mjs`, adding nested `[role="dialog"]` Escape guard between `HrCandidatesPage` drawer and `RequestContactModal`, removing stale `.rj-stack-0`, and aligning `docs/ut03/README.md:31,46`).

---

## 5. Host `/browser` Verification (`PASS 100%`)

Executed live against the merged Docker Compose stack (`http://127.0.0.1:3000`, `0` `console.error`, `0` `pageerror`, `0` HTTP `429`, `0` HTTP `>= 500`):

- **Batch 1 (`74f1a889`) — PASS 100%**:
  - [x] Unauthenticated redirects to `/login` verified cleanly.
  - [x] `hr2` `/hr/candidates`: Direction A (`107` `.rj-*` classes, `0` emoji, `0` raw enum labels, `0` email/phone PII), nested dialog (`Chi tiết ứng viên` drawer -> `RequestContactModal` with `Tab` focus trapped inside modal and `Escape` closing only the child modal).
  - [x] `hr2` `/hr/jobs/2/candidates`: submits `RequestContactModal` with Job `#2` preselected (`201`, `id=2`, `"Chờ duyệt"`).
  - [x] `staff1` `/staff/contact-requests`: empty reject reason blocked client-side, rejects `id=1` (`"Đã từ chối"`), approves `id=2` (`"Đã duyệt"`).
  - [x] `hr2` clicks `"Xem liên hệ"` twice -> reveals `candidate2@rikkeijobs.test` + `0912345678` and records `2` audit log rows.
  - [x] `staff1` `/staff/contact-logs` (`3` rows + filter) and `candidate2` & `candidate1` `/candidate/contact-logs` (**`15`** `CANDIDATE` nav items; `candidate2` sees Company 2 only, `candidate1` sees Company 1 only, **`0` HR PII** exposed).
- **Batch 2 (`6d04296e`) — PASS 100%**:
  - [x] **`16/16`** responsive viewport matrix (`320..1920` + `640x450`, Light & Dark) across all 5 pages (**`80/80` combinations**) + mobile drawer (**`4/4`**): **`0` horizontal overflow**, **`0` element overlaps**.
  - [x] Regressions (`DN-05`, `AI-03`, `DN-03`, `DN-06` `<MatchScoreCard>`) PASS cleanly.
  - [x] Swagger UI (`/api/docs`) displays all `9/9` `UT-03` endpoints (`150/171`) & `4/4` `public-jobs`.
