# DN-03 (T0232EA) — HR Job Summary & Public Candidate Sourcing

> **Vietnamese version**: [`README.vi.md`](./README.vi.md) · **Architecture Decisions**: [`DECISIONS.md`](./DECISIONS.md)

**DN-03 (`T0232EA`)** enables HR teams to inspect per-JD pipeline application breakdowns on **"JD của tôi"**, search `ACTIVE` + `HS-05` `PUBLIC` candidates ranked by the `DN-06` `70/30` match score (with zero `email`/`phone` PII exposure), manage per-JD shortlists, and invite candidates (with async Mailpit email + `/candidate/invitations` apply/decline workflow backed by real `HS-04 CvPort`).

---

## 1. Architecture & Deliverables

### 1.1 Database (`Flyway V79`)

- `backend/src/main/resources/db/migration/V79__shortlists_and_job_invitations.sql`:
  - `shortlists (id, job_id, user_id, note, created_by, created_at)` with `uq_shortlists_job_user` and `idx_shortlists_job_created`.
  - `job_invitations (id, job_id, user_id, message, status, created_by, created_at, updated_at)` with `uq_job_invitations_job_user`, `chk_job_invitations_status IN ('SENT', 'APPLIED', 'DECLINED')`, `chk_job_invitations_message_not_blank`, and indexes `idx_job_invitations_user_created` / `idx_job_invitations_job_status`.
  - Scalar module references only (Rule 14). Migration totals after `V79`: **`33` production** and **`59` dev**.

### 1.2 Backend Controllers, Integration & Security

1. **HR Sourcing (`HrJobSourcingController`, `ROLE_HR`, owning-company `404` anti-IDOR)**:
   - `GET /api/v1/companies/me/jobs/summary`: returns HR's company JDs with `statusCounts` (`submitted`, `screening`, `interview`, `offer`, `hired`, `rejected`), `totalApplications`, and `shortlistCount` via batched `O(1)` queries (preserving `/api/v1/companies/me/jobs`).
   - `GET /api/v1/jobs/{id}/candidates?minScore=&skillIds=&page=&size=`: returns `ACTIVE` + `HS-05` two-key `PUBLIC` (`publicProfile && visibility == PUBLIC`) candidates sorted deterministically by `score DESC, userId ASC`, omitting `email` and `phone` PII completely.
   - `GET /api/v1/jobs/{id}/shortlist`, `POST /api/v1/jobs/{id}/shortlist/{userId}` (`201` create / `200` note update), `DELETE /api/v1/jobs/{id}/shortlist/{userId}` (`204`).
   - `POST /api/v1/jobs/{id}/invite/{userId}`: requires `APPROVED && deadline > now && !companyLocked`, rejects duplicate `(job_id, user_id)` with `409 DUPLICATE_JOB_INVITATION`, omits candidate email/phone in HTTP response, and dispatches async HTML + text email via `JobInvitationNotificationListener` (`AFTER_COMMIT` -> Mailpit).
2. **Candidate Invitations (`CandidateInvitationController`, `ROLE_CANDIDATE`) & Option A `CvPort`**:
   - `GET /api/v1/me/invitations`: returns candidate invitations with `jobEligibleToApply`.
   - `POST /api/v1/me/invitations/{id}/decline`: `PESSIMISTIC_WRITE` ownership guard (`404` anti-IDOR), enforces `SENT -> DECLINED` (`409` if already `APPLIED` or `DECLINED`).
   - `ApplicationPersistenceTxService`: transitions `SENT -> APPLIED` atomically on `POST /api/v1/jobs/{id}/apply` while preserving `DECLINED` history.
   - `RecruitmentCvPortConfig.hs04CvPort` + `CandidatePublicService.getOwnedCvSnapshot`: real `HS-04` CV PDF snapshot adapter (`404` on foreign/missing CV; no `@Primary` so `@Primary` test doubles remain intact).
3. **OpenAPI**: **`137` paths / `157` operations** on `/api/api-docs`; **`4/4`** on `/api/api-docs/public-jobs`.

### 1.3 Frontend UI (`Direction A`, `0 B` new CSS)

- **API Isolation**: all `DN-03` endpoints reside in `frontend/src/features/recruitment/api/jobCandidatesApi.ts`; `recruitmentApi.ts:593-633` aligns `fetchCandidateCvs` to `GET /api/v1/cvs`.
- **HR `"JD của tôi"` (`/hr/jobs`, `HrJobsPage.tsx`)**: displays per-status applicant count badges (`Mới nộp`, `Sàng lọc`, `Phỏng vấn`, `Offer`, `Trúng tuyển`, `Từ chối`), shortlist count, and `"Tìm ứng viên"` action link (`/hr/jobs/:jobId/candidates`), with fixed `App.tsx` prefix preloader matching.
- **HR `"Tìm ứng viên"` (`/hr/jobs/:jobId/candidates`, `HrJobCandidateSearchPage.tsx`)**: two tabs (`"Ứng viên phù hợp"` and `"Danh sách quan tâm"`), `minScore` & multi-skill catalogue filters, candidate match cards (name, cohort, `DN-06` `%` match, met/missing badges, zero PII), `"Quan tâm"` toggle, and accessible `.rj-dialog` `"Mời ứng tuyển"` modal.
- **Candidate `"Lời mời ứng tuyển"` (`/candidate/invitations`, `CandidateInvitationsPage.tsx`)**: added to candidate sidebar (`ROLE_MENU_CONFIG`), renders invitation details + status badges (`SENT` / `APPLIED` / `DECLINED`), opens `<ApplyDialog />` when `jobEligibleToApply === true` (disables cleanly with inline hint otherwise), and supports `.rj-dialog` decline confirmation.
- **CSS Budget**: **`0 B` net new CSS** (`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9` <= `31,744 B`).

---

## 2. How to Run & Sample Dev Accounts

```powershell
# Full stack
docker compose --env-file .env.example up -d --build --wait

# Backend targeted DN-03 tests
mvn -f backend/pom.xml test -Dtest=HrSourcingServiceImplTest,CandidateInvitationServiceImplTest,HrJobSourcingControllerIntegrationTest

# Frontend tests & build
npm --prefix frontend test -- --run
npm --prefix frontend run build
```

- **Sample Accounts**: See [Default Sample Accounts (`dev` profile)](../../README.md#-default-sample-accounts-dev-profile) (no plaintext passwords are stored in documentation):
  - `hr2@rikkeijobs.test` (Company 2, owns `V12 Job #2` `APPROVED` & `Job #8` `APPROVED`) -> recommended HR walkthrough account for `/hr/jobs` and `/hr/jobs/2/candidates` (leaving `hr1@rikkeijobs.test` untouched with `must_change_password = TRUE`).
  - `candidate2@rikkeijobs.test` (`userId = 2`, `HS-05` `PUBLIC`, `classCode = KS25-CNTT2`, owns `cvId = 3` in `V52`) -> appears in `/jobs/2/candidates`, receives Mailpit invitation at `http://127.0.0.1:8025`, and sees `/candidate/invitations`.
  - `candidate1@rikkeijobs.test` (`PRIVATE`) and `candidate3@rikkeijobs.test` (`REJECTED`) -> verified **excluded** from `/jobs/{id}/candidates` and `/shortlist`.

---

## 3. Verification Status

See [`VERIFICATION.md`](./VERIFICATION.md) for **ALL GATES VERIFIED PASS** (`.\check.ps1` `26/26`, `./check.sh` `26/26`, Maven `2,050/2,050`, SpotBugs `0/0`, Real LSP `70/70 0/0`, Vitest `97/97` x3 `1,103/1,103` `0 act()`, CSS `31,692 B` Node / `31,557 B` GNU, Contrast `149/149`, Fresh Docker E2E `50/50` suites, Gate 2 `0` defects, and Host `/browser` Batch 1 & Batch 2 **PASS 100%**).
