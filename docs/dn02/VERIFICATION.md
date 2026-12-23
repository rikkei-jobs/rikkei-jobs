# DN-02 (`T023295`) Verification Evidence

- **Branch**: `feature/t023295-dn02-job-description` (uncommitted)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status Summary**:
  - **M1 & Final Gate 1 (Backend, Flyway `V73`/`V74`, `PESSIMISTIC_WRITE`, Real LSP & Tests)**: **PASS** (`2,001/2,001` Maven Surefire tests PASS, Spotless `797/797` clean, SpotBugs `0/0`, SQLFluff `0`, Real `redhat.java` + `vmware.vscode-spring-boot` `0/0` across `45` Java files with `0` Eclipse debris, OpenAPI `125` paths / `144` ops + `4/4` `public-jobs`)
  - **M2 & Final Gate 1 (Frontend Direction A HR `"JD"` 2-Step Wizard & CSS Budget)**: **PASS** (`92/92` files / `1,082/1,082` Vitest tests x3 `0 act()`, `0 B` new CSS, CSS `dist/assets/index-*.css` `31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`, Entry JS `dist/assets/index-*.js` `91,378 B` Node / `91,210 B` GNU `<= 105,000 B`, Contrast `149/149`, ESLint `0` / `tsc 0` / Prettier `0`)
  - **M3-Docs (`cspell.json` `"parttime"`/`"etown"`, `docs/dn02/*`)**: **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `check-gate-sync.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` all exit `0`)
  - **M3-E2E & Final Gate 1 (`.\check.ps1`, `./check.sh`, Docker E2E `47/47`)**: **PASS** (`.\check.ps1`: `26/26 PASS` in `22m19s` | `./check.sh`: `26/26 PASS` in `17m48s` | Fresh Docker Compose E2E: `47/47` suites PASS, `463` cases, `4,328` assertions, `mock/data.json` `0` diff)
  - **Final Gate 2 (`Reviewer` + `Challenger`)**: **PASS (`0 defects`)**
  - **Host `/browser` Verification (`http://127.0.0.1:3000`)**: **`HOST-VERIFIED PASS (2 Batches: 65046f22, 3a6e9cd5)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## 1. Backend, Flyway (`V73`/`V74`), Rule 13/14 & Real LSP — PASS

- **Flyway (`V73` / `V74`) & Domain Contracts**:
  - `V73__dn02_job_description_schema.sql` (`30` prod migrations total): enriches `jobs` (`position`, `level`, `quantity`, `city`, `address`, `work_mode`, `salary_min`, `salary_max`, `requirements`, `benefits`, `created_by` scalar, `rejection_reason`, widened `chk_jobs_type` / `chk_jobs_status`, `idx_jobs_company_status_created`) and `job_skills` (`skill_id INTEGER` scalar per Rule 14, `chk_job_skills_required_level`, `uq_job_skills_job_skill_code`).
  - `V74__dev_dn02_job_seed.sql` (`55` dev migrations total): backfills `job_skills.skill_id` and enriches `jobs` `id = 1..14`, preserving `totalOpenJobs = 12`, Company `2` `[2, 8, 12]`, `users = 9`, and `hr1` `must_change_password = TRUE`.
  - Implemented `SkillCatalogController` (`GET /api/v1/skills`), `HrJobManagementController` (`POST /api/v1/jobs`, `PUT /api/v1/jobs/{jobId}` with optional atomic `skills` for `APPROVED -> PENDING`, `PUT /api/v1/jobs/{jobId}/skills`, `GET /api/v1/companies/me/jobs` registered before `/api/v1/companies/{id}` with `O(1)` batch skill loading, `POST /submit`, `POST /close`), and scoped `GET /api/v1/jobs/{jobId}` (`HrJobManagementServiceImpl` using `PESSIMISTIC_WRITE`, `Clock` `Asia/Ho_Chi_Minh`, and `OwnershipGuard` `404` anti-IDOR).
- **Measured Final Gate 1 Backend Results**:
  - Maven suite (`.\mvnw.cmd spotless:check clean test-compile spotbugs:check test`): **`2,001/2,001` Surefire tests PASS**.
  - Spotless AOSP: **PASS** (`797/797` Java files clean, `0` violations).
  - SpotBugs (`Max`/`Medium`): **PASS** (`0/0`).
  - SQLFluff (`V73`/`V74` & all migrations): **PASS** (`0` errors).
  - Real Language Servers (`45` Java files): `redhat.java` and `vmware.vscode-spring-boot` (**`0/0`** errors/warnings, **`0` Eclipse workspace debris**).
  - OpenAPI (`OpenApiCoverageIntegrationTest`): **`125` paths / `144` operations** on `/api/api-docs` + **`4/4`** on `/api/api-docs/public-jobs`.

---

## 2. Frontend Direction A & CSS Budget — PASS

- **Direction A Implementation**:
  - Registered HR `"JD"` sidebar entry (`/hr/jobs`) and routes `/hr/jobs`, `/hr/jobs/new`, and `/hr/jobs/:jobId/edit` (`PROTECTED_ROUTE_POLICIES`: `42` routes), preserving `"Tuyển dụng"` active on `/hr/jobs/:jobId/applications`.
  - Implemented `HrJobsPage.tsx`, `HrJobWizardPage.tsx` (2-step wizard with `INTERNSHIP` fields, `Asia/Ho_Chi_Minh` deadline, salary bounds, and 20-skill matrix slider `0..100`), `JobStatusBadge.tsx`, and `hrJobsApi.ts` with **`0 B` new CSS** (`components.css` untouched, portaled `.rj-dialog` `"Đóng JD"` confirmation modal).
- **Measured Final Gate 1 Frontend Results**:
  - Vitest (`3` consecutive runs): **`92/92` test files, `1,082/1,082` tests x3 PASS (`0` `act()` warnings)**.
  - Production CSS (`dist/assets/index-*.css`): **`31,692 B`** Node `zlib -9` / **`31,557 B`** GNU `gzip -9` (`0 B` new CSS, `<= 31,744 B` ceiling, **PASS**).
  - Entry JS (`dist/assets/index-*.js`): **`91,378 B`** Node `zlib -9` / **`91,210 B`** GNU `gzip -9` (`<= 105,000 B` ceiling, **PASS**).
  - `node scripts/compute-contrast.mjs`: **`149/149` pairs PASS**.
  - ESLint (`0`) / TypeScript `tsc` (`0`) / Prettier (**PASS**).

---

## 3. Docs, Config Sync & Linters (M3-Docs) — PASS

- Executed from repository root (`rikkei-jobs`):
  - `node scripts/sync-agent-config.mjs --check`: **PASS** (`exit 0`).
  - `node scripts/validate-agent-config.mjs`: **PASS** (`Checks 1..10`, `exit 0`).
  - `node scripts/check-version-drift.mjs`: **PASS** (`exit 0`).
  - `node scripts/check-gate-sync.mjs`: **PASS** (`exit 0`).
  - `npx --yes "markdownlint-cli2@0.24.0" "docs/dn02/**/*.md" "**/*.md" "#**/node_modules/**" "#backend/target/**" "#frontend/dist/**" "#**/.agents/**"`: **PASS** (`0` issues, `exit 0`).
  - `npx --yes --package "cspell@10.4.1" --package "@cspell/dict-vi-vn@3.0.7" cspell --no-progress "docs/dn02/**/*.md" "cspell.json" "**/*.{md,java,ts,tsx,js,mjs,sql,yml,json,jsonc}"`: **PASS** (`0` issues, `exit 0`).
  - `git diff --check`: **PASS** (`exit 0`).

---

## 4. Final Gate 1 (`check.ps1`, `check.sh`, Docker E2E) & Final Gate 2 — PASS

- **Quality Gate Runners (`Final Gate 1`)**:
  - `.\check.ps1`: **`26/26 PASS`** (`22m19s`, exit `0`).
  - `./check.sh`: **`26/26 PASS`** (`17m48s`, exit `0`).
- **Fresh Docker Compose E2E**:
  - Full E2E suite: **`47/47` suites PASS (`463` cases, `4,328` assertions)**, including `e2e/tier1-features/test_dn02_jobs.test.mjs`, `test_openapi_docs.test.mjs` (`125/144` + `4/4`), and `test_rbac_matrix_boundaries.test.mjs`.
  - `mock/data.json`: **`0` diff** (`git diff -- mock/data.json` empty).
- **Final Gate 2 (`Reviewer` + `Challenger`)**: **PASS (`0` defects)**.

---

## 5. Host `/browser` Verification (`http://127.0.0.1:3000`) — `HOST-VERIFIED PASS`

- **Global Telemetry across Batch 1 (`65046f22`) & Batch 2 (`3a6e9cd5`)**: **`0` `console.error`**, **`0` `pageerror`**, **`0` HTTP `429`**, **`0` HTTP `>= 500`**.
- **Batch 1 (`65046f22`)**:
  - Auth redirect & `candidate1` RBAC guard verified; `hr2` `HrHomePage` showed `"Quản lý JD"` + `"JD"` nav active on `/hr/jobs`, while `"Tuyển dụng"` stayed active on `/hr/jobs/2/applications`.
  - Verified Direction A compliance (`144` `.rj-*` classes, `0` emoji, full Vietnamese diacritics), `7` status filter tabs, `REJECTED` reason banner & resubmit (`-> PENDING`).
  - Verified 2-step wizard `INTERNSHIP` fields (`preferredBatch` & `durationWeeks`), `(VNĐ)` unit, client/server validation blocking past deadline, `salaryMin > salaryMax`, and `0` mandatory skills; verified `DRAFT` create & edit (`75/100` slider) -> `PENDING` read-only (`16/16` locked).
  - Verified `Job 2` (`APPROVED`) & `Job 12` (`EXPIRED`) atomic `PUT` -> `PENDING` (`0` `409`/`400`), `"Đóng JD"` modal `Escape` focus restore + confirm close (`CLOSED`), and anti-IDOR `hr2` `/hr/jobs/11/edit -> 404` (`0` Company `1` leak).
- **Batch 2 (`3a6e9cd5`)**:
  - `/hr/jobs` **`16/16` viewport matrix** (Light & Dark) + **`4/4` mobile `"Đóng JD"` dialog** (`withinVp=true`, `Escape` restores focus).
  - `/hr/jobs/new` Step 1 `INTERNSHIP` **`16/16`** + Step 2 Skill Slider **`10/10`** (`0` overflow / `0` overlap).
  - Cross-route regression verified (`/hr/interns`, `/hr/board`, `/hr/recruitment`, `/jobs`).
  - Swagger UI (`/api/docs`) verified all `8` `DN-02` endpoints (`/api/api-docs` = **`125` paths / `144` ops**, `/api/api-docs/public-jobs` = **`4/4`**).

---

## 6. Thay đổi test hiện có

Per Team Lead conditional approval (documented in [`PHASE0_ACK.md`](PHASE0_ACK.md)), implementing `DN-02` required updating three existing pre-`DN-02` test assertions whose contracts changed intentionally:

1. **`backend/src/test/java/com/rikkei/jobs/security/RbacPermissionMatrixIntegrationTest.java:2124-2133`**
   - **Reason**: Under `DN-02`, `GET /api/v1/jobs/{jobId}` allows an owning `HR` (`principal.getCompanyId().equals(job.getCompanyId())`) to read their own company's JDs across all statuses (`DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `CLOSED`, `EXPIRED`). Therefore `hr2@rikkeijobs.test` (`company_id = 2`) reading Company `2`'s `EXPIRED` `V12` Job `12` shifts from `404 NOT_FOUND` to `200 OK`, while cross-company `DRAFT` Job `11` and missing Job `999999` remain `404 NOT_FOUND`.
2. **`backend/src/test/java/com/rikkei/jobs/candidate/GapAnalysisIntegrationTest.java:593-617`**
   - **Reason**: Aligned `D6 Group B` assertion with the exact same `DN-02` own-company HR JD visibility rule (`hr2@rikkeijobs.test` receives `200 OK` on own-company `EXPIRED` Job `12` and `404 NOT_FOUND` on unowned `DRAFT` Job `11` and missing Job `999999`).
3. **`e2e/tier2-boundaries/test_rbac_matrix_boundaries.test.mjs:376-388,673`**
   - **Reason (lines `376-388`)**: Updated `HR` role assertion on `GET /api/v1/jobs/12` from `404` to `200 OK` (while non-`HR` roles continue receiving `404 NOT_FOUND` and `DRAFT /jobs/11` / missing `/jobs/999999` remain `404 NOT_FOUND` for all roles including `HR`).
   - **Reason (line `673`)**: Previously unmapped `PUT /api/v1/jobs/1` was used as an unsupported HTTP method probe; because `DN-02` introduces `PUT /api/v1/jobs/{jobId}` (`ROLE_HR`), the unsupported-method probe shifted to `PATCH /api/v1/jobs/1` (`line 676` in the updated test).
