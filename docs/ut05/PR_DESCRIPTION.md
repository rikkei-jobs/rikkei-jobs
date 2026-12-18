# PR Description — `[UT-05]` T023804: Báo cáo tuyển dụng: lượt xem, ứng tuyển, phỏng vấn, offer

**Proposed PR Title (copy verbatim)**:

```text
[UT-05] T023804: Báo cáo tuyển dụng: lượt xem, ứng tuyển, phỏng vấn, offer
```

- **Task Code**: `T023804` (`UT-05` — Báo cáo tuyển dụng: lượt xem, ứng tuyển, phỏng vấn, offer)
- **Branch**: `feature/UT-05-recruitment-report` -> `develop`
- **Migrations**: `V84__job_views_and_report_indexes.sql` (`36` prod), `V85__dev_ut05_recruitment_report_seed.sql` (`65` dev)
- **Docs**: [`docs/ut05/README.md`](./README.md) · [`docs/ut05/DECISIONS.md`](./DECISIONS.md) · [`docs/ut05/VERIFICATION.md`](./VERIFICATION.md)

---

## Part 1: English

### 1.1 Summary & Merge Alignment (`origin/develop`)

Implements **UT-05 (`T023804`)** cleanly on top of `origin/develop` (`UT-03`, `AI-03`, `DN-03`, `DN-06`, `DN-05`, `DN-02`, `TT-03`, `TT-04`):

- **Stacked-Branch Merge & Flyway (`V84` / `V85`, `36` prod / `65` dev)**:
  - Purged stale `V71__contact*` / `V72__dev_ut03*` files left on the old branch history while preserving `origin/develop`'s `V79` (`DN-03`), `V80`/`V81` (`AI-03`), `V82`/`V83` (`UT-03`), and all prior module contracts intact.
  - Renumbered `UT-05` to `V84__job_views_and_report_indexes.sql` (`CREATE TABLE IF NOT EXISTS job_views` + report indexes, zero cross-module FKs per Rule 14) and `V85__dev_ut05_recruitment_report_seed.sql` (`45` `job_views` across Companies `1..5`).
- **Backend & Security Hardening (`RecruitmentReportController`, `RecruitmentReportServiceImpl`, `RecruitmentReportExcelExporter`)**:
  - Added `GET /api/v1/reports/recruitment` and `GET /api/v1/reports/recruitment/export` (`RoutePolicyRegistry` Section `19`, `HR` & `STAFF`), lifting OpenAPI to **`152` paths / `173` operations** (`+ 4/4` `public-jobs`).
  - Pinned `HR` strictly to `principal.getCompanyId()` (`companyId` query ignored, `availableCourses = []`), while `STAFF` filters by `companyId`, `jobId`, and `courseName` (`<= 366` days in `Asia/Ho_Chi_Minh`).
  - Rejected control/format chars (including NUL `\0`) and length `> 120` in `courseName` with `400 VALIDATION_ERROR`.
  - Neutralized OOXML formula injection (`'` prefix on raw or trimmed leading `=`, `+`, `-`, `@`, `\t`, `\r`, `\n`) across all 3 sheets (`Tổng quan`, `Theo JD`, `Theo doanh nghiệp`).
- **Frontend Direction A (`+0 B` CSS, `54` Protected Routes)**:
  - Deleted `173` redundant CSS lines from `recruitment.css`, fixed `4` broken custom properties in `RecruitmentReportCharts.tsx` with verified `--rj-*` tokens, and upgraded `RecruitmentReportPage.tsx` to `.rj-page`, `<PageHeader headingLevel={1}>`, `.rj-kpi-ribbon`, `.rj-grid-8-4`, and `.rj-data-table rj-data-table--compact` (`/hr/reports` & `/staff/reports`, `'Báo cáo'`, CSS `31,692 B` Node `zlib -9`).
- **CSpell Resolution**: Added `8` missing OOXML/domain terms to `cspell.json`, clearing all `43` prior CSpell issues.

### 1.2 How to Run & Sample Data (`V85`)

```powershell
# Full stack
docker compose --env-file .env.example up -d --build --wait

# UT-05 Backend & Frontend quick verification
.\mvnw.cmd -f backend/pom.xml test -Dtest=RecruitmentReportServiceTest,RecruitmentReportIntegrationTest
npm --prefix frontend test -- --run src/features/recruitment/__tests__/RecruitmentReportUT05.test.tsx
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (no plaintext passwords here):

- `hr2@rikkeijobs.test` (`HR`, Company 2): sees only Company 2 (`13` `V85` `job_views` on `Job #2` & `Job #8`), with `Doanh nghiệp` and `Khóa học ứng viên` filters hidden. Keep `hr1@rikkeijobs.test` (`must_change_password = TRUE`) untouched.
- `staff1@rikkeijobs.test` (`STAFF`): sees all `5` companies (`45` `V85` `job_views`), filters `companyId`, `jobId`, and `courseName = K25` (`9` applications from `V22` + `V70`), and downloads the 3-sheet `.xlsx`.

---

## Phần 2: Tiếng Việt

### 2.1 Tóm tắt thay đổi

Hoàn thiện phân hệ **UT-05 (`T023804`)** sau khi hợp nhất sạch trên `origin/develop`:

- **Hợp nhất & CSDL (`V84` / `V85`, `36` prod / `65` dev)**: Xóa các file trùng `V71__contact*` / `V72__dev_ut03*` cũ, bảo toàn nguyên vẹn `V79` (`DN-03`), `V80/V81` (`AI-03`), `V82/V83` (`UT-03`), và đánh số `UT-05` thành `V84__job_views_and_report_indexes.sql` (`IF NOT EXISTS`, không FK chéo module) + `V85__dev_ut05_recruitment_report_seed.sql` (`45` `job_views` trên 5 công ty).
- **Backend & Gia cố bảo mật (`152` paths / `173` ops OpenAPI + `4/4` `public-jobs`)**:
  - `GET /api/v1/reports/recruitment` & `/export` khóa chặt `HR` theo `principal.getCompanyId()`, cho phép `STAFF` lọc theo `companyId`, `jobId`, `courseName` trong múi giờ `Asia/Ho_Chi_Minh`.
  - Chặn ký tự điều khiển / NUL (`\0`) và độ dài `> 120` của `courseName` (`400 VALIDATION_ERROR`); chống formula injection trên cả 3 sheet `.xlsx` (`'`, bao gồm sau `trim()`).
- **Frontend Direction A (`+0 B` CSS, `54` protected routes)**:
  - Xóa `173` dòng CSS dư khỏi `recruitment.css` (giữ CSS `31,692 B` Node `zlib -9 <= 31,744 B`), sửa `4` token màu lỗi trong `RecruitmentReportCharts.tsx` sang `--rj-*`, chuyển `RecruitmentReportPage.tsx` (`/hr/reports`, `/staff/reports`, menu `'Báo cáo'`) sang `.rj-page`, `<PageHeader>`, `.rj-kpi-ribbon`, `.rj-grid-8-4`, `.rj-data-table` với nhãn `"Nhận việc"`.
- **Code Hygiene**: Bổ sung `8` từ kỹ thuật OOXML hợp lệ vào `cspell.json`, xử lý dứt điểm toàn bộ lỗi CSpell.

### 2.2 Thay đổi test hiện có

1. **`RecruitmentReportIntegrationTest.java:232-241` (`7 -> 9`)**:
   - Lý do: Hợp nhất `V22` (`7` đơn của `candidate1`, khóa `K25`) với `V70` (`TT-02`, `2` đơn `HIRED` `id = 8, 9` của `candidate3`, cũng khóa `K25` trong `V4`), nên kỳ vọng `$.totals.applied` cho `courseName=K25` tăng từ `7` lên **`9`** cùng **`45`** `V85` `job_views`.
2. **`OpenApiCoverageIntegrationTest.java:1045-1056`**:
   - Lý do: Cập nhật tổng số OpenAPI mặc định từ `150/171` lên **`152` paths / `173` operations** (`public-jobs` giữ `4/4`) và bổ sung kiểm tra `GET /api/v1/reports/recruitment` & `/export` (`HR`, `STAFF`).
3. **`18` file test migration & governance (`AiCvDraftMigration`, `AiGovernance`, `CompanyMigration`, `CompositeCompetencyMigration`, `CvMigration`, `InternshipMigration`, `InternshipPlacementMigration`, `InterviewPracticeMigration`, `InterviewScheduleMigration`, `LearningMigration`, `LearningPathMigration`, `OfferMigration`, `RecruitmentMigration`, `SelfAssessmentMigration`, `RoutePolicyRegistryTest`, v.v.)**:
   - Lý do: Đồng bộ tổng số migration sau `V84`/`V85` (**`36` prod / `65` dev**) và mục `19` trong `RoutePolicyRegistry`.
4. **`SharedAppLayout.test.tsx:230,253` & `roleUtils.test.ts`**:
   - Lý do: Cập nhật menu `'Báo cáo'` (`/hr/reports` cho `HR`, `/staff/reports` cho `STAFF`) và tổng **`54` protected routes** (`HR: 15`, `STAFF: 12`).
5. **`e2e/` (`M3-E2E`)**: Bổ sung `e2e/tier1-features/test_ut05_recruitment_report.test.mjs`, cập nhật `test_openapi_docs.test.mjs` (`152/173`) và `e2e/run-all.mjs` (`53` suites); đã xác minh `53/53` suites (`493` cases) + `8/8` sequential repeatability trên `eabfcd7` (đang chờ chạy lại sau lượt vá Gate 2).

### 2.3 Checklist (Cập nhật trung thực theo Rule 04)

- [x] **M1 (`UT-05` Backend, Merge & Gate 2 Repairs)**: `V84`/`V85`, `RecruitmentReportController`/`ServiceImpl`/`ExcelExporter`, khoảng nửa mở `[from@00:00+07:00, (to+1)@00:00+07:00)` (`< :toTs` trên `10/10` queries + test PostgreSQL `TIMESTAMPTZ`), formula-injection & `courseName` hardening, OpenAPI `152/173` + `4/4`, sửa `RecruitmentReportIntegrationTest:238-241` (`7 -> 9`), bảo toàn `UT-03`/`DN-03`/`AI-03`, Full Maven **`2,088/2,088`** (`Spotless`/`SpotBugs`/Real LSP **`0/0`**).
- [x] **M2 (Frontend Direction A & Gate 2 Repairs)**: Khử trùng `6` bản sao `types.ts` (`-534` dòng), khử trùng tick trục Y `['0', '1']` (`0` React `key` warning), giãn nhãn cuối trục X khi `(count - 1) % labelStep === 1`, validate `> 366` ngày inline; Vitest x3 **`102/102`** files / **`1,127/1,127`** tests (`0 act()`), CSS **`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9`** (`<= 31,744 B`, `+0 B` CSS mới), Entry JS **`92,694 B` Node / `92,486 B` GNU** (`<= 105,000 B`), Contrast **`149/149`**.
- [x] **M3-Docs**: `cspell.json` hết lỗi OOXML (`0/1,668` file), hoàn thiện `docs/ut05/*` (cập nhật kết quả sửa Gate 2), `docs/01-architecture-overview.md`, `docs/nt02/permission-matrix.md`, `docs/conventions.md`, `README.md`.
- [x] **M3-E2E (Baseline trên `eabfcd7`)**: Hoàn thiện `test_ut05_recruitment_report.test.mjs`, `test_openapi_docs.test.mjs`, `e2e/run-all.mjs`; đã chạy Docker Compose E2E **`53/53` suites (`493` cases)** + **`8/8`** repeatability.
- [ ] **Final Gate 1 Re-Verify (`.\check.ps1` / `./check.sh` / Fresh Docker E2E x2)**: Chờ chạy lại trên commit hợp nhất sau sửa đổi Gate 2 (**PENDING**).
- [ ] **Final Gate 2 Re-Verify (`Reviewer` & `Challenger`)**: Xác nhận lại sau lượt sửa Gate 2 (**PENDING**).
- [ ] **Host `/browser` Verification (`http://127.0.0.1:3000`)**: Kiểm tra trình duyệt thực tế & Swagger UI (**PENDING**).
