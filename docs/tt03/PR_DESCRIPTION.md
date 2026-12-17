# PR Description — `[TT-03]` T023AB8: Giao diện thực tập trong hồ sơ và cổng doanh nghiệp

**Proposed PR Title (copy verbatim)**:

```text
[TT-03] T023AB8: Giao diện thực tập trong hồ sơ và cổng doanh nghiệp
```

- **Task Code**: `T023AB8` (`TT-03` — `[Thực tập (IOC) · TT-03] Giao diện thực tập trong hồ sơ và cổng doanh nghiệp`)
- **PR**: `PR #44` (`feature/t023ab8-tt-03` -> `develop`, merged with `origin/develop` `1d5ce85`, uncommitted)
- **Verification Status**: Backend M1 + Final Gate 1 **PASS** (`1,949/1,949` Surefire tests PASS, Spotless `767/767`, `-Xlint:all -Werror` `0` warnings, SpotBugs `0/0`, SQLFluff `0`, Real `redhat.java` `1.59.0` & `vmware.vscode-spring-boot` `2.5.0` `0/0` across `24` `TT-03` Java files with `0` Eclipse debris, OpenAPI `117/135` + `4/4`) | Frontend Direction A M2 + Final Gate 1 **PASS** (`89/89` files / `1,062/1,062` Vitest x3 `0 act()` in `29.40s / 28.97s / 28.64s`, `npm run build` `236` modules `311ms`, CSS `dist/assets/index-*.css` `207,789 B` raw / `31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`, Entry JS `dist/assets/index-*.js` `307,526 B` raw / `90,973 B` Node / `90,803 B` GNU `<= 105,000 B`, `149/149` contrast, ESLint/tsc/Prettier `0`) | Docker E2E **PASS** (`45/45` suites, `449` cases, `4,124` assertions, `79.61s`) | Final Gate 1 (`.\check.ps1` `26/26` `22m5s`, `./check.sh` `26/26` `16m47s`) & Final Gate 2 (`dc8d32da`, `4c15a6d9` -> `DEFECT-01` fixed `9013dfda` -> `0 defects`) **PASS** | M3-Docs **PASS** | **`HOST-VERIFIED PASS (3 Batches: 7bad1b91, 1141ba08, b74fb7c2)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)
- **Detailed Guide**: [`docs/tt03/README.md`](README.md) | **Verification Evidence**: [`docs/tt03/VERIFICATION.md`](VERIFICATION.md) | **Round Report (VI)**: [`docs/tt03/ROUND_REPORT.md`](ROUND_REPORT.md)

---

## Part 1: Vietnamese Summary / Tóm tắt PR (Tiếng Việt)

### 1.1. Tổng quan Nghiệp vụ, Kiến trúc & Giao diện / Luồng (`TT-03`)

- **Cơ sở dữ liệu (`V72` dev seed)**:
  - Giữ nguyên `100%` `V1..V70` (`28` migration production), bổ sung `V72__dev_tt03_internship_detail_seed.sql` (`53` migration dev): seed `3` task nghiệm thu cho `candidate1` (`internship_id = 1`, `IOC-JB-2026-09`) khớp `mock/data.json` và seed đợt đang thực tập (`final_score = NULL` -> `"Đang thực tập"`) + `3` task qua `2` tuần (`12/10`: `2`, `19/10`: `1`) cho `candidate3`, bảo toàn `users = 9`, `evaluations = 3` (loại `DRAFT`), `candidate2 = 0` thực tập, `hr1` `must_change_password = TRUE`, `hr2` `0` thực tập sinh.
- **Backend API, Rule 13/14 & OpenAPI (`117` Paths / `135` Ops + `4/4` Public Jobs)**:
  - `GET /api/v1/profiles/{userId}/internships/{id}` (`CANDIDATE` chính chủ kể cả hồ sơ riêng tư, hoặc `HR` khi hồ sơ công khai `is_public = true`; `400` khi ID `<= 0`; `404` khi khác ứng viên hoặc hồ sơ riêng tư): trả `InternshipDetailResponse` gồm danh sách task đã nghiệm thu, điểm trung bình, điểm cuối kỳ (`inProgress`), thống kê theo tuần (`Asia/Ho_Chi_Minh`, thứ Hai `dd/MM`) và nhận xét mentor `DG-01` trạng thái `SUBMITTED` (truyền đầy đủ `allUserBatchIds` sau khắc phục `DEFECT-01`).
  - `GET /api/v1/companies/me/interns/{userId}` (`HR` only, đăng ký trong `RoutePolicyRegistry` trước `/api/v1/companies/{id}`): chỉ trả các đợt `PLACED` thuộc `companyId` của HR bằng truy vấn `O(1)` (`<= 6` câu SQL, `@EntityGraph(attributePaths = "tasks")`, qua `JobQueryService`, `IdentityPublicService`, `EvaluationPublicService`); `hr2` mở thực tập sinh Công ty 1 trả `404 NOT_FOUND`.
  - Mở rộng `GET /api/v1/public/profiles/{publicToken}` (`HS-04` `/p/{token}`) với `PublicProfileResponse.InternshipItem` (khử PII tuyệt đối: dùng `mentorDisplay`, không xuất khóa `"email"` hay `@`).
  - Nâng `/api/api-docs` (`dev` profile) từ `115/133` lên **`117` paths / `135` operations**, giữ `/api/api-docs/public-jobs` tại **`4` paths / `4` operations**.
- **Mô tả Giao diện & Luồng Người dùng (Direction A, `39` Routes, CSS `31,692 B <= 31,744 B`)**:
  - **Hồ sơ ứng viên (`/candidate/profile`, `/candidate/skills`, `/candidate/internships`) & HR xem hồ sơ (`/hr/applications/:id`)**: Thẻ `"Thực tập IOC"` hiển thị tên đợt, đề tài, nhóm, mentor, huy hiệu `"Đã xác thực từ lms-pm"`, điểm cuối kỳ hoặc nhãn `"Đang thực tập"` (`finalScore == null`), và nút `"Xem danh sách task"` mở `InternshipDetailPanel` (chỉ số tóm tắt, biểu đồ SVG `WeeklyTasksChart` theo tuần, bảng task nghiệm thu, nhận xét mentor `DG-01`). Khi hồ sơ riêng tư trên `/hr/applications/:id`, hiển thị trạng thái êm dịu `"Ứng viên chưa công khai hồ sơ"`.
  - **Trang công khai QR (`/p/:publicToken`, `HS-04`)**: Hiển thị thẻ `"Thực tập IOC"` với huy hiệu `"Đã xác thực từ lms-pm"`, tên mentor đã khử PII (`mentorDisplay`), `"Đang thực tập"` khi chưa có điểm cuối kỳ và nút `"Xem danh sách task"` mở chi tiết nội tuyến (biểu đồ tuần, bảng task, nhận xét mentor).
  - **Cổng doanh nghiệp (`/hr/interns` & `/hr/interns/:userId`)**: Bảng `/hr/interns` liên kết tên thực tập sinh tới `/hr/interns/:userId` (`CompanyInternDetailPage`) và hiển thị badge `"Đang thực tập"` khi `finalScore == null`. Trang chi tiết hiển thị từng đợt IOC đang hoạt động, biểu đồ task nghiệm thu theo tuần, bảng task, điểm trung bình, điểm cuối kỳ / `"Đang thực tập"` và nhận xét mentor.
  - Giữ xóa `internshipPlacement.css`, sử dụng 100% lớp `.rj-*` và token `--rj-*`, giữ Production CSS ở **`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9` (`<= 31,744 B`)** và **`149/149`** cặp tương phản.

### 1.2. Cách chạy (Docker + Local) & Dữ liệu mẫu `V72` (Không chứa Mật khẩu)

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Chạy cục bộ riêng lẻ (sau khi bật `docker compose up -d postgres mailpit` và `mock` cổng `9000`):

```powershell
cd backend; .\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
cd frontend; npm run dev
```

- Tra cứu tài khoản và mật khẩu mẫu (`DEV_SEED_PASSWORD`) tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không ghi mật khẩu văn bản thuần trong PR/tài liệu).
- **Dữ liệu mẫu `V72__dev_tt03_internship_detail_seed.sql`**:
  - `candidate1@rikkeijobs.test` (`user_id = 1`, `lms-sv-001`): đợt `IOC-JB-2026-09` (`final_score = 8.50`), `3` task nghiệm thu (`21/09`: `1`, `05/10`: `1`, `19/10`: `1`), kèm nhận xét mentor `SUBMITTED` (`evaluations.id = 1`).
  - `candidate2@rikkeijobs.test` (`user_id = 2`, `lms-sv-002`): `0` đợt thực tập (kiểm tra trạng thái rỗng).
  - `candidate3@rikkeijobs.test` (`user_id = 3`, `lms-sv-003`): đã `PLACED` ở Công ty 1 (`job 14`), đợt `IOC-JB-2026-09` đang thực tập (`final_score = NULL` -> `"Đang thực tập"`), `3` task nghiệm thu qua `2` tuần (`12/10`: `2`, `19/10`: `1`), phiếu `DRAFT` bị loại khỏi `mentorComments`.
  - `hr2@rikkeijobs.test` (Công ty 2): `0` thực tập sinh; mở `/api/v1/companies/me/interns/3` hoặc `/hr/interns/3` nhận `404 NOT_FOUND`.

---

## Part 2: English Summary, Acceptance Checklist & Host `/browser` Evidence

### 2.1. LMS Acceptance Checklist (`TT-03_T023AB8.md`)

| LMS Acceptance Criterion | Status & Evidence |
|---|---|
| Internship card appears on Candidate profile, Public `/p/{token}`, and HR application profile view | **PASS** — Verified on `CandidateProfilePage`, `SkillProfilePage`, `CandidateInternshipsPage`, `ApplicationDetailPage`, and `PublicProfilePage` via Maven (`1,949/1,949`), Vitest (`1,062/1,062` x3), Docker E2E (`45/45`), and Host `/browser` Batch 1 (`7bad1b91`) & Batch 2 (`1141ba08`) |
| Weekly task chart matches seed data | **PASS** — `InternshipDetailAssembler` (`Asia/Ho_Chi_Minh`, `Monday`, `dd/MM`) + `V72` seed (`candidate1` `1/1/1`, `candidate3` `2/1`) + `WeeklyTasksChart` SVG verified in `InternshipDetailIntegrationTest`, `test_internship_detail.test.mjs`, and Host `/browser` Batches 1 & 2b |
| `hr2` opening Company A's intern -> `404` | **PASS** — `CompanyInternshipController#getCompanyInternDetail` + `InternshipPlacementServiceImpl` tenant isolation verified in `InternshipDetailIntegrationTest`, `test_internship_detail.test.mjs` (`TC-T1-TT03-04`), and Host `/browser` Batch 2 (`1141ba08`: `hr2` `/hr/interns/3 -> 404`, `0` Company 1 leak) |
| Batch without final score displays `"Đang thực tập"` | **PASS** — Verified across `InternshipCard`, `InternshipDetailPanel`, `CompanyInternsPage`, `CompanyInternDetailPage`, `PublicProfilePage`, Docker E2E (`TC-T1-TT03-02/05`), and Host `/browser` Batches 1 & 2b (`candidate3`) |
| PR to `develop` includes run guide, sample data, updated OpenAPI, and `/browser` verification | **PASS** — Run guide (`docs/tt03/README.md`), `V72` sample data, OpenAPI `117/135` + `4/4` (`OpenApiCoverageIntegrationTest`, `test_openapi_docs.test.mjs`, Swagger UI `/api/docs` Batch 2b `b74fb7c2`), Direction A UI (`31,692 B` CSS), Final Gate 1 (`26/26`), Final Gate 2 (`0 defects`), **`HOST-VERIFIED PASS (3 Batches: 7bad1b91, 1141ba08, b74fb7c2)`** |

### 2.2. Verification Summary & Host `/browser` Evidence

- **Backend M1 + Final Gate 1**: **PASS** (**`1,949/1,949` Surefire tests PASS** including `DEFECT-01` regression test, Spotless `767/767`, `-Xlint:all -Werror` `0` warnings, SpotBugs `0/0`, SQLFluff `0`, Real `redhat.java` `1.59.0` `0/0` & `vmware.vscode-spring-boot` `2.5.0` `0/0` across `24` `TT-03` Java files with `0` Eclipse debris, OpenAPI `117` paths / `135` ops + `4/4` `public-jobs`).
- **Frontend Direction A M2 + Final Gate 1**: **PASS** (`89/89` files / **`1,062/1,062` tests x3 `0 act()`** in `29.40s / 28.97s / 28.64s`, `npm run build` `236` modules in `311ms`, CSS `dist/assets/index-*.css` `207,789 B` raw / **`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9 <= 31,744 B`**, Entry JS `dist/assets/index-*.js` `307,526 B` raw / **`90,973 B` Node / `90,803 B` GNU `<= 105,000 B`**, `149/149` contrast pairs, ESLint `0` / `tsc 0` / Prettier `0`).
- **Fresh Docker Stack E2E (`M3-E2E` + Final Gate 1)**: **PASS** (**`45/45` suites, `449` cases, `4,124` assertions, `24,823` lines, `79.61s`**; includes `test_internship_detail.test.mjs` `TC-T1-TT03-01..06` and `test_openapi_docs.test.mjs` `117/135` + `4/4`; `mock/data.json` clean; `docker compose down -v` -> `0/0/0` `rikkei*`).
- **Final Gate 1 (`.\check.ps1`, `./check.sh`) & Final Gate 2**: **PASS** (`.\check.ps1` `26/26 PASS` `22m5s`, `./check.sh` via Git Bash without `MSYS_NO_PATHCONV` `26/26 PASS` `16m47s`; Cold-Start `Reviewer` `dc8d32da` `0 defects`; Empirical `Challenger` `4c15a6d9` found `DEFECT-01` -> fixed + regression test by `M1` `9013dfda` -> re-verified by both `Reviewer` & `Challenger` `0 defects`).
- **M3-Docs**: **PASS** (`sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-version-drift.mjs`, `check-gate-sync.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` all exit `0`).
- **Host `/browser` Verification (`HOST-VERIFIED PASS`, `3` Batches: `7bad1b91`, `1141ba08`, `b74fb7c2`)**: **`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`**:
  - **Batch 1 (`7bad1b91`)**: Unauthenticated redirects (`/candidate/internships`, `/hr/interns/3 -> /login`), `candidate1` (`/candidate/profile`, `/candidate/skills`, `/candidate/internships`: Direction A, `"Thực tập IOC"`, `"Đã xác thực từ lms-pm"`, `8.50/10`, `3` tasks, SVG `3` weeks `21/09:1, 05/10:1, 19/10:1`, mentor `Phạm Quốc Dũng`, keyboard/Back-Forward/Reload PASS); `candidate3` (`"Đang thực tập"`, `3` tasks across `2` weeks `12/10:2, 19/10:1`, `0` `DRAFT` leak); `PRIVATE -> PUBLIC` flow (`hr2` `/hr/applications/1` calm private state, then public `/p/hs04-dev-cand1-backend-token-01` `hasAtSymbol: false` & `hr2` `/hr/applications/1` displaying card + `3` tasks + chart).
  - **Batch 2 (`1141ba08`)**: `hr2` `/hr/interns/3 -> 404` (`0` Company 1 leak); `/p/hs04-dev-cand1-backend-token-01` **`8/8` viewports** (`320..1920` + `640x450`) `0` overflow/overlap.
  - **Batch 2b (`b74fb7c2`)**: Company 1 temporary HR via Mailpit (preserving `hr1@rikkeijobs.test`), `/hr/interns` link `"Lê Minh Châu" -> /hr/interns/3` + `"Đang thực tập"`, `/hr/interns/3` nav `aria-current="page"`, SVG chart (`12/10:2, 19/10:1`), `3` tasks, `8.50/10`, `"Đang thực tập"`, `0` `DRAFT` leak, **`16/16` Light/Dark responsive matrix** on `/hr/interns/3` + **`4/4` mobile `/hr/interns`** `0` overflow/overlap; Swagger UI `/api/docs` & OpenAPI `117/135` + `4/4`.
  - **Non-blocking observations**: `/p/{token}` public page is Light-only; `/staff/companies` shows `"Sắp ra mắt"` (part of `DN-07`).
