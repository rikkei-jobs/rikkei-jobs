# T023295 — DN-02: Job Description Authoring, Skill Matrix & HR Lifecycle Management

- **Task**: `T023295` (`DN-02` — Job Description Management & Skill Requirements)
- **Branch**: `feature/t023295-dn02-job-description` (uncommitted)
- **Target Branch**: `develop`
- **Vietnamese Companion**: [`README.vi.md`](README.vi.md)
- **Migrations**: `V73__dn02_job_description_schema.sql` (`30` prod migrations) & `V74__dev_dn02_job_seed.sql` (`55` dev migrations)
- **Status**: Backend M1 + Final Gate 1 **PASS** (`2,001/2,001` Maven tests, Spotless `797/797`, SpotBugs `0/0`, Real `redhat.java` & `vmware.vscode-spring-boot` `0/0` across `45` Java files with `0` Eclipse debris, OpenAPI `125/144` + `4/4`) | Frontend Direction A M2 + Final Gate 1 **PASS** (`92/92` files / `1,082/1,082` Vitest x3 `0 act()`, `0 B` new CSS, CSS `31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`, Entry JS `91,378 B` Node / `91,210 B` GNU `<= 105,000 B`, Contrast `149/149`, ESLint/tsc/Prettier `0`) | Docker E2E **PASS** (`47/47` suites, `463` cases, `4,328` asserts, `mock/data.json` `0` diff) | Final Gate 1 (`.\check.ps1` `26/26` `22m19s`, `./check.sh` `26/26` `17m48s`) & Final Gate 2 (`Reviewer` + `Challenger` `0 defects`) **PASS** | M3-Docs **PASS** | **`HOST-VERIFIED PASS (2 Batches: 65046f22, 3a6e9cd5)`** (`0` console/page/`429`/`500` errors; see [`VERIFICATION.md`](VERIFICATION.md))

---

## 1. Architecture (`DN-02`), Schema `V73` & Rule 13/14 Contracts

`DN-02` (`T023295`) delivers end-to-end Job Description (JD) authoring, 20-skill matrix configuration, company-scoped HR visibility, and lifecycle transitions (`DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `CLOSED`, `EXPIRED`) while preserving backward compatibility with `TT-02` (`type = 'INTERNSHIP'`), `PublicJobs` (`totalOpenJobs = 12`), `UT-01..UT-07`, and `AI-01`:

1. **Production Schema Evolution (`V73__dn02_job_description_schema.sql`, 30th Prod Migration)**:
   - Extends `jobs` (`company` module) with `position`, `level` (`INTERN`, `FRESHER`, `JUNIOR`, `MIDDLE`, `SENIOR`), `quantity` (`>= 1`, default `1`), `city` (backfilled from `location`), `address`, `work_mode` (`ONSITE`, `HYBRID`, `REMOTE`), `salary_min`, `salary_max` (`chk_jobs_salary_bounds`), `requirements`, `benefits`, `created_by` (`BIGINT` scalar), `rejection_reason`, widened `type` (`RECRUITMENT`, `FULLTIME`, `PARTTIME`, `INTERNSHIP`), widened `status` (`DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `CLOSED`), and composite index `idx_jobs_company_status_created (company_id, status, created_at DESC, id DESC)`.
   - Extends `job_skills` with `skill_id INTEGER` (plain scalar referencing `skills` per Rule 14 — zero cross-module FKs), `chk_job_skills_required_level (0..100)`, and `uq_job_skills_job_skill_code UNIQUE (job_id, skill_code)`.

2. **Dev Seed Enrichment (`V74__dev_dn02_job_seed.sql`, 55th Dev Migration)**:
   - Backfills `job_skills.skill_id` from `skills` and enriches existing `jobs` rows `id = 1..14` with realistic `position`, `level`, `quantity`, `city`, `address`, `work_mode`, `salary_min`, `salary_max`, `requirements`, `benefits`, and `created_by`.
   - Preserves baseline invariants: zero new `APPROVED` jobs (`totalOpenJobs` stays `12`), Company `2` retains `[2, 8, 12]`, `id > 14` untouched, `users = 9`, `hr1` keeps `must_change_password = TRUE`.

3. **Concurrency, Timezone, `O(1)` Queries & Anti-IDOR (`HrJobManagementServiceImpl` + `JobQueryService`)**:
   - **Pessimistic Locking (`PESSIMISTIC_WRITE`)**: All HR JD mutations (`PUT /api/v1/jobs/{jobId}`, `PUT /api/v1/jobs/{jobId}/skills`, `POST /submit`, `POST /close`) acquire `findByIdForUpdate` with `@Lock(LockModeType.PESSIMISTIC_WRITE)` after verifying company ownership (`companyId.equals` -> `404 NOT_FOUND` on cross-company IDOR).
   - **Atomic `APPROVED -> PENDING` Updates**: `PUT /api/v1/jobs/{jobId}` accepts an optional `skills` list inside `UpdateJobRequest`; when an `APPROVED` JD is edited (via `PUT /jobs/{jobId}` or `PUT /jobs/{jobId}/skills`), `HrJobManagementServiceImpl` validates pending invariants (`>= 1` required skill, valid deadline, `salaryMin <= salaryMax`, `quantity >= 1`), atomically replaces skills if provided, transitions `APPROVED -> PENDING` for re-approval, and clears `rejectionReason`. `PENDING` and `CLOSED` JDs return `409 CONFLICT` on edit.
   - **Timezone-Aware Deadline (`Asia/Ho_Chi_Minh`)**: `validateNonPastDeadline` checks both `deadlineDateVn >= todayVn` (`ZoneId.of("Asia/Ho_Chi_Minh")` via injected `Clock`) and `deadline.isAfter(now)` -> `400 VALIDATION_ERROR`.
   - **`O(1)` Batch Listing**: `GET /api/v1/companies/me/jobs` supports 1-based pagination (`page >= 1`, `1 <= size <= 100`) and status filters (`ALL`, `DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `CLOSED`, `EXPIRED`) using batch `jobSkillRepository.findByJobIdIn(jobIds)` + `skillCatalogService.findByCodes(codes)`.
   - **Scoped Visibility on `GET /api/v1/jobs/{jobId}`**: Non-owner authenticated roles read only `APPROVED` non-expired JDs with `createdBy = null` and `rejectionReason = null`; owning `HR` (`principal.getCompanyId().equals(job.getCompanyId())`) can inspect any status (`DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `CLOSED`, `EXPIRED`) including `createdBy` and `rejectionReason`.

---

## 2. OpenAPI Contract (`125` Paths / `144` Operations + `4/4` Public Jobs)

OpenAPI (`dev` profile only, disabled in `prod`) exposes **`125` paths / `144` operations** on `/api/api-docs` (`+6` paths / `+7` operations over `TT-04` `119/137`) plus **`4` paths / `4` operations** on `/api/api-docs/public-jobs`:

| Method & Endpoint | Role / Policy | Success | Key Error Codes |
|---|---|---|---|
| `GET /api/v1/skills` | `AUTHENTICATED_ANY` | `200` (`List<SkillDto>`) | `401 UNAUTHORIZED`, `403 MUST_CHANGE_PASSWORD` |
| `POST /api/v1/jobs` | `HR` | `201` (`JobDetailDto`, `DRAFT`) | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN` / `MUST_CHANGE_PASSWORD`, `404 NOT_FOUND` |
| `PUT /api/v1/jobs/{jobId}` | `HR` (owning company) | `200` (`JobDetailDto`, optional atomic `skills`; `APPROVED -> PENDING`) | `400`, `401`, `403`, `404`, `409 CONFLICT` (`PENDING`/`CLOSED`) |
| `PUT /api/v1/jobs/{jobId}/skills` | `HR` (owning company) | `200` (`JobDetailDto`, `APPROVED -> PENDING`) | `400`, `401`, `403`, `404`, `409 CONFLICT` (`PENDING`/`CLOSED`) |
| `GET /api/v1/companies/me/jobs` | `HR` (registered before `/companies/{id}`) | `200` (`PageResponse<CompanyJobItemDto>`) | `400 VALIDATION_ERROR`, `401`, `403`, `404` |
| `GET /api/v1/jobs/{jobId}` | `AUTHENTICATED_ANY` (all statuses for owning HR; active `APPROVED` for others) | `200` (`JobDetailDto`) | `401`, `403`, `404 NOT_FOUND` |
| `POST /api/v1/jobs/{jobId}/submit` | `HR` (owning company) | `200` (`JobDetailDto`, `DRAFT`/`REJECTED -> PENDING`) | `400` (missing required skill / past deadline), `401`, `403`, `404`, `409` |
| `POST /api/v1/jobs/{jobId}/close` | `HR` (owning company) | `200` (`JobDetailDto`, `-> CLOSED`) | `400`, `401`, `403`, `404`, `409` (already `CLOSED`) |

---

## 3. Frontend Direction A (`42` Protected Routes, `0 B` New CSS)

- **Navigation & Routes (`PROTECTED_ROUTE_POLICIES`: `42` routes)**:
  - Registers HR `"JD"` sidebar item (`/hr/jobs`) in `roleMenuConfig.ts`, `SharedAppLayout.tsx`, and `HrHomePage.tsx`, plus routes `/hr/jobs` (`HrJobsPage`), `/hr/jobs/new` (`HrJobWizardPage`), and `/hr/jobs/:jobId/edit` (`HrJobWizardPage`) in `routePolicies.ts` and `App.tsx`.
- **Direction A Components (`frontend/src/features/company/`, `0 B` new custom CSS)**:
  - `HrJobsPage.tsx`: `.rj-cmd-header`, `.rj-docked-tabs` status tabs (`Tất cả`, `Nháp`, `Chờ duyệt`, `Đang tuyển`, `Từ chối`, `Đã đóng`, `Hết hạn`), `.rj-docked-panel`, `.rj-data-table`, `JobStatusBadge`, inline `"Gửi duyệt"` action, accessible portaled `.rj-dialog` confirmation modal for `"Đóng JD"` (zero `window.confirm`), and `"Ứng viên"` shortcut to `/hr/jobs/:jobId/applications`.
  - `HrJobWizardPage.tsx`: accessible 2-step JD wizard (Step 1: core JD info, `INTERNSHIP` batch/duration fields, `Asia/Ho_Chi_Minh` deadline, salary bounds; Step 2: 20-skill matrix picker with required toggle and native `<input type="range" min={0} max={100} />` threshold slider), supporting `"Lưu nháp"` and `"Lưu & gửi duyệt"` atomically (`PUT /jobs/{jobId}` with `skills` when editing `APPROVED` JDs).
  - Reuses 100% existing `.rj-*` / `.cp-*` classes with **`0 B` new CSS** (`components.css` untouched).

---

## 4. How to Run (Docker + Local) & Sample Data (Zero Secrets)

Start the full 5-service Docker Compose stack cleanly using `.env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Standalone local workflow (after starting `docker compose up -d postgres mailpit` and `mock` on port `9000`):

```powershell
cd backend; .\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
cd frontend; npm run dev
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for `DEV_SEED_PASSWORD` (never write plaintext passwords or secrets in docs):

- `hr2@rikkeijobs.test` (`company_id = 2`, `FPT Software`): owns seeded JDs `id = 2` (`APPROVED`), `8` (`APPROVED`), and `12` (`EXPIRED`), enriched by `V74`; receives `404 NOT_FOUND` when accessing Company `1` JDs (`1`, `11`, `13`, `14`).
- `hr1@rikkeijobs.test` (`company_id = 1`, `must_change_password = TRUE` until first password change): receives `403 MUST_CHANGE_PASSWORD` until password change; temporary Company `1` HR accounts can be provisioned by `staff1@rikkeijobs.test` via Mailpit for interactive Company `1` testing.
