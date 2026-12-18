# UT-03 (`T02372F`) — Candidate Contact Protection & Access Audit Logs

> **Bilingual Guide (English & Vietnamese)** · **Architecture Decisions**: [`DECISIONS.md`](./DECISIONS.md) · **Verification**: [`VERIFICATION.md`](./VERIFICATION.md)

---

## Part 1: English

### 1.1 Overview & Deliverables

**UT-03 (`T02372F`)** protects candidate `email` and `phone` PII across HR sourcing endpoints until either **(a)** the candidate has applied to a JD belonging to that enterprise (`via = 'APPLICATION'`, including `WITHDRAWN`) or **(b)** a `STAFF` reviewer approves an HR contact unlock request (`via = 'APPROVED_REQUEST'`), recording every contact reveal in `contact_access_logs` for both `STAFF` oversight and candidate self-transparency.

### 1.2 Database (`Flyway V82` & `V83`)

- **`backend/src/main/resources/db/migration/V82__contact_requests_and_access_logs.sql`** (`35` prod migrations total):
  - `contact_requests (id, company_id, user_id, job_id, requested_by, reason, status, reject_reason, reviewed_by, reviewed_at, version, created_at, updated_at)`:
    - Constraints: `chk_contact_requests_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'))`, `chk_contact_requests_reason_not_blank`, `chk_contact_requests_reject_reason`, and partial unique index `idx_contact_requests_active_unique ON (company_id, user_id) WHERE status IN ('PENDING', 'APPROVED')`.
  - `contact_access_logs (id, company_id, hr_id, user_id, via, created_at)`:
    - Constraint: `chk_contact_access_logs_via CHECK (via IN ('APPLICATION', 'APPROVED_REQUEST'))` and audit indexes on `(user_id, created_at DESC, id DESC)`, `(company_id, created_at DESC, id DESC)`, and `(company_id, user_id, created_at DESC)`.
  - Zero cross-module FKs (scalar `BIGINT` IDs per Rule 14).
- **`backend/src/main/resources/db/migration-dev/V83__dev_ut03_contact_seed.sql`** (`63` dev migrations total):
  - Seeds `contact_requests id = 1` (`company_id = 1`, `user_id = 2` for `candidate2` `PUBLIC`, `job_id = 1`, `requested_by = 4` for `hr1`, `status = 'PENDING'`) and `contact_access_logs id = 1` (`company_id = 1`, `hr_id = 4`, `user_id = 1` for `candidate1` applied `job 1`, `via = 'APPLICATION'`) with `setval(...)`, leaving `hr1` `must_change_password = TRUE` untouched.

### 1.3 Backend APIs, Security & Concurrency (`ContactAccessService`)

- **Shared Check**: `ContactAccessService#canSeeContact(Long companyId, Long userId)`, `resolveContactAccessVia`, and batch `getCandidateContactStatuses` (`O(1)` SQL enriching `DN-03`'s `SourcedCandidateDto` and `ShortlistCandidateDto`).
- **`CandidateContactController` (`/api/v1`)**:
  - `GET /api/v1/candidates?q=&page=1&size=20` (`ROLE_HR`): searches `ACTIVE` + `HS-05` `PUBLIC` candidates (`email = null`, `phone = null`, control chars in `q` rejected `400 VALIDATION_ERROR`).
  - `GET /api/v1/candidates/{userId}` (`ROLE_HR`): returns candidate summary (`email = null`, `phone = null`, `canSeeContact`, `accessVia`, `latestContactRequest`), `404` if non-candidate/locked/private.
  - `POST /api/v1/candidates/{userId}/contact-requests` (`ROLE_HR`): validates `jobId` owned by HR's company (`404` anti-IDOR), `!companyLocked` (`409`), target candidate `ACTIVE` + `HS-05` `PUBLIC` (`404` if `PRIVATE`/`REJECTED`/`LOCKED`), `@NoControlCharacters` on `reason`, and rejects duplicate active `PENDING`/`APPROVED` or existing `APPLICATION` access (`409 CONFLICT`).
  - `GET /api/v1/candidates/{userId}/contact` (`ROLE_HR`): requires `ACTIVE` candidate (`404` if locked/missing); checks `canSeeContact` -> if `false`, returns **`403 CONTACT_LOCKED`** without logging; if `true`, inserts 1 row into `contact_access_logs` (`APPLICATION` or `APPROVED_REQUEST`) and returns `{ userId, fullName, email, phone, via, accessedAt }`.
  - `GET /api/v1/me/contact-access-logs?page=1&size=20` (`ROLE_CANDIDATE`): returns companies that viewed the authenticated candidate's contact info.
- **`StaffContactController` (`/api/v1/staff`)** (`ROLE_STAFF`):
  - `GET /api/v1/staff/contact-requests?status=&page=1&size=20`: filterable unlock queue.
  - `POST /api/v1/staff/contact-requests/{id}/approve` & `POST /api/v1/staff/contact-requests/{id}/reject`: acquires `PESSIMISTIC_WRITE` (`ContactRequestRepository#findByIdForUpdate`), validates non-blank `@NoControlCharacters` `rejectReason` (`400`), rejects already-processed requests (`409 CONFLICT`).
  - `GET /api/v1/staff/contact-access-logs?companyId=&userId=&from=&to=&page=1&size=20`: audit log query (`companyId <= 0` or `userId <= 0` -> `400 VALIDATION_ERROR`).
- **OpenAPI**: **`150` paths / `171` operations** on `/api/api-docs` (`4/4` on `public-jobs`).

### 1.4 Frontend UI (`Direction A`, `+0 B` CSS, `52` Protected Routes)

- **Shared Panel (`CandidateContactPanel.tsx` + `RequestContactModal.tsx`)**: embedded in both **`HrCandidatesPage.tsx`** (`/hr/candidates`, HR nav `'Ứng viên'`) and `DN-03` **`HrJobCandidateSearchPage.tsx`** (`/hr/jobs/:jobId/candidates`, prefilling `defaultJobId`).
- **Dedicated Screens** (all rewritten cleanly onto Direction A `.rj-*` classes, `<PageHeader>`, `<SectionTitle>`, `.rj-data-table`, `.rj-dialog` without `RoleHomeLayout` or undefined CSS classes, `+0 B` new CSS):
  - **`/hr/candidates`** (`HrCandidatesPage.tsx`, HR nav `'Ứng viên'`): search public candidates, open detail drawer, request unlock, or reveal contact.
  - **`/staff/contact-requests`** (`StaffContactRequestsPage.tsx`, STAFF nav `'Mở liên hệ'`): filter `Chờ duyệt` / `Đã duyệt` / `Đã từ chối`, approve or reject with required reason modal.
  - **`/staff/contact-logs`** (`StaffContactLogsPage.tsx`, STAFF nav `'Nhật ký liên hệ'`): audit table filtered by company, candidate, and date range.
  - **`/candidate/contact-logs`** (`CandidateContactLogsPage.tsx`, CANDIDATE nav `'Ai đã xem liên hệ'`): transparency log showing enterprise name (`companyName`), enterprise city (`companyCity`), access method (`via`: `Ứng tuyển JD` / `Cán bộ duyệt mở liên hệ`), and timestamp (`createdAt`).

### 1.5 How to Run & Sample Dev Accounts

```powershell
# Full stack
docker compose --env-file .env.example up -d --build --wait

# Backend UT-03 tests
mvn -f backend/pom.xml test -Dtest=ContactProtectionIntegrationTest,HrJobSourcingControllerIntegrationTest

# Frontend tests & build
npm --prefix frontend test -- --run
npm --prefix frontend run build
```

- **Sample Accounts**: See [Default Sample Accounts (`dev` profile)](../../README.md#-default-sample-accounts-dev-profile) (no plaintext passwords are stored in documentation):
  - `hr2@rikkeijobs.test` (Company 2): can reveal `candidate1` (`APPLICATION` on `Job #2`/`#8`), receives `403 CONTACT_LOCKED` on `candidate2` until requesting unlock on `Job #2` and having `staff1` approve it. Keep `hr1@rikkeijobs.test` (`must_change_password = TRUE`) untouched.
  - `staff1@rikkeijobs.test` (`STAFF`): reviews `V83` `contact_requests id = 1` (`PENDING`) and `/staff/contact-logs`.
  - `candidate2@rikkeijobs.test` (`PUBLIC`, 0 applications) & `candidate1@rikkeijobs.test` (`PRIVATE`): view `/candidate/contact-logs`.

---

## Phần 2: Tiếng Việt

### 2.1 Tổng quan & Bảng dữ liệu (`Flyway V82` & `V83`)

**UT-03 (`T02372F`)** bảo vệ `email` và `phone` của ứng viên trên các màn hình HR cho đến khi **(a)** ứng viên đã ứng tuyển JD thuộc doanh nghiệp (`via = 'APPLICATION'`, gồm cả `WITHDRAWN`) hoặc **(b)** cán bộ `STAFF` duyệt yêu cầu mở liên hệ (`via = 'APPROVED_REQUEST'`), đồng thời ghi nhật ký mỗi lần xem vào `contact_access_logs`.

- **`V82__contact_requests_and_access_logs.sql`** (`35` migration prod): tạo `contact_requests` (kèm ràng buộc `CHECK` và chỉ mục duy nhất bán phần `idx_contact_requests_active_unique` trên `(company_id, user_id)` khi `PENDING`/`APPROVED`) và `contact_access_logs` (`APPLICATION | APPROVED_REQUEST`), không có FK chéo module (Rule 14).
- **`V83__dev_ut03_contact_seed.sql`** (`63` migration dev): nạp sẵn `contact_requests id = 1` (`PENDING`, `hr1` xin mở liên hệ `candidate2` cho `Job #1`) và `contact_access_logs id = 1` (`APPLICATION`, `hr1` đã xem `candidate1`), bảo toàn `hr1` `must_change_password = TRUE`.

### 2.2 API, Bảo mật & Giao diện (`Direction A`, `+0 B` CSS)

- **9 Endpoint (`150` paths / `171` operations OpenAPI + `4/4` `public-jobs`)**:
  - HR (`/api/v1`): `GET /candidates`, `GET /candidates/{userId}`, `POST /candidates/{userId}/contact-requests`, `GET /candidates/{userId}/contact` (`403 CONTACT_LOCKED` nếu chưa đủ điều kiện, không ghi log), `GET /me/contact-access-logs` (`CANDIDATE`).
  - STAFF (`/api/v1/staff`): `GET /contact-requests`, `POST /contact-requests/{id}/approve`, `POST /contact-requests/{id}/reject` (dùng `PESSIMISTIC_WRITE` + `@NoControlCharacters`), `GET /contact-access-logs`.
- **Bảo vệ & Tích hợp**: Kiểm tra `HS-05` `isProfilePublic` + `ACTIVE` (`404` nếu `PRIVATE`/`REJECTED`/`LOCKED`), chặn công ty `LOCKED` (`409`), nạp lô `canSeeContact`/`accessVia`/`latestContactRequest` vào `DN-03` mà không lộ PII.
- **Giao diện (`52` protected routes, `+0 B` CSS mới)**:
  - Trích xuất **`CandidateContactPanel.tsx`** dùng chung trên **`/hr/candidates`** (`HrCandidatesPage.tsx`, menu `'Ứng viên'`) và **`/hr/jobs/:jobId/candidates`** (`HrJobCandidateSearchPage.tsx`).
  - **`/staff/contact-requests`** (`'Mở liên hệ'`), **`/staff/contact-logs`** (`'Nhật ký liên hệ'`), **`/candidate/contact-logs`** (`'Ai đã xem liên hệ'`) nâng cấp chuẩn Direction A (bỏ `RoleHomeLayout` và 5 lớp CSS không tồn tại).
- **Trạng thái kiểm chứng**: **ALL GATES VERIFIED PASS** — xem [`VERIFICATION.md`](./VERIFICATION.md) để tra cứu toàn bộ bằng chứng Final Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`, Maven `2,076/2,076`, Real LSP `229/229`, Vitest `101/101` x3 `1,122/1,122`, CSS `31,692 B` Node / `31,557 B` GNU `+0 B`, Fresh Docker E2E `52/52`), Final Gate 2 (`0 defects`), và Host `/browser` Batch 1 & Batch 2 (**PASS 100%**).
