# UT-05 (`T023804`) — Verification Evidence

> **Status**: **Gate 2 Repairs Applied (`M1`, `M2`, `M3-Docs`) & `M3-E2E` Baseline Run Complete (`53/53` + `8/8` on `eabfcd7`) — Re-verification of `Final Gate 1`, `Docker E2E x2`, `Gate 2`, and `Host /browser` on the final repaired tree is `PENDING`**.

---

## 1. Completed Deliverables & Gate 2 Repairs Verified (`M1`, `M2`, `M3-E2E`, `M3-Docs`)

### 1.1 Backend & Gate 2 Repairs (`M1`)

- **Stacked-Branch Flyway Alignment (`V84` / `V85`)**:
  - Removed stale pre-merge `V71__contact*` / `V72__dev_ut03*` files, kept `origin/develop` (`V79` `DN-03`, `V80`/`V81` `AI-03`, `V82`/`V83` `UT-03`) intact, and renumbered `UT-05` to `V84__job_views_and_report_indexes.sql` (**`36` prod**) and `V85__dev_ut05_recruitment_report_seed.sql` (**`65` dev**).
- **Hardening & Half-Open Date Range Fix (`RecruitmentReportServiceImpl`)**:
  - `validateAndNormalizeCourseName` (`RecruitmentReportServiceImpl.java`): rejects ISO control chars, non-space whitespace, format/line/paragraph separators, and length `> 120` with `400 VALIDATION_ERROR`.
  - `RecruitmentReportExcelExporter#neutralizeFormula`: prefixes `'` when raw or trimmed leading char triggers formula evaluation (`=`, `+`, `-`, `@`, `\t`, `\r`, `\n`) across `Tổng quan`, `Theo JD`, and `Theo doanh nghiệp`.
  - **Half-open PostgreSQL `TIMESTAMPTZ` boundary**: switched `RecruitmentReportServiceImpl` + **`10/10` queries** to `[from@00:00+07:00, (to+1)@00:00+07:00)` (`< :toTs`), preventing `LocalTime.MAX` microsecond rounding into the next day, backed by PostgreSQL boundary tests.
- **Full Backend Verification on Gate 2 Repair Tree**:
  - Full Maven suite: **`2,088/2,088` tests PASS**, `Spotless` **`0/0`**, `SpotBugs` **`0/0`**, Real Java LSP (`redhat.java` + `vmware.vscode-spring-boot`) **`0/0`** (`0` Eclipse debris).
  - `RecruitmentReportIntegrationTest.java:232-241`: asserts `$.totals.applied = 9` (`V22` `7` + `V70` `2` `K25`) and `$.totals.views = 45` (`V85`).
  - `OpenApiCoverageIntegrationTest.java:1045-1056`: asserts **`152` paths / `173` operations** (`+ 4/4 public-jobs`).

### 1.2 Frontend Direction A & Gate 2 Repairs (`M2`)

- **Gate 2 Fixes**: Deduplicated `6` redundant `types.ts` copies (`-534` lines), deduplicated Y-axis ticks (`['0', '1']`, **`0` React `key` warnings**), omitted penultimate X-axis tick label when `(count - 1) % labelStep === 1`, and added inline `> 366`-day validation without wiping existing tables or blocking `Xuất Excel`.

| Check | Command | Outcome | Verified Evidence & Raw Numbers |
| :--- | :--- | :--- | :--- |
| Frontend Unit Suite (x3) | `npm --prefix frontend test -- --run` (3 consecutive runs) | **PASS** | **`102/102`** test files, **`1,127/1,127`** tests passed x3, **`0 act()`** warnings (includes `RecruitmentReportUT05.test.tsx`, `SharedAppLayout.test.tsx`, `roleUtils.test.ts` with `54` protected routes). |
| CSS Gzip Budget | `npm --prefix frontend run build` (`dist/assets/index-*.css`) | **PASS** | **`31,692 B` Node `zlib -9`** / **`31,557 B` GNU `gzip -9`** (`<= 31,744 B`, **`+0 B` net new CSS**). |
| Entry JS Gzip Budget | `npm --prefix frontend run build` (`dist/assets/index-*.js`) | **PASS** | **`92,694 B` Node `zlib -9`** / **`92,486 B` GNU `gzip -9`** (`<= 105,000 B`). |
| Design System Contrast | `node scripts/compute-contrast.mjs` | **PASS** | **`149/149`** color pairs audited, `0` violations, `0` surface separation or border failures. |

### 1.3 E2E Baseline Run (`M3-E2E` on `eabfcd7` Prior to Gate 2 Repairs)

- Completed `e2e/tier1-features/test_ut05_recruitment_report.test.mjs`, updated `test_openapi_docs.test.mjs` (`152` paths / `173` ops), and registered `53` suites in `e2e/run-all.mjs`.
- Baseline Docker Compose E2E on `eabfcd7`: **`53/53` suites PASS (`493` cases)** + **`8/8` sequential repeatability PASS**. *(Re-run on the Gate 2 repaired tree is queued below.)*

### 1.4 Documentation & Hygiene (`M3-Docs`)

- `cspell.json`: added `8` legitimate OOXML/domain terms (`openxmlformats`, `officedocument`, `spreadsheetml`, `ooxml`, `baos`, `rels`, `calibri`, `apos`), clearing all `43` prior CSpell alerts (`1,668` files checked, `0` issues).
- Updated `docs/ut05/{DECISIONS,README,VERIFICATION,PR_DESCRIPTION}.md`, `docs/01-architecture-overview.md` (`Section 4.19`), `docs/nt02/permission-matrix.md` (rows `79..80`, `54` protected routes), `docs/conventions.md` (`152/173` OpenAPI), and `README.md`.

---

## 2. Pending Final Re-Verification Gates (`Rule 04` Honest Status)

| Gate | Status | Scope Remaining |
| :--- | :--- | :--- |
| Final Gate 1 (`.\check.ps1` / `./check.sh` / Docker E2E x2) | **PENDING** | Re-run full `.\check.ps1` (`26/26`), `./check.sh` (`26/26` without `MSYS_NO_PATHCONV`), and fresh Docker Compose E2E Run 1 (`53/53`) + Repeat Run 2 on the newly staged Gate 2 repair tree. |
| Final Gate 2 (`Reviewer` & `Challenger`) | **PENDING** | Independent re-verification of the Gate 2 repair fixes (`M1`, `M2`, `M3-Docs`) and final commit. |
| Host `/browser` Verification | **PENDING** | Live Playwright/Chromium walkthrough on `http://127.0.0.1:3000` (`hr2`, `staff1`, Light/Dark responsive matrix, `.xlsx` download, Swagger UI `/api/docs`, `0` console/page/`>=400` errors). |
