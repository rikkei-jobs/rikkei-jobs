# PR Description — `[UT-03]` T02372F: Mở liên hệ ứng viên khi cán bộ duyệt, nhật ký thao tác

**Proposed PR Title (copy verbatim)**:

```text
[UT-03] T02372F: Mở liên hệ ứng viên khi cán bộ duyệt, nhật ký thao tác
```

- **Task Code**: `T02372F` (`UT-03` — Mở liên hệ ứng viên khi cán bộ duyệt, nhật ký thao tác)
- **Branch**: `feature/UT-03-contact-protection` -> `develop`
- **Migrations**: `V82__contact_requests_and_access_logs.sql` (prod), `V83__dev_ut03_contact_seed.sql` (dev)
- **Docs**: [`docs/ut03/README.md`](./README.md) · [`docs/ut03/DECISIONS.md`](./DECISIONS.md) · [`docs/ut03/VERIFICATION.md`](./VERIFICATION.md)

---

## Part 1: English

### 1.1 Summary

Implements **UT-03 (`T02372F`)** end-to-end across DB, Backend, Frontend (Direction A + Option A unification), OpenAPI, tests, and documentation on top of `origin/develop`:

- **Database (`V82` / `V83`, `35` prod / `63` dev)**:
  - Renumbered from `V71`/`V72` to `V82__contact_requests_and_access_logs.sql` (adding PostgreSQL `CHECK` constraints + partial unique index `idx_contact_requests_active_unique` on `(company_id, user_id) WHERE status IN ('PENDING', 'APPROVED')`) and `V83__dev_ut03_contact_seed.sql` (scalar IDs per Rule 14).
- **Backend (`ContactAccessService` + `9` endpoints, `150` OpenAPI paths / `171` operations + `4/4` `public-jobs`)**:
  - Shared `canSeeContact(companyId, userId)` & `getCandidateContactStatuses(companyId, userIds)` (`O(1)` batch enrichment into `DN-03`'s `SourcedCandidateDto` and `ShortlistCandidateDto` with zero PII). `ApplicationStatus.WITHDRAWN` satisfies rule `(a) APPLICATION` (see [`DECISIONS.md`](./DECISIONS.md)).
  - `CandidateContactController`: `GET /api/v1/candidates`, `GET /api/v1/candidates/{userId}` (`email=null`, `phone=null`), `POST /api/v1/candidates/{userId}/contact-requests` (`404` on `PRIVATE`/`REJECTED`/`LOCKED` via `HS-05` `isProfilePublic` + `ACTIVE`, `409` on duplicate/locked company), `GET /api/v1/candidates/{userId}/contact` (`403 CONTACT_LOCKED` without logging when ineligible; logs 1 `contact_access_logs` row on reveal), `GET /api/v1/me/contact-access-logs`.
  - `StaffContactController`: `GET /api/v1/staff/contact-requests`, `POST /api/v1/staff/contact-requests/{id}/approve|reject` (`PESSIMISTIC_WRITE` + `@NoControlCharacters` reason validation), `GET /api/v1/staff/contact-access-logs`.
- **Frontend (`Direction A`, `+0 B` CSS, `52` protected routes)**:
  - **Option A Unification**: Shared `CandidateContactPanel.tsx` embedded into both `HrCandidatesPage.tsx` (`/hr/candidates`, HR nav `'Ứng viên'`) and `DN-03` `HrJobCandidateSearchPage.tsx` (`/hr/jobs/:jobId/candidates`, prefilling `defaultJobId`).
  - Replaced `RoleHomeLayout` and 5 non-existent CSS classes across all 5 `UT-03` pages/modals (`HrCandidatesPage`, `StaffContactRequestsPage`, `StaffContactLogsPage`, `CandidateContactLogsPage`, `RequestContactModal`), added nav items `'Ứng viên'`, `'Mở liên hệ'`, `'Nhật ký liên hệ'`, and `'Ai đã xem liên hệ'`, keeping CSS at **`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9`** (`+0 B`).

### 1.2 How to Run & Sample Data (`V83`)

```powershell
docker compose --env-file .env.example up -d --build --wait
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (no plaintext passwords here). Use `hr2@rikkeijobs.test` (Company 2), `staff1@rikkeijobs.test`, and `candidate2@rikkeijobs.test` / `candidate1@rikkeijobs.test` (preserving `hr1@rikkeijobs.test` with `must_change_password = TRUE`). `V83` seeds `contact_requests id = 1` (`PENDING`) and `contact_access_logs id = 1` (`APPLICATION`).

---

## Part 2: Tiếng Việt

### 2.1 Tóm tắt thay đổi

Hoàn thiện phân hệ **UT-03 (`T02372F`)** đồng bộ trên `origin/develop`:

- **Database (`V82` / `V83`, `35` prod / `63` dev)**: Đánh số lại từ `V71`/`V72` sang `V82__contact_requests_and_access_logs.sql` (bổ sung `CHECK` constraint + unique index bán phần) và `V83__dev_ut03_contact_seed.sql` (không FK chéo module theo Rule 14).
- **Backend (`9` endpoints, `150` paths / `171` ops OpenAPI + `4/4` `public-jobs`)**:
  - `canSeeContact(companyId, userId)` & `getCandidateContactStatuses` nạp lô `O(1)` sang `DN-03` (`SourcedCandidateDto`, `ShortlistCandidateDto`) mà không lộ `email`/`phone`; `WITHDRAWN` vẫn tính thuộc điều kiện `(a) APPLICATION`.
  - Gia cố bảo mật & đồng thời: `HS-05` `isProfilePublic` + `ACTIVE` (`404` với `PRIVATE`/`REJECTED`/`LOCKED`), chặn công ty `LOCKED` (`409`), `PESSIMISTIC_WRITE` khi `approve`/`reject`, `@NoControlCharacters` trên payload/search, mã lỗi `403 CONTACT_LOCKED`.
- **Frontend (`Direction A`, `+0 B` CSS, `52` protected routes)**:
  - **Option A**: Tách `CandidateContactPanel.tsx` dùng chung cho `/hr/candidates` (menu `'Ứng viên'`) và `/hr/jobs/:jobId/candidates` (`DN-03`), cùng các màn `/staff/contact-requests` (`'Mở liên hệ'`), `/staff/contact-logs` (`'Nhật ký liên hệ'`), `/candidate/contact-logs` (`'Ai đã xem liên hệ'`).
  - Nâng cấp 5 file FE bỏ `RoleHomeLayout` và 5 class CSS không tồn tại, dùng tiếng Việt có dấu thống nhất (`31,692 B` Node / `31,557 B` GNU `+0 B`).

### 2.2 Thay đổi test hiện có

1. **`19` file test Flyway migration & governance/OpenAPI (`AiCvDraftMigration`, `AiGovernance`, `CompanyMigration`, `CompositeCompetencyMigration`, `CvMigration`, `DefaultProfile`, `InternshipMigration`, `InternshipPlacementMigration`, `InterviewPracticeMigration`, `InterviewScheduleMigration`, `LearningMigration`, `LearningPathMigration`, `OfferMigration`, `ProfileSeparation`, `RecruitmentMigration`, `SecurityHardening`, `SelfAssessmentMigration`, `StaffProfileReview`, `OpenApiCoverageIntegrationTest`)**:
   - Lý do: Hợp nhất `origin/develop` (`V79`, `V80`/`V81`) và `UT-03` (`V82`/`V83`), tổng **`35` prod / `63` dev** migration và **`150` paths / `171` operations** OpenAPI (`public-jobs` `4/4`).
2. **`RoutePolicyRegistryTest.java`**: Bổ sung kiểm tra `9` chính sách phân quyền `UT-03` (bao gồm thứ tự literal `/api/v1/candidates` trước `/api/v1/candidates/{userId}`).
3. **`HrJobSourcingControllerIntegrationTest` & `HrSourcingServiceImplTest`**: Xác minh nạp lô `canSeeContact` / `accessVia` / `latestContactRequest` giữ nguyên constructor cũ của `HrSourcingServiceImpl` và `RecruitmentProcessServiceImpl`.
4. **`SharedAppLayout.test.tsx`, `CandidateShellNav.test.tsx`, `roleUtils.test.ts`, `HrJobCandidateSearchPage.test.tsx`**: Cập nhật menu mới (`'Ai đã xem liên hệ'`, `'Ứng viên'`, `'Mở liên hệ'`, `'Nhật ký liên hệ'`), tổng **`52` protected routes**, và test tích hợp `CandidateContactPanel` trên `HrJobCandidateSearchPage`.

### 2.3 Checklist & Kết quả kiểm chứng (**ALL GATES VERIFIED PASS**)

- [x] **Final Gate 1 (`.\check.ps1` `26/26 PASS` `17m44s`, `./check.sh` `26/26 PASS` `17m45s`)**: Maven **`2,076/2,076` PASS** (`SpotBugs 0/0`, Spotless `891` clean), **`229/229`** Real LSP Java files (`0/0`, `0` rác Eclipse), **`0`** SQLFluff (`V82`/`V83`, `35` prod / `63` dev), OpenAPI **`150` paths / `171` operations** + **`4/4`** `public-jobs`.
- [x] **Frontend**: **`101/101`** Vitest files / **`1,122/1,122`** tests x3 (`0 act()`), CSS **`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9`** (`<= 31,744 B`, `+0 B` CSS mới), Entry JS **`92,519 B` Node / `92,304 B` GNU** (`<= 105,000 B`), Contrast **`149/149`**.
- [x] **Fresh Docker Compose E2E (`52` suites + Run 2 lặp lại)**: Run 1 **`52/52` PASS** (`490` cases, `4,805` asserts, `94.23s`); Run 2 không reset DB (`48/52` PASS: `test_ut03_contact_protection` `4/80`, `DN-03` `6/93`, `AI-03` `6/78`, `OpenAPI` `6/245`, `Internship Placements` `7/108` **PASS x2**; `LEAKED_UT03=0`, `CONTACT_REQUESTS=1:PENDING`, `CONTACT_LOGS=1`, `PRACTICES=1:DONE`, `APPS=1..9`, `HR1_MCP=true`); `mock/data.json` `0` diff; `docker compose down -v` sạch `0/0/0`.
- [x] **Final Gate 2 (`Reviewer` `26cfb798` & `Challenger` `57adb4c3`)**: **PASS — `0 defects`** (sau khi sửa cleanup `userId` trong `test_ut03_contact_protection.test.mjs`, guard nested `[role="dialog"]` `HrCandidatesPage`/`RequestContactModal`, dọn `.rj-stack-0`, và sửa `docs/ut03/README.md:31,46`).
- [x] **Host `/browser` Batch 1 (`74f1a889`) — PASS 100%**: Redirect `/login`; `hr2` `/hr/candidates` (`107` `.rj-*`, `0` emoji, `0` raw enum, `0` PII); nested dialog (`Chi tiết ứng viên` -> `RequestContactModal`, `Tab` giữ focus trong modal, `Escape` chỉ đóng modal con); `hr2` `/hr/jobs/2/candidates` gửi `RequestContactModal` mặc định Job `#2` (`201`, `id=2`, `"Chờ duyệt"`); `staff1` `/staff/contact-requests` (chặn lý do rỗng, từ chối `id=1`, duyệt `id=2`); `hr2` bấm `"Xem liên hệ"` x2 lộ `candidate2@rikkeijobs.test` + `0912345678` & ghi 2 dòng log; `staff1` `/staff/contact-logs` (`3` dòng + lọc); `candidate2` & `candidate1` `/candidate/contact-logs` (`15` mục nav, chỉ thấy công ty tương ứng, `0` PII HR); `0` `console.error`/`pageerror`/`429`/`>=500`.
- [x] **Host `/browser` Batch 2 (`6d04296e`) — PASS 100%**: Ma trận `16/16` (`320..1920` + `640x450`, Light & Dark) trên cả 5 trang (`80/80` tổ hợp) + ngăn kéo mobile (`4/4`) đạt **`0` tràn ngang, `0` chồng lấn**; hồi quy `DN-05`, `AI-03`, `DN-03`, `DN-06` `<MatchScoreCard>` PASS; Swagger UI `/api/docs` (`9/9` `UT-03` & `4/4` `public-jobs`); `0` `console.error`/`pageerror`/`429`/`>=500`.
- [x] **M3-Docs**: `docs/ut03/*`, `docs/01-architecture-overview.md`, `docs/nt02/permission-matrix.md`, `docs/conventions.md`, `README.md` sạch `markdownlint-cli2` + `cspell` (`0` lỗi).
