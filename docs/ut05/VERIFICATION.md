# UT-05 (`T023804`) — Verification Evidence (`23930d3`)

> **Status**: **ALL GATES VERIFIED PASS (`23930d3`)** — Final Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`, Backend Maven/Spotless/SpotBugs/LSP, Frontend Vitest x3/Build/Budgets/Contrast, Fresh Docker Compose E2E `53/53` + Sequential Repeat Run 2 `8/8`), Final Gate 2 (`Reviewer` + `Challenger`, `0` defects), and Host `/browser` Verification (`Batch 1` `5ecb328c` & `Batch 2` `30e10e73`) **ALL PASSED 100%**.

---

## 1. Merge & Gate 2 Repairs Verified (`M1` & `M2`)

- **Stacked-Branch Flyway Alignment (`V84` / `V85`)**:
  - Purged stale pre-merge `V71__contact*` / `V72__dev_ut03*` files, kept `origin/develop` (`V79` `DN-03`, `V80`/`V81` `AI-03`, `V82`/`V83` `UT-03`) intact, and renumbered `UT-05` to `V84__job_views_and_report_indexes.sql` (**`36` prod**) and `V85__dev_ut05_recruitment_report_seed.sql` (**`65` dev**).
- **Backend Security, Concurrency & Date Window Fixes (`M1`)**:
  - `validateAndNormalizeCourseName` (`RecruitmentReportServiceImpl.java`): rejects ISO control chars, non-space whitespace, format/line/paragraph separators, and length `> 120` with `400 VALIDATION_ERROR`.
  - `RecruitmentReportExcelExporter#neutralizeFormula`: prefixes `'` when raw or trimmed leading char triggers formula evaluation (`=`, `+`, `-`, `@`, `\t`, `\r`, `\n`) across `Tổng quan`, `Theo JD`, and `Theo doanh nghiệp`.
  - **Half-open PostgreSQL `TIMESTAMPTZ` boundary**: switched `RecruitmentReportServiceImpl` + **`10/10` queries** to `[from@00:00+07:00, (to+1)@00:00+07:00)` (`< :toTs`), preventing `LocalTime.MAX` microsecond rounding into the next day, backed by PostgreSQL boundary tests.
  - `RecruitmentReportIntegrationTest.java:232-241`: asserts `$.totals.applied = 9` (`V22` `7` + `V70` `2` `K25`) and `$.totals.views = 45` (`V85`).
- **Frontend Direction A & Gate 2 Polish (`M2`, `+0 B` CSS)**:
  - Deduplicated `6` redundant `types.ts` copies (`-534` lines), deduplicated Y-axis ticks (`['0', '1']`, **`0` React `key` warnings**), omitted penultimate X-axis tick label when `(count - 1) % labelStep === 1`, and added inline `> 366`-day filter validation without wiping existing tables or blocking `Xuất Excel`.
  - Removed `173` redundant UT-05 CSS lines from `recruitment.css`, repaired `4` chart color tokens using verified `--rj-*` primitives, and upgraded `RecruitmentReportPage.tsx` to `.rj-page`, `<PageHeader headingLevel={1}>`, `.rj-kpi-ribbon`, `.rj-grid-8-4`, and `.rj-data-table rj-data-table--compact`.

---

## 2. Final Gate 1 — Repository CI & Build Evidence (`23930d3`)

| Milestone / Gate | Command / Tool | Outcome | Evidence & Raw Numbers |
| :--- | :--- | :--- | :--- |
| Windows Gate Runner | `.\check.ps1` | **PASS** | **`26/26`** active runtime gates passed (`exit 0`, duration `18m26s`). |
| POSIX Gate Runner | `./check.sh` | **PASS** | **`26/26`** active runtime gates passed (`exit 0`, duration `18m22s`, Git Bash without `MSYS_NO_PATHCONV`). |
| Backend Full Suite | `.\mvnw.cmd spotless:check clean test-compile spotbugs:check test` | **PASS** | **`2,088/2,088`** Maven tests passed (`Failures: 0, Errors: 0, Skipped: 0`); Spotless **`0`** issues; `SpotBugs` **`0/0`**. |
| Real Java LSP | `redhat.java` + `vmware.vscode-spring-boot` | **PASS** | **`19/19`** `UT-05` Java files verified with **`0/0`** errors/warnings and **`ECLIPSE_DEBRIS_COUNT=0`**. |
| OpenAPI Contract | `OpenApiCoverageIntegrationTest` | **PASS** | **`152` paths / `173` operations** on `/api/api-docs` (`4/4` on `/api/api-docs/public-jobs`). |
| Frontend Vitest (x3) | `npm --prefix frontend test -- --run` (3 consecutive runs) | **PASS** | **`102/102`** test files, **`1,127/1,127`** tests passed x3, **`0 act()`** warnings. |
| CSS Gzip Budget | `npm --prefix frontend run build` (`dist/assets/index-*.css`) | **PASS** | **`31,692 B` Node `zlib -9`** / **`31,557 B` GNU `gzip -9`** (`<= 31,744 B`, **`+0 B` net new CSS**). |
| Entry JS Gzip Budget | `npm --prefix frontend run build` (`dist/assets/index-*.js`) | **PASS** | **`92,694 B` Node `zlib -9`** / **`92,486 B` GNU `gzip -9`** (`<= 105,000 B`). |
| Contrast Audit | `node scripts/compute-contrast.mjs` | **PASS** | **`149/149`** color pairs, `0` violations. |
| Docs & Config Lint | `markdownlint-cli2`, `cspell`, agent-config validators | **PASS** | `cspell`: **`1,668` files, `0` issues**; `markdownlint-cli2`, `validate-agent-config`, `sync-agent-config --check`, `check-version-drift`, `check-gate-sync`: **`0` errors**. |

---

## 3. Fresh Docker Compose & E2E Evidence (`23930d3`)

- **Clean Run 1 (`docker compose --env-file .env.example up -d --build --wait` -> `node e2e/run-all.mjs`)**: **`53/53` suites PASS**, **`493` cases**, **`4,882` assertions** (`99.42s`).
- **Sequential Run 2 (`8/8`, `44/44` tests PASS)**: repeated `UT-05` (`test_ut05_recruitment_report.test.mjs`), `UT-03`, `AI-03`, `DN-03`, `OpenAPI`, and companion suites cleanly without DB drift.
- **Post-run Hygiene**: DB integrity verified cleanly; `mock/data.json` = `0` diff.

---

## 4. Final Gate 2 — Independent Review Evidence (`23930d3`)

- **Reviewer + Challenger**: **PASS — `0` defects** across `backend/**`, `frontend/**`, `e2e/**`, and `docs/**`.

---

## 5. Host `/browser` Verification (`PASS 100%`)

Executed live against the committed Docker Compose stack (`http://127.0.0.1:3000`, `0` `console.error`, `0` `pageerror`, `0` HTTP `429`, `0` HTTP `>= 500`):

- **Batch 1 (`5ecb328c`) — PASS 100%**:
  - [x] `hr2` `/hr/reports`: funnel KPI ribbon displays `13 / 2 / 0 / 0 / 0` (`15.38%`), filtering `Job #2` updates cleanly to `8 / 1` (`12.50%`).
  - [x] Empty date range renders `0` across all funnel metrics with **`0` duplicate React `key` console errors**.
  - [x] `> 366`-day range triggers inline validation error while preserving existing tables and leaving `Xuất Excel` functional (`.xlsx` download **`4,546 B`**).
  - [x] `staff1` `/staff/reports`: global funnel displays `45 / 9 / 3 / 2 / 1` (`20% / 33.33% / 66.67% / 50%`), filtering `courseName = K25` returns `45 / 9 / 3 / 2 / 1`, filtering Company `1` + `Job #1` returns `10 / 1 / 1 / 0 / 0`, `.xlsx` download **`5,369 B`**.
- **Batch 2 (`30e10e73`) — PASS 100%**:
  - [x] **`16/16`** responsive viewport matrix (`320..1920`, Light & Dark) on both `/hr/reports` and `/staff/reports`: **`0` horizontal overflow**, **`0` element overlaps**, `.rj-grid-8-4` layout balanced, and `Offer` purple/lavender hue clearly distinct in both Light and Dark themes.
  - [x] Swagger UI (`/api/docs`) shows `2/2` `UT-05` endpoints (`152` paths / `173` ops) & `4/4` `public-jobs`.
  - [x] Regressions (`UT-03`, `AI-03`, `DN-02`, `DN-03`, `DN-06`): **100% PASS**.
