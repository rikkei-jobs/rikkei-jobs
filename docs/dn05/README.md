# DN-05 (T02315B) — Company Profile & STAFF HR Account Management

> **Vietnamese version**: [`README.vi.md`](./README.vi.md)

**DN-05 (`T02315B`)** completes the Direction A company profile editing experience for `HR` users and introduces `STAFF` (`ADMIN`) company directory, company detail, HR account provisioning, and lock/unlock lifecycle management with immediate JWT revocation.

---

## 1. Architecture & Scope Summary

### 1.1 Database (`Flyway V75`)

- `backend/src/main/resources/db/migration/V75__user_lock_audit_columns.sql`:
  - Adds `locked_reason VARCHAR(500)` and `locked_at TIMESTAMPTZ` to `users`.
  - Adds `chk_users_locked_reason_not_blank` (`locked_reason IS NULL OR btrim(locked_reason) <> ''`) to reject blank lock reasons at the database level.
  - Adds composite index `idx_users_company_role_id (company_id, role, id)` to speed up `STAFF` company HR account listings and aggregate `hrCount` queries.
- Migration inventory after `V75`: **`31` production migrations** (`V1`..`V75`) and **`57` total dev migrations**.

### 1.2 Backend APIs & Security (`Spring Boot 3.5.x`)

1. **`GET /api/v1/staff/companies`** (`STAFF` / `ADMIN`):
   - Backward-compatible query params (`q`, `status`, `page`, `size`) preserving legacy `UT-04` and `DN-01` callers while adding search by company name or tax code (`ESCAPE '\'`), optional `status` filter (`PENDING`, `APPROVED`, `REJECTED`), and aggregate `hrCount` + `jobCount` (`O(1)` batched queries, zero N+1).
2. **`GET /api/v1/staff/companies/{id}`** (`STAFF` / `ADMIN`):
   - Returns company profile detail, ordered list of company HR accounts (`id`, `fullName`, `email`, `status`, `lockedReason`, `lockedAt`, `createdAt`), and summary counts (`hrCount`, `jobCount`).
3. **`POST /api/v1/staff/hr-accounts/{id}/lock`** (`STAFF` / `ADMIN`):
   - Validates `reason` (trimmed, required, max `500` chars -> `400` if blank/oversized), enforces `user.role == HR` (`400` for non-HR targets), sets `status = LOCKED`, `lockedReason`, `lockedAt = Instant.now()`, and rejects re-locking an already-locked account (`409 Conflict`).
4. **`POST /api/v1/staff/hr-accounts/{id}/unlock`** (`STAFF` / `ADMIN`):
   - Restores `status = ACTIVE` and clears `lockedReason = null` and `lockedAt = null`; rejects unlocking a non-locked account (`409 Conflict`) or non-HR account (`400 Bad Request`).
5. **Immediate JWT Revocation & Auth Lock Preservation**:
   - `JwtAuthFilter` re-checks the user's database status and returns `401 Unauthorized` with error code `ACCOUNT_LOCKED` and message `"Tài khoản đã bị khóa bởi quản trị viên."` on any in-flight token held by a locked user.
   - `AuthService.login()`, `AuthService.ssoLogin()`, and `AuthService.resetPassword()` preserve the `LOCKED` state and reject locked accounts consistently (`401 ACCOUNT_LOCKED`), preventing an administrator-locked account from regaining access via SSO or password reset.
6. **OpenAPI Coverage**:
   - Public spec `/api/api-docs`: **`128` paths / `147` operations** (up from `125` / `144`).
   - Group `/api/api-docs/public-jobs`: **`4` paths / `4` operations** (unchanged).

### 1.3 Frontend UI (`Direction A`, `0 B` new CSS)

- **HR `/hr/company`** (`HrCompanyPage.tsx`, `CompanyCandidatePreview.tsx`, `useCompanyLogo.ts`):
  - Instant client-side object-URL logo preview on file selection (with proper `URL.revokeObjectURL` cleanup on change/unmount).
  - Multi-line company description textarea preserving line breaks on save and display.
  - Candidate-facing preview panel (`CompanyCandidatePreview.tsx`) reflecting **saved server data only** (not unsaved form drafts), showing company name, logo, location, industry, size, website, verification badge, and multi-line description.
- **STAFF `/staff/companies`** (`StaffCompaniesPage.tsx`):
  - Unlocked in the shared navigation bar (`{ label: 'Doanh nghiệp', path: '/staff/companies', disabled: false }`).
  - Search input (`q`) + status filter (`Tất cả`, `Chờ duyệt`, `Đã duyệt`, `Từ chối`), `hrCount` and `jobCount` columns, pagination, and direct links to `/staff/companies/:companyId`.
- **STAFF `/staff/companies/:companyId`** (`StaffCompanyDetailPage.tsx`):
  - Displays full company metadata, inline **Create HR Account** form (using `POST /api/v1/staff/companies/{id}/hr-accounts`, gracefully reloads accounts on `502` SMTP partial-delivery or `201`), and HR account list with status badges and lock reason/timestamp.
  - Lock / Unlock confirmation modal built on the accessible `.rj-dialog` primitive (focus trap, `Escape` closes and restores focus to the trigger button, required lock reason validation, optimistic/refetched update).
- **Zero CSS Budget Expansion**: All `DN-05` views reuse existing Direction A `.rj-*` primitives, keeping raw/compressed CSS unchanged (`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9` <= `31,744 B`).

---

## 2. How to Run

### 2.1 Full Docker Compose Stack

```powershell
docker compose --env-file .env.example up -d --build --wait
```

- Web UI / Gateway: `http://127.0.0.1:3000`
- Swagger UI: `http://127.0.0.1:3000/api/docs`
- Mailpit UI (DEV SMTP): `http://127.0.0.1:8025`

### 2.2 Full Local Verification Gates

```powershell
.\check.ps1
```

Or in Git Bash:

```bash
./check.sh
```

### 2.3 E2E Verification (`DN-05` + Regression Suite)

```bash
node e2e/tier1-features/test_dn05_company_hr.test.mjs
node e2e/run-all.mjs
```

---

## 3. Sample Dev Accounts & Seed Data

- See [Default Sample Accounts (`dev` profile)](../../README.md#-default-sample-accounts-dev-profile) for standard dev credentials (`DEV_SEED_PASSWORD` / local seed configuration — no plaintext secrets are stored here).
- Relevant dev personas for `DN-05`:
  - **Staff Reviewer (`STAFF`)**: `staff@rikkeijobs.test` — manages `/staff/companies` and `/staff/companies/:companyId`.
  - **Company 1 HR (`HR`, `APPROVED`)**: `hr1@rikkeijobs.test` — edits `/hr/company` (keep unlocked after manual tests).
  - **Company 2 HR (`HR`, `APPROVED`)**: `hr2@rikkeijobs.test` — second company HR account for multi-company listing/detail verification.
- In E2E (`test_dn05_company_hr.test.mjs`), dedicated newly provisioned HR accounts are created per run and locked/unlocked so seeded `hr1` / `hr2` accounts remain intact.

---

## 4. Verification Summary

See [`VERIFICATION.md`](./VERIFICATION.md) for full Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`, Maven `2,011/2,011`, Vitest `94/94` x3, Docker E2E `48/48`), Gate 2 (`0` defects), and Host `/browser` verification (`Batch 1` & `Batch 2` **PASS 100%**) evidence.
