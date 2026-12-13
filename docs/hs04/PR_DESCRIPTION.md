# PR Description — `[HS-04]` CV của tôi — dựng CV từ hồ sơ, xuất PDF có mã QR

**Proposed PR Title (copy verbatim)**:

```text
[HS-04] T022FD8: add profile-driven CV builder, QR PDF export, and public profile page
```

- **Task Code**: `T022FD8` (`HS-04` — CV của tôi — dựng CV từ hồ sơ, xuất PDF có mã QR)
- **PR**: `#36` (`feature/T022FD8-cv-builder-pdf-qr` -> `develop`, merged with `origin/develop` `d333f0c`)
- **Verification Status**: **ALL PASS** — M1, M2, M3-E2E, Doc/Config Gates, and Built-in `/browser` Verification **PASS (HOST-VERIFIED)** (Batch 1 + Batch 2 + Targeted Re-test `DEFECT #1`).
- **Detailed Guide**: [`docs/hs04/README.md`](README.md) | **Verification Evidence**: [`docs/hs04/VERIFICATION.md`](VERIFICATION.md) | **Round Report (VI)**: [`docs/hs04/ROUND_REPORT.md`](ROUND_REPORT.md)

---

## Part 1: English

### 1.1. Summary

Candidates build tailored CVs from their live profile without duplicating data, export a Rikkei-branded PDF embedding Vietnamese fonts and a QR code, and expose a public QR landing page gated by the `HS-05` Two-Key Door.

- **Selection-only storage (`cvs`, `cv_sections`)**: `cv_sections.item_ids` stores picked row IDs (`[]` = all items when `included = true`); `CvContentAssembler` reads live `candidate_profiles`, `skill_scores`, `educations`, `certificates`, `portfolio_projects`, and IOC internships via `CandidateInternshipProvider` (one-way dependency-inversion interface implemented by `internship`). Editing the profile immediately reflects on the next preview and PDF export.
- **Atomic 5-CV cap & owner isolation**: `CvService#create` serializes per candidate with `CandidateCvLockService#lockCandidateCvs` (`pg_advisory_xact_lock`, namespace `0x524B4356`) before `countByUserId`, returning `409 CV_LIMIT_REACHED` on a 6th CV (proven under 6-thread concurrent `CountDownLatch` test). Foreign/unknown CV IDs return `404 NOT_FOUND` (never `403`); HR/STAFF/MENTOR/ADMIN receive `403 FORBIDDEN`.
- **Rikkei PDF + QR (`CvPdfRenderer`)**: Built with Apache PDFBox `3.0.8` + ZXing `3.5.4` and embedded `BeVietnamPro` TTF fonts (extractable Vietnamese diacritics, `"Ứng viên"` blank-name fallback, explicit `[Đã xác thực]` vs `[Tự khai]` badges, and lossless QR encoding `${app.frontend-url}/p/{publicToken}`).
- **Public QR page (`GET /api/v1/public/profiles/{publicToken}`)**: Enforces `HS-05` Two-Key Door (`is_public = true AND visibility = 'PUBLIC'`), returning `200 {publicVisible: false}` with zero PII/skills/internships when private/pending/rejected/withdrawn, and verified skills + IOC internships only when public (no self-declared skills, `email`, or `phone`).
- **Preserved `UT-01` boundary**: Does **not** implement `CvPort` or modify `recruitment/*`; `RecruitmentCvPortConfig` keeps the `503 CV_SERVICE_UNAVAILABLE` placeholder until Phase 2 integration.

### 1.2. Merge, Hardening & Review Follow-ups Addressed

- **Merge Conflict Resolution (`origin/develop` `d333f0c`, Spring Boot `4.2.0` / Flyway `12.11.0`)**: Reconciled `UU` conflicts across `backend/pom.xml` (retaining PDFBox `3.0.8`, ZXing `3.5.4`, and `spring-boot-configuration-processor`), `AiGovernanceIntegrationTest`, `DefaultProfileIntegrationTest`, `ProfileSeparationIntegrationTest`, `OpenApiCoverageIntegrationTest`, `SecurityHardeningIntegrationTest`, and `e2e/tier1-features/test_openapi_docs.test.mjs`, plus updated migration counts across `CompanyMigrationIntegrationTest`, `InternshipMigrationIntegrationTest`, `RecruitmentMigrationIntegrationTest`, `SelfAssessmentMigrationIntegrationTest`, and `ProfileVisibilityIntegrationTest` (`target("49")`/`target("50")`).
- **Flyway Renumbering (`V37/V38 -> V51/V52`)**: Kept all existing `develop` migrations (`V1..V34`, `V47..V50`) untouched and renumbered HS-04 scripts to **`V51__candidate_cv_hs04.sql`** (`19` prod total) and **`V52__dev_candidate_cv_seed.sql`** (`34` dev total) so `outOfOrder=false` upgrades cleanly (`CvMigrationIntegrationTest`, SQLFluff `0` errors). Replaced whole-table seed guard in `V52` with per-`public_token` `WHERE NOT EXISTS` guards and `setval` sequence alignment.
- **Backend & IDE Hygiene**: Removed `@Repository` from `CvRepository`, added lightweight `findUserIdByPublicToken` projection for `PublicProfileService.byToken`, reused `CandidateProfile` in `CvContentAssembler`, verified injectable `Clock`, added `@ApiResponse(429)` on `PublicProfileController`, resolved dynamic user IDs in `CvControllerIntegrationTest`, fixed **`DEFECT #1`** (`UpdateProfileRequest.publicProfile` `boolean -> Boolean` so Jackson 3 accepts `PUT /api/v1/profiles/me` payloads omitting the deprecated `publicProfile` field, plus BE & E2E regression tests), and achieved `0` JDT.LS / SpringBoot.LS diagnostics.
- **Frontend Direction A, Budgets & Accessibility**: Consolidated `cv.css` and `publicProfile.css` into `frontend/src/main.tsx` (CSS `31,673 B <= 31,744 B` gzip; Entry JS `90,013 B <= 105 kB` gzip; `149/149` contrast pairs; `0` missing `--rj-*` tokens; `0` raw colors; `0` `window.confirm`/`alert`); replaced `.rj-dialog` delete modal with focus trap/restoration, `inFlightRef` guard, `AbortController`, uncheck-last-item `included = false` edge fix, `"Đã xác thực"` & `"Tự khai"` preview tags, inline rename via `PUT /api/v1/cvs/{id}`, save-then-download PDF flow, native `arrow-up`/`arrow-down` icons, `"Ứng viên"` fallback in `PublicProfilePage`, and Gate 2 follow-ups (`cv.css` `1.75rem`, `MyCvsPage.tsx` `catalogState`, `isItemChecked`, `.trim()` + 2 regression tests).
- **E2E & Docs**: Updated `test_openapi_docs.test.mjs` (`83` paths / `97` ops + `4/4` `public-jobs`), added `e2e/tier1-features/test_cv_builder.test.mjs` (`TC-T1-HS04-01..05`), updated `docs/01-architecture-overview.md`, `agent-config/rules/10-testing-strategy.md` (+ mirrors), `e2e/README.md`, and `docs/hs04/*`.

### 1.3. How to Run Locally & Sample Accounts

Start a clean Docker Compose stack with `--env-file .env.example`:

- **Windows PowerShell**:

  ```powershell
  $env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
  docker compose -p rikkei-jobs --env-file .env.example down -v
  docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
  ```

- **Sample accounts (`V52__dev_candidate_cv_seed.sql`)**: Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (`DEV_SEED_PASSWORD`; zero plaintext passwords in PR prose).
  - `candidate1@rikkeijobs.test` (`PRIVATE`): 2 seeded CVs (`CV Java Backend`, `CV Frontend ReactJS`) -> **CV của tôi** (`/candidate/cvs`).
  - `candidate2@rikkeijobs.test` (`PUBLIC`): 1 seeded CV (`CV ReactJS công khai`, `/p/hs04-dev-cand2-react-token-03`).

### 1.4. OpenAPI & Verification Summary

- **OpenAPI (`dev` profile only)**: **`83` paths / `97` operations** on `/api/api-docs` + **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (`9` candidate operations `/api/v1/cvs*` + `1` public operation `/api/v1/public/profiles/{publicToken}`).
- **Backend**: `133` classes, **`1,668` tests PASS** (`mvnw clean test`), Spotless `591` files clean, SpotBugs `0`, SQLFluff `0`, JDT.LS + SpringBoot.LS `0` errors/warnings.
- **Frontend**: `75` files, **`936` tests PASS** (Vitest x3 + default `npm test`), Prettier clean, ESLint/TypeScript `0`, CSS `31,673 B` gzip (`<= 31,744 B`), JS `90,013 B` gzip (`<= 105 kB`), contrast `149/149` PASS.
- **Fresh Docker E2E (`:00`)**: **`35` suites, `384` test cases, `2,892` assertions (`17,285` lines) in `52.38s`** (`< 55s`) ALL PASS (`test_cv_builder.test.mjs`: `5` cases, `98` assertions, `636` lines).
- **Sync & Doc Linters**: `sync-agent-config.mjs`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell` all PASS.
- **Built-in `/browser` (Batch 1 + Batch 2 + Targeted Re-test `DEFECT #1`)**: **PASS (HOST-VERIFIED)** — `0` `console.error`, `0` `pageerror`, `0` HTTP `429`/`>= 500`/`400`; `PUT /api/v1/profiles/me` -> `200`, CV Preview reflects updated headline immediately, `GET /api/v1/cvs/1/pdf` -> `200` `application/pdf` (`38,912 B -> 39,320 B`), `/p/{publicToken}` (`PUBLIC` & `PRIVATE`) verified, and Light & Dark themes clean across `1280x900` and `375x900`.

---

## Part 2: Tiếng Việt (Tóm Tắt PR)

### 2.1. Tổng Quan & Các Điểm Đã Xử Lý

- **Dựng CV không nhân bản dữ liệu (`cvs`, `cv_sections`)**: CV chỉ lưu danh sách mục và `item_ids` đã chọn (`[]` = toàn bộ mục khi `included = true`); `CvContentAssembler` ghép từ bảng sống kết hợp `CandidateInternshipProvider` (đảo ngược phụ thuộc một chiều từ `internship`), phản ánh ngay mọi thay đổi hồ sơ ở bản xem trước và PDF kế tiếp.
- **Giới hạn 5 CV nguyên tử & Cô lập IDOR**: `CandidateCvLockService` khóa `pg_advisory_xact_lock` theo ứng viên chống race condition khi tạo đồng thời (`409 CV_LIMIT_REACHED`); ID CV của người khác trả `404 NOT_FOUND`; vai trò khác trả `403 FORBIDDEN`.
- **Xuất PDF mẫu Rikkei + QR & Trang công khai Hai Chìa Khóa**: PDFBox `3.0.8` + ZXing `3.5.4` nhúng font `BeVietnamPro`, dự phòng `"Ứng viên"` khi tên trống, phân biệt rõ `[Đã xác thực]` và `[Tự khai]`; endpoint công khai `/api/v1/public/profiles/{publicToken}` tuân thủ `HS-05` (`is_public = true AND visibility = 'PUBLIC'`), trả `publicVisible = false` không lộ dữ liệu khi hồ sơ chưa công khai.
- **Đổi số Flyway `V37/V38 -> V51/V52` & Bảo toàn `UT-01`**: Không sửa migration của `develop` (`V1..V50`); nâng tổng migration lên **`19` prod / `34` dev** (`outOfOrder=false` nâng cấp sạch); giữ nguyên placeholder `CvPort` (`503 CV_SERVICE_UNAVAILABLE`) trong `recruitment`.
- **Frontend Direction A & Kiểm chứng**: Hợp nhất CSS vào `main.tsx` (`31,673 B` gzip `<= 31,744 B`, JS `90,013 B` gzip `<= 105 kB`, `149/149` tương phản, `0` missing `--rj-*` tokens, `0` raw colors, `0` `window.confirm`/`alert`), dùng `.rj-dialog`, `inFlightRef`, `AbortController`, sửa edge case bỏ chọn item cuối (`included = false`), đổi tên CV trực tiếp, lưu trước khi tải PDF, cùng 4 điểm Gate 2 (`cv.css` `1.75rem`, `MyCvsPage.tsx` `catalogState`, `isItemChecked`, `.trim()` + 2 regression tests).
- **Kết quả đo thực tế (ALL PASS)**: Backend `1,668` tests (`133` classes: `CvControllerIntegrationTest` `12`, `CandidateProfileHs02Test` `13`, kèm fix **`DEFECT #1`** `UpdateProfileRequest.publicProfile` `boolean -> Boolean` cho Jackson 3 + regression test BE/E2E); Frontend `936` tests (`75` files) PASS; E2E Docker `:00` `35` suites / `384` cases / `2,892` assertions (`17,285` lines; `test_cv_builder.test.mjs`: `5` cases, `98` asserts, `636` lines) trong `52.38s` ALL PASS; OpenAPI `83` paths / `97` operations + `4/4` `public-jobs`; Built-in `/browser` **PASS (HOST-VERIFIED)** (`0` `console.error`/`pageerror`, `0` HTTP `429`/`>=500`/`400`, `PUT /api/v1/profiles/me` -> `200`, Xem trước CV hiện tiêu đề mới, `GET /api/v1/cvs/1/pdf` -> `200 application/pdf` `38,912 B -> 39,320 B`, Light & Dark `1280x900` & `375x900` sạch).
