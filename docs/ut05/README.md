# UT-05 (`T023804`) — Recruitment Effectiveness Analytics & Excel Export

> **Bilingual Guide (English & Vietnamese)** · **Architecture Decisions**: [`DECISIONS.md`](./DECISIONS.md) · **Verification**: [`VERIFICATION.md`](./VERIFICATION.md)

---

## Part 1: English

### 1.1 Overview

**UT-05 (`T023804`)** delivers a 5-stage recruitment funnel analytics console and 3-sheet `.xlsx` export for **`HR`** (strictly scoped to their own enterprise) and **`STAFF`** (global multi-enterprise oversight with company, JD, and candidate cohort `courseName` filters):

- **Funnel stages (`buildFunnel`)**:
  1. `VIEWS` — `Lượt xem JD` (`job_views.viewed_at`)
  2. `APPLIED` — `Ứng tuyển` (`applications.created_at`)
  3. `INTERVIEW` — `Phỏng vấn` (`application_status_history` transitions to `INTERVIEW`)
  4. `OFFER` — `Offer` (`application_status_history` transitions to `OFFER`)
  5. `HIRED` — `Nhận việc` (`application_status_history` transitions to `HIRED`)
- **Timezone & Window (`Asia/Ho_Chi_Minh`)**: Defaults to the last `30` days inclusive (`resolvedTo.minusDays(29)` through `resolvedTo`), capped at `366` days (`from > to` or `> 366` days returns `400 VALIDATION_ERROR`).

### 1.2 Database (`Flyway V84` & `V85`)

- **`backend/src/main/resources/db/migration/V84__job_views_and_report_indexes.sql`** (`36` prod migrations total):
  - Idempotently creates `job_views (id, job_id, viewer_user_id, viewed_at)` in `company` with `idx_job_views_job_viewed_at (job_id, viewed_at)` and `idx_job_views_viewed_at (viewed_at)`.
  - Adds report aggregation indexes on `recruitment` tables: `idx_applications_job_created_at (job_id, created_at)` and `idx_app_status_history_status_created_at (to_status, created_at)`.
  - Zero cross-module physical FKs (Rule 14).
- **`backend/src/main/resources/db/migration-dev/V85__dev_ut05_recruitment_report_seed.sql`** (`65` dev migrations total):
  - Seeds `45` `job_views` across Companies `1..5` over the past `1..21` days (`Company 1`: `14` (`job 1 = 10`, `job 6 = 4`), `Company 2`: `13` (`job 2 = 8`, `job 8 = 5`), `Company 3`: `6` (`job 3 = 6`), `Company 4`: `8` (`job 4 = 5`, `job 7 = 3`), `Company 5`: `4` (`job 5 = 4`)) and syncs `job_views_id_seq` via `setval`.

### 1.3 Backend APIs & Excel Export (`RecruitmentReportController`)

- **`GET /api/v1/reports/recruitment`** (`HR`, `STAFF` — `RoutePolicyRegistry` Section `19`, `@PreAuthorize("hasAnyRole('HR', 'STAFF')")`):
  - Query params: `from`, `to` (`YYYY-MM-DD`), optional `companyId` (`STAFF` only; ignored for `HR` who is strictly pinned to `principal.getCompanyId()`), `jobId` (`> 0`), `courseName` (`STAFF` only; rejected if `> 120` chars or containing control/format characters -> `400 VALIDATION_ERROR`; `HR` always receives `availableCourses = []`).
  - Returns `RecruitmentReportResponse`: `{ from, to, totals, funnel, byJob, byCompany, byDay, availableJobs, availableCompanies, availableCourses }`.
- **`GET /api/v1/reports/recruitment/export`** (`HR`, `STAFF`):
  - Same role scoping and validation; streams `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` with filename `bao-cao-tuyen-dung-{from}-den-{to}.xlsx`.
  - `RecruitmentReportExcelExporter` emits a pure-JDK `ZipOutputStream` 3-sheet OOXML workbook (`Tổng quan`, `Theo JD`, `Theo doanh nghiệp`) and neutralizes spreadsheet formula injection (`'` prefix when raw or trimmed text starts with `=`, `+`, `-`, `@`, `\t`, `\r`, or `\n`).
- **OpenAPI**: **`152` paths / `173` operations** on `/api/api-docs` (`+ 4/4` on `/api/api-docs/public-jobs`).

### 1.4 Frontend UI (`Direction A`, `+0 B` CSS, `54` Protected Routes)

- **Routes & Menus**:
  - `/hr/reports` (`hrReports`, role `HR`, sidebar `'Báo cáo'`) -> `RecruitmentReportPage.tsx`.
  - `/staff/reports` (`staffReports`, role `STAFF`, sidebar `'Báo cáo'`) -> `RecruitmentReportPage.tsx`.
  - Total protected routes in `routePolicies.ts`: **`54`** (`CANDIDATE: 19`, `HR: 15`, `STAFF: 12`, `MENTOR: 4`, `ADMIN: 3`, `All 5: 1`).
- **Components (`+0 B` new CSS)**:
  - `RecruitmentReportPage.tsx`: Direction A `<section className="rj-page rj-stack-lg">`, `<PageHeader headingLevel={1}>`, filter bar (date range + JD; plus enterprise & `courseName` filters for `STAFF`), `"Xuất Excel"` Blob download, `.rj-kpi-ribbon` (`5` `.rj-kpi-cell`s), `.rj-grid-8-4` (30-day SVG daily chart `8fr` + funnel bars `4fr`), and `.rj-data-table rj-data-table--compact` breakdown tables by JD and (for `STAFF`) by enterprise.
  - `RecruitmentReportCharts.tsx`: Accessible `role="progressbar"` funnel bars and multi-series SVG daily line chart using verified `--rj-*` CSS tokens (`--rj-color-status-info-text`, `--rj-color-brand-primary`, `--rj-color-status-warning-text`, `--rj-color-role-mentor-text`, `--rj-color-status-success-text`).

### 1.5 How to Run & Sample Dev Accounts

```powershell
# Full stack
docker compose --env-file .env.example up -d --build --wait

# Backend UT-05 tests
.\mvnw.cmd -f backend/pom.xml test -Dtest=RecruitmentReportServiceTest,RecruitmentReportIntegrationTest

# Frontend UT-05 unit tests & build
npm --prefix frontend test -- --run src/features/recruitment/__tests__/RecruitmentReportUT05.test.tsx
npm --prefix frontend run build
```

- **Sample Accounts**: See [Default Sample Accounts (`dev` profile)](../../README.md#-default-sample-accounts-dev-profile) (no plaintext passwords are stored in documentation):
  - `hr2@rikkeijobs.test` (Company 2): opens `/hr/reports` scoped exclusively to Company 2 (`13` seeded `job_views` across `Job #2` and `Job #8`; `companyId`/`courseName` filters hidden; passing `companyId=1` in API is ignored). Keep `hr1@rikkeijobs.test` (`must_change_password = TRUE`) untouched.
  - `staff1@rikkeijobs.test` (`STAFF`): opens `/staff/reports` across all `5` seeded enterprises (`45` `V85` `job_views`), filters by `companyId`, `jobId`, and `courseName = K25` (`9` applications from `V22` + `V70`), and exports the 3-sheet `.xlsx` report.

---

## Phần 2: Tiếng Việt

### 2.1 Tổng quan & Dữ liệu (`Flyway V84` & `V85`)

**UT-05 (`T023804`)** cung cấp báo cáo phễu chuyển đổi tuyển dụng 5 bước và tính năng xuất Excel 3 sheet cho **`HR`** (chỉ xem doanh nghiệp mình) và **`STAFF`** (giám sát toàn hệ thống kèm lọc doanh nghiệp, JD và khóa học ứng viên):

- **5 bước phễu (`buildFunnel`)**: `Lượt xem JD` (`VIEWS`) -> `Ứng tuyển` (`APPLIED`) -> `Phỏng vấn` (`INTERVIEW`) -> `Offer` (`OFFER`) -> `Nhận việc` (`HIRED`), tính theo múi giờ `Asia/Ho_Chi_Minh` (mặc định `30` ngày gần nhất, tối đa `366` ngày).
- **`V84__job_views_and_report_indexes.sql`** (`36` migration prod): tạo `job_views` (`IF NOT EXISTS`) thuộc `company` và các chỉ mục tổng hợp báo cáo trên `job_views`, `applications`, `application_status_history` (không FK chéo module theo Rule 14).
- **`V85__dev_ut05_recruitment_report_seed.sql`** (`65` migration dev): nạp sẵn `45` lượt xem trên `5` công ty (`14 / 13 / 6 / 8 / 4`) trong 21 ngày qua và đồng bộ `job_views_id_seq`.

### 2.2 API, Bảo mật & Giao diện (`Direction A`, `+0 B` CSS)

- **`GET /api/v1/reports/recruitment` & `GET /api/v1/reports/recruitment/export`**:
  - `HR` bị khóa chặt theo `principal.getCompanyId()` (bỏ qua `companyId` truyền lên, `availableCourses` luôn rỗng); `STAFF` được lọc theo `companyId`, `jobId`, `courseName`. Chặn `from > to`, khoảng `> 366` ngày, `jobId`/`companyId <= 0`, `courseName > 120` ký tự hoặc chứa ký tự điều khiển (`400 VALIDATION_ERROR`).
  - `RecruitmentReportExcelExporter` xuất file `.xlsx` 3 sheet (`Tổng quan`, `Theo JD`, `Theo doanh nghiệp`) bằng `ZipOutputStream` thuần JDK, tự động thêm `'` chống formula injection cho ô bắt đầu bằng `=`, `+`, `-`, `@`, `\t`, `\r`, `\n` (kể cả sau `trim()`).
  - OpenAPI đạt **`152` paths / `173` operations** (+ **`4/4`** `public-jobs`).
- **Frontend (`54` protected routes, `+0 B` CSS mới)**:
  - Mở route `/hr/reports` (menu HR `'Báo cáo'`) và `/staff/reports` (menu STAFF `'Báo cáo'`) dùng `RecruitmentReportPage.tsx` và `RecruitmentReportCharts.tsx` theo Direction A (`.rj-page`, `<PageHeader>`, `.rj-kpi-ribbon`, `.rj-grid-8-4`, `.rj-data-table rj-data-table--compact`, token `--rj-*`).
- **Trạng thái cổng kiểm chứng**: **ALL GATES VERIFIED PASS** (`23930d3`) — xem [`VERIFICATION.md`](./VERIFICATION.md) để tra cứu toàn bộ bằng chứng Final Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`, Maven `2,088/2,088`, Real LSP `19/19`, Vitest `102/102` x3 `1,127/1,127`, CSS `31,692 B` Node / `31,557 B` GNU `+0 B`, Fresh Docker E2E `53/53` + Run 2 `8/8`), Final Gate 2 (`0 defects`), và Host `/browser` Batch 1 (`5ecb328c`) & Batch 2 (`30e10e73`) (**PASS 100%**).
