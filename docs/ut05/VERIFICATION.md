# UT-05 (`T023804`) — Verification Evidence

> **Status**: **M2 Verified & M3-Docs Complete — `M3-E2E`, Full Backend Maven/LSP (Post-Merge), `Final Gate 1`, `Final Gate 2`, and `Host /browser` are `PENDING`**.

---

## 1. Completed Pre-Gate Work Verified (`M1`, `M2`, `M3-Docs`)

### 1.1 Merge & Backend Deliverables (`M1`)

- **Stacked-Branch Flyway Alignment (`V84` / `V85`)**:
  - Removed stale pre-merge `V71__contact*` / `V72__dev_ut03*` files, kept `origin/develop` (`V79` `DN-03`, `V80`/`V81` `AI-03`, `V82`/`V83` `UT-03`) intact, and renumbered `UT-05` to `V84__job_views_and_report_indexes.sql` (**`36` prod**) and `V85__dev_ut05_recruitment_report_seed.sql` (**`65` dev**).
- **Hardening Verified in Source**:
  - `RecruitmentReportServiceImpl#validateAndNormalizeCourseName` (`RecruitmentReportServiceImpl.java:546-569`): rejects ISO control chars, non-space whitespace, format/line/paragraph separators, and length `> 120` with `400 VALIDATION_ERROR`.
  - `RecruitmentReportExcelExporter#neutralizeFormula` (`RecruitmentReportExcelExporter.java:341-366`): prefixes `'` when either the leading char (`=`, `+`, `-`, `@`, `\t`, `\r`, `\n`) or trimmed leading char (`=`, `+`, `-`, `@`) could execute spreadsheet formulas across `Tổng quan`, `Theo JD`, and `Theo doanh nghiệp`.
  - `RecruitmentReportIntegrationTest#staffCanFilterByCourseAndViewAllCompanies` (`RecruitmentReportIntegrationTest.java:232-241`): asserts `$.totals.applied = 9` (`V22` `7` + `V70` `2` `K25` applications) and `$.totals.views = 45` (`V85`).
  - `OpenApiCoverageIntegrationTest.java:1045-1056`: asserts **`152` paths / `173` operations** (`+ 4/4 public-jobs`) and validates `GET /api/v1/reports/recruitment` & `/export`.

### 1.2 Frontend Verification (`M2` — Executed on Merged Working Tree)

| Check | Command | Outcome | Verified Evidence & Raw Numbers |
| :--- | :--- | :--- | :--- |
| Frontend Unit Suite | `npm --prefix frontend test -- --run` | **PASS** | **`102/102`** test files, **`1,125/1,125`** tests passed (`30.93s`, includes `RecruitmentReportUT05.test.tsx`, `SharedAppLayout.test.tsx`, `roleUtils.test.ts` with `54` protected routes). |
| Vite Production Build | `npm --prefix frontend run build` | **PASS** | **`267` modules transformed**, built in `328ms`. |
| CSS Gzip Budget | Node `zlib.gzipSync(..., { level: 9 })` on `dist/assets/index-CmS6UdTT.css` | **PASS** | Raw `207,789 B`, Node `zlib -9` = **`31,692 B`** (`<= 31,744 B`, **`+0 B` net new CSS** after deleting `173` UT-05 CSS lines). |
| Entry JS Gzip Budget | Node `zlib.gzipSync(..., { level: 9 })` on `dist/assets/index-BGEn6xko.js` | **PASS** | Raw `316,451 B`, Node `zlib -9` = **`92,710 B`** (`<= 105,000 B`). |
| Design System Contrast | `node scripts/compute-contrast.mjs` | **PASS** | **`149/149`** color pairs audited, `0` violations, `0` surface separation or border failures. |

### 1.3 Documentation & Hygiene (`M3-Docs`)

- `cspell.json`: added `8` missing legitimate OOXML/domain terms (`openxmlformats`, `officedocument`, `spreadsheetml`, `ooxml`, `baos`, `rels`, `calibri`, `apos`) to clear all `43` pre-fix CSpell alerts across `4` backend report files.
- Updated `docs/ut05/{DECISIONS,README,VERIFICATION,PR_DESCRIPTION}.md`, `docs/01-architecture-overview.md` (`Section 4.19`), `docs/nt02/permission-matrix.md` (rows `79..80`, `54` protected routes), `docs/conventions.md` (`152/173` OpenAPI), and `README.md`.

---

## 2. Pending Final Gates (`Rule 04` Honest Status)

| Milestone / Gate | Status | Scope Remaining |
| :--- | :--- | :--- |
| Backend Full Suite + LSP | **PENDING** | Run `.\mvnw.cmd spotless:check clean test-compile spotbugs:check test` + real Java LSP (`redhat.java` + `vmware.vscode-spring-boot`) + SQLFluff on final merged commit. |
| `M3-E2E` | **PENDING** | Add/run `UT-05` E2E suite in `e2e/` (`run-all.mjs`) and run full Docker Compose E2E (`up -d --build --wait`, Run 1 + Repeat Run 2). |
| Final Gate 1 | **PENDING** | Execute `.\check.ps1` (`26/26`) and `./check.sh` (`26/26` without `MSYS_NO_PATHCONV`), plus Vitest x3 (`0 act()`) and GNU `gzip -9` check on committed tree. |
| Final Gate 2 | **PENDING** | Independent Cold-Start `Reviewer` and Empirical `Challenger` review. |
| Host `/browser` Verification | **PENDING** | Live Playwright/Chromium walkthrough on `http://127.0.0.1:3000` (`hr2`, `staff1`, Light/Dark responsive matrix, `.xlsx` download, Swagger UI `/api/docs`, `0` console/page/`>=400` errors). |
