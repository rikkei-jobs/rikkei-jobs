# T022FD8 — HS-04: CV của tôi — dựng CV từ hồ sơ, xuất PDF có mã QR / My CVs — Profile-Driven CV Builder & QR PDF Export

- **Task / PR**: `T022FD8` (`HS-04`, PR `#36`)
- **Branch**: `feature/T022FD8-cv-builder-pdf-qr` (merged with `origin/develop` `d333f0c`)
- **Target Branch**: `develop`
- **Migrations**: `V51__candidate_cv_hs04.sql` (prod), `V52__dev_candidate_cv_seed.sql` (dev)

---

## Part 1: English

### 1.1. Behaviour & Live Profile Reflection

A CV row stores only **what the candidate picked**, never a copy of profile data:

```text
cvs(id, user_id, name, target_position, template, public_token, created_at, updated_at)
cv_sections(id, cv_id, section, item_ids JSONB, sort_order, included, created_at, updated_at)
```

`section` is one of `SUMMARY | SKILLS | EDUCATION | PROJECTS | CERTIFICATES | INTERNSHIP`.
`item_ids` selects individual profile rows (skill id, education id, certificate id, portfolio id);
an **empty array means "every item of the section"** when `included = true`, so a freshly created CV renders the whole profile without copying anything. `included = false` hides the section; `sort_order` decides the order in both the live preview and the exported PDF. On the frontend, unchecking the last remaining checked item in a section sets `included = false` so `item_ids = []` does not accidentally revert to selecting every item.

Content is assembled from the live tables at read time (`CvContentAssembler` reads `candidate_profiles`, `skill_scores`, `educations`, `certificates`, `portfolio_projects`, and IOC internships through `CandidateInternshipProvider`). Editing the profile therefore changes the **next** preview/PDF download with no CV write — covered by `CvControllerIntegrationTest.pdfReflectsLiveProfileEdits`.

Rules & invariants:

- **Atomic 5-CV Cap**: At most **5 CVs per candidate**. `CvService#create` acquires a transaction-scoped PostgreSQL advisory lock (`CandidateCvLockService#lockCandidateCvs`, namespace `0x524B4356`) before `countByUserId`; creating the sixth returns `409 {"code":"CV_LIMIT_REACHED"}` (verified under 6-thread concurrent `CountDownLatch` requests in `CvControllerIntegrationTest`).
- **Default Sections**: A new CV starts with all six sections included.
- **Public Token**: Every CV gets a URL-safe `public_token` (24 random bytes -> 32 chars, `^[A-Za-z0-9_-]{20,64}$`, unique index `uq_cvs_public_token`).
- **Owner-Only Isolation**: All `/api/v1/cvs/**` endpoints are owner-scoped; a foreign or unknown id returns `404 NOT_FOUND`, never `403`, preventing ID enumeration.
- **Validation**: Unknown section names, duplicated sections, or non-positive item ids return `400 VALIDATION_ERROR`.
- **Module & `UT-01` Boundary**: `cvs.user_id` is a plain scalar `BIGINT` with zero cross-module FKs. `UT-01` `CvPort` remains on the `@ConditionalOnMissingBean` `503 CV_SERVICE_UNAVAILABLE` placeholder in `recruitment` during HS-04 (deferred to Phase 2 integration).

### 1.2. PDF Template & QR Export

`CvPdfRenderer` draws the Rikkei template with Apache PDFBox `3.0.8`: cobalt header with the brand mark, full name (falling back safely to `"Ứng viên"` when blank), target position, contact line, a QR code to the public profile page, then the selected sections. Skills show `score · band` and explicitly distinguish verified skills (`"[Đã xác thực]"`) from self-declared skills (`"[Tự khai]"`).

Text is drawn with the embedded **Be Vietnam Pro** family (Regular/SemiBold/Bold TTF under `backend/src/main/resources/fonts/`, matching the frontend typeface) so Vietnamese diacritics render accurately and remain extractable (`PDFTextStripper` / `pdftotext` confirms `Nguyễn Văn An`, `Hà Nội`, `Thành thạo`, `[Đã xác thực]`, `[Tự khai]`). Every page carries a footer with the public URL and `Trang x/y`.

The QR encodes `${app.frontend-url}/p/{public_token}` (default `http://localhost:3000`), generated with ZXing `3.5.4` `QRCodeWriter` and embedded losslessly.

### 1.3. Public Profile Page (QR Target & Two-Key Door)

`GET /api/v1/public/profiles/{publicToken}` is the only unauthenticated profile route (with `@ApiResponse(429)` rate-limit documentation and lightweight `CvRepository#findUserIdByPublicToken` projection). It exposes **verified data only** (verified skill scores and synced IOC internships) and enforces the `HS-05` Two-Key Door (`is_public = true AND visibility = 'PUBLIC'` via `CandidateProfile#isVisibleToRecruiters()`):

- Profile public -> `200` with `publicVisible: true`, full name, headline, summary, verified skills, and IOC internships (zero self-declared skills, zero `email`/`phone`/address).
- Profile not public (`PRIVATE`, `PENDING`, `REJECTED`, or withdrawn) -> `200 {publicVisible: false}` with null/empty data fields; `PublicProfilePage` renders **"Hồ sơ không công khai"**.
- Unknown or invalid (`> 64` chars / blank) token -> `404 NOT_FOUND`.

### 1.4. Dependency-Inversion Seam

`candidate` needs IOC internship rows owned by `internship`, without importing `internship` directly. `CandidateInternshipProvider` is declared in `candidate/service` and implemented in `internship/service/impl/CandidateInternshipProviderImpl`, returning immutable `CandidateInternshipView` records — preserving strictly one-way module dependencies.

### 1.5. Database Migrations (`V51`, `V52`) & `develop` Compatibility

`origin/develop` (`d333f0c`) already occupies Flyway versions up to `V50` (`V1..V34`, `V47..V50`) with `outOfOrder = false`. To keep all `develop` migrations untouched and preserve sequential upgrades:

- `V51__candidate_cv_hs04.sql` (prod DDL, renumbered from `V37`): creates `cvs` and `cv_sections` (`19` prod migrations total).
- `V52__dev_candidate_cv_seed.sql` (dev seed, renumbered from `V38`): seeds 3 sample CVs with per-`public_token` idempotent `WHERE NOT EXISTS` guards and `setval` sequence alignment (`34` dev migrations total).
- `CvMigrationIntegrationTest` verifies clean `prod` (`19`) / `dev` (`34`) installs, sequential upgrades from `V49` -> `V51` and `V50` -> `V52` with `outOfOrder = false`, direct SQL idempotency, and zero cross-module FKs.

### 1.6. Run Locally & Sample Data

Follow [local development](../02-local-development-troubleshooting.md) or launch a fresh Docker Compose stack:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

New runtime dependencies (`backend/pom.xml`, pinned in `<properties>` and `docs/03-version-table.md`): `org.apache.pdfbox:pdfbox 3.0.8` and `com.google.zxing:core 3.5.4` (Apache-2.0).

Sample CVs (`V52__dev_candidate_cv_seed.sql`):

| CV | Owner | Token | Selection |
|---|---|---|---|
| CV Java Backend | `candidate1` (`PRIVATE`) | `hs04-dev-cand1-backend-token-01` | 6 backend skills, all educations/projects/certificates/internship |
| CV Frontend ReactJS | `candidate1` (`PRIVATE`) | `hs04-dev-cand1-frontend-token-02` | `HTML_CSS` + `JAVASCRIPT`, latest education, personal projects, no certificates/internship |
| CV ReactJS công khai | `candidate2` (`PUBLIC`) | `hs04-dev-cand2-react-token-03` | All six sections; QR page shows verified skills + IOC internship |

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for dev seed credentials (`DEV_SEED_PASSWORD`; never store plaintext passwords in docs). Log in as `candidate1@rikkeijobs.test` and open **CV của tôi** (`/candidate/cvs`).

### 1.7. API Contract (`10` New Operations)

| Endpoint | Role | Purpose |
|---|---|---|
| `GET /api/v1/cvs` | `CANDIDATE` | Own CVs with section selections |
| `POST /api/v1/cvs` | `CANDIDATE` | Create (`name`, `targetPosition`); sixth -> `409 CV_LIMIT_REACHED` |
| `GET /api/v1/cvs/{id}` | `CANDIDATE` | One CV (owner-only `404`) |
| `PUT /api/v1/cvs/{id}` | `CANDIDATE` | Rename / change target position |
| `DELETE /api/v1/cvs/{id}` | `CANDIDATE` | Delete (`204`) |
| `PUT /api/v1/cvs/{id}/sections` | `CANDIDATE` | Replace section order, inclusion, and `itemIds` |
| `GET /api/v1/cvs/{id}/catalog` | `CANDIDATE` | Every profile item available to pick |
| `GET /api/v1/cvs/{id}/preview` | `CANDIDATE` | Assembled content for the live preview |
| `GET /api/v1/cvs/{id}/pdf` | `CANDIDATE` | Rikkei template PDF with QR (`no-store`, `nosniff`) |
| `GET /api/v1/public/profiles/{publicToken}` | `PUBLIC` | QR target: verified data or `"Hồ sơ không công khai"` |

All nine candidate operations carry `@PreAuthorize("hasRole('CANDIDATE')")` and are registered in `RoutePolicyRegistry`; the public route sits in the public whitelist. OpenAPI (`dev` profile) exposes **`83` paths / `97` operations** on `/api/api-docs` plus **`4` paths / `4` operations** on `/api/api-docs/public-jobs`.

### 1.8. Frontend Experience & Screenshots

`MyCvsPage` (at `/candidate/cvs`) and `PublicProfilePage` (at `/p/:publicToken`) follow Direction A (`main.tsx` consolidated CSS `31,673 B` gzip `<= 31,744 B`, Entry JS `90,013 B` gzip `<= 105 kB`, `0` missing `--rj-*` tokens, `0` raw colors, `.rj-dialog` delete confirmation modal with focus trap/restoration, `inFlightRef` synchronous mutex guard, `AbortController`, save-then-download PDF flow, inline rename via `PUT /api/v1/cvs/{id}`, native `arrow-up`/`arrow-down` icons, and explicit `"Đã xác thực"` / `"Tự khai"` preview badges).

Initial implementation screenshots on disk (`docs/images/`):

![CV builder: Java Backend selection](../images/hs-04-cv-builder-backend.png)

![CV builder: Frontend ReactJS selection](../images/hs-04-cv-builder-frontend.png)

![PDF: Java Backend](../images/hs-04-pdf-backend.png)

![PDF: Frontend ReactJS](../images/hs-04-pdf-frontend.png)

![Public page: not public](../images/hs-04-public-not-public.png)

![Public page: verified profile](../images/hs-04-public-verified.png)

### 1.9. Verification Summary

- **Backend**: `1,668` tests PASS across `133` classes (`mvnw clean test`, Spotless `591` files clean, SpotBugs `0`, SQLFluff `0`, JDT.LS + SpringBoot.LS `0` diagnostics).
- **Frontend**: `936` tests PASS across `75` files (Vitest x3 + default `npm test`), Prettier clean, ESLint/TypeScript `0` errors, `compute-contrast.mjs` `149/149` PASS.
- **E2E (Fresh Docker `:00`)**: `35` suites, `384` test cases, `2,892` assertions (`17,285` lines) in `52.38s` (`< 55s`) ALL PASS (`test_cv_builder.test.mjs`: `5` cases, `98` assertions, `636` lines).
- **Built-in `/browser` (Batch 1 + Batch 2 + Targeted Re-test `DEFECT #1`)**: **PASS (HOST-VERIFIED)** (`0` `console.error`/`pageerror`, `0` HTTP `429`/`>=500`/`400`, `PUT /api/v1/profiles/me` -> `200`, live CV preview & `GET /api/v1/cvs/1/pdf` -> `200 application/pdf` `38,912 B -> 39,320 B`, Light & Dark `1280x900` & `375x900`).
- See [verification evidence](VERIFICATION.md) and [round report (VI)](ROUND_REPORT.md) for full outputs.

---

## Part 2: Vietnamese Section / Bản dịch Tiếng Việt

### 2.1. Hành vi & Phản ánh Dữ liệu Sống

Mỗi bản ghi CV chỉ lưu **lựa chọn của ứng viên**, không sao chép dữ liệu hồ sơ:

- `cv_sections.item_ids` chọn từng mục cụ thể (id kỹ năng, học vấn, chứng chỉ, dự án); **mảng rỗng nghĩa là "toàn bộ mục của phần đó"** khi `included = true`, nên CV mới tạo hiển thị đủ hồ sơ mà không cần nhân bản dữ liệu. Khi người dùng bỏ chọn mục cuối cùng còn được chọn trong một phần, giao diện tự chuyển `included = false` để tránh hiểu nhầm thành chọn tất cả.
- Nội dung được `CvContentAssembler` lắp ghép từ dữ liệu sống mỗi lần xem trước hoặc tải PDF. Chỉnh sửa hồ sơ thay đổi ngay ở lần tải kế tiếp (`CvControllerIntegrationTest.pdfReflectsLiveProfileEdits`).
- **Giới hạn 5 CV nguyên tử**: `CvService#create` xin khóa `pg_advisory_xact_lock` qua `CandidateCvLockService#lockCandidateCvs` trước khi đếm; CV thứ 6 trả `409 CV_LIMIT_REACHED`.
- **Cô lập chủ sở hữu & Kiểm tra hợp lệ**: Toàn bộ endpoint `/api/v1/cvs/**` giới hạn theo chủ sở hữu (ID người khác trả `404 NOT_FOUND`, không phải `403`). Tên phần lạ, phần lặp hoặc item id không dương trả `400 VALIDATION_ERROR`.
- **Ranh giới module & `UT-01`**: `cvs.user_id` là `BIGINT` vô hướng không khóa ngoại tới `users`; `UT-01` `CvPort` giữ nguyên bean dự phòng `503 CV_SERVICE_UNAVAILABLE` tại `recruitment` trong đợt HS-04 (chờ Giai đoạn 2).

### 2.2. Mẫu PDF và Mã QR

PDF dùng mẫu Rikkei (Apache PDFBox `3.0.8`): header xanh cobalt có biểu trưng, họ tên (dự phòng `"Ứng viên"` nếu rỗng), vị trí ứng tuyển, dòng liên hệ, mã QR ZXing `3.5.4` trỏ tới `${app.frontend-url}/p/{public_token}`, sau đó là các phần đã chọn. Kỹ năng hiển thị `điểm · mức` kèm nhãn phân biệt rõ `[Đã xác thực]` và `[Tự khai]`. Bộ font nhúng sẵn **Be Vietnam Pro** bảo đảm tiếng Việt có dấu hiển thị chuẩn và trích xuất được (`Nguyễn Văn An`, `Hà Nội`, `Thành thạo`). Chân trang ghi URL công khai và số trang `Trang x/y`.

### 2.3. Trang Hồ sơ Công khai (Đích của QR)

`GET /api/v1/public/profiles/{publicToken}` là route hồ sơ duy nhất không cần đăng nhập, chỉ trả **dữ liệu đã xác thực** (điểm kỹ năng đã xác thực và thực tập IOC đã đồng bộ) và kiểm tra Cửa Hai Chìa Khóa `HS-05` (`is_public = true AND visibility = 'PUBLIC'`):

- Công khai -> `publicVisible: true`, họ tên, tiêu đề, giới thiệu, kỹ năng đã xác thực và thực tập IOC (không lộ kỹ năng tự khai, `email`, `phone`, địa chỉ).
- Không công khai -> `200 {publicVisible: false}` với dữ liệu rỗng; trang hiển thị **"Hồ sơ không công khai"**.
- Token không tồn tại hoặc không hợp lệ (`> 64` ký tự) -> `404 NOT_FOUND`.

### 2.4. Migration (`V51`, `V52`), Dữ liệu Mẫu & Kiểm chứng

- Trên `origin/develop` (`d333f0c`), Flyway đã chiếm tới `V50` (`V47..V50`), nên HS-04 đổi số `V37/V38 -> V51/V52` để nâng cấp tuần tự với `outOfOrder = false` đạt **`19` prod / `34` dev** migrations (`V51__candidate_cv_hs04.sql` và `V52__dev_candidate_cv_seed.sql`).
- Chạy stack sạch theo [hướng dẫn local](../02-local-development-troubleshooting.md), tra cứu tài khoản dev tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (không lưu mật khẩu văn bản thuần trong tài liệu), đăng nhập `candidate1@rikkeijobs.test` và mở **CV của tôi** ở `/candidate/cvs`.
- OpenAPI (`/api/docs` ở profile `dev`): **`83` paths / `97` operations** trên `/api/api-docs` cùng **`4` paths / `4` operations** trên `/api/api-docs/public-jobs`.
- Xem chi tiết bằng chứng chạy test thực tế tại [kết quả kiểm tra thực tế](VERIFICATION.md) và [báo cáo tổng kết round](ROUND_REPORT.md).
