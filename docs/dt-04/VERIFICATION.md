# DT-04 (T023D6F) Verification Evidence

- **Branch**: `feature/T023D6F-staff-upskilling-monitoring` (from local `develop` `85e8101`)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status**: **ALL GATES PASS** — `./check.sh` **26/26 PASS** (final run, Docker stack stopped so the mock gate port 9000 was free).

---

## 1. Backend & Flyway (V84/V85)

- **Migrations**:
  - `V84__staff_upskilling_indexes.sql` (prod): composite indexes `idx_candidate_profiles_class_course (class_code, course_name)` and `idx_enrollments_status_user (status, user_id)`. Single-column predecessors from V53/V57 remain untouched.
  - `V85__dev_staff_upskilling_seed.sql` (dev): target position 1 cho candidate1 (không enrollment, giữ invariant DT-02), enrollment SQL `IN_PROGRESS` + Git `ENROLLED` cho candidate3, Java `IN_PROGRESS` cho candidate2 (Docker `COMPLETED` có từ V60). `ON CONFLICT DO NOTHING` + `setval`.
- **Inventory updates**: because V84/V85 move the totals (prod 35 -> 36, dev 63 -> 65, OpenAPI 150/171 -> 154/175), every predecessor migration-inventory assertion was updated in the same change (17 test files), following the established pattern of DT-02/DT-03.
- **Full Maven suite**: `2084` tests **PASS** (`Failures: 0, Errors: 0, Skipped: 0`), including the new `StaffUpskillingIntegrationTest` (`8` tests: list shape, class filter returns exactly users 1 and 3, status/skill filters, summary counts + top-5 against a controlled fixture, 1-based pagination, XLSX content matches filters, HR/CANDIDATE 403 + anonymous 401, learning-path detail 200/404).
- **Spotless / SpotBugs**: PASS inside `./check.sh` (gates 26/26).

## 2. Frontend

- New STAFF screen `/staff/upskilling` on shared Direction A primitives (`.rj-kpi-ribbon`, `.rj-docked-panel*`, `.rj-data-table`, `ListSkeleton`, `ErrorState` with retry, `EmptyState` with reset action, `Pagination`, focus-trapped `StaffUpskillingPathDialog` with `useScrollLock` + Escape restore). Zero emoji, zero raw color literals (Check 9 PASS).
- `StaffUpskillingPage.test.tsx`: **5/5 PASS** (data state, class filter + dialog, empty state, error/retry, export blob download). Learning + identity suites: **92/92 PASS**. Full Vitest/ESLint/TypeScript/Production Build gates PASS inside `./check.sh`.
- Route SSOT updated: 53 protected routes (`/staff/upskilling` STAFF-only) in `roleUtils.test.ts` + STAFF menu entry in `SharedAppLayout.test.tsx`.

## 3. Live Docker verification (HOST-VERIFIED)

- Fresh stack: `docker compose -p rikkei-jobs --env-file .env.example down -v` then `up -d --build --wait` (all 5 services healthy).
- Sequential E2E on the fresh stack (same order as `e2e/run-all.mjs`, concurrency 1): `test_learning_enrollment` **5/5**, `test_learning_path` **6/6**, `test_staff_upskilling` **6/6**, `test_openapi_docs` **6/6** (154 paths / 175 operations on `:8080` and `:3000`).
- CI run on PR #57 initially failed exactly one case, `TC-T1-DG03-01`: it asserts overall competency `(null, null)` without a DT-01 target, but V85 seeds a saved target for candidate1. The DG-03 suite now establishes that precondition itself (`DELETE FROM candidate_targets WHERE user_id = 1` at TC start; its later PUT and `after()` restore are unchanged) and passes 6/6 locally.
- Screenshots captured with Playwright against `http://localhost:3000` (login `staff1@rikkeijobs.test`, menu "Đào tạo bổ sung"), `0` console errors / page errors:
  - `docs/images/dt04-staff-upskilling.png` — KPI ribbon (3/2/1/4), top missing skills chart, filter toolbar, cohort table.
  - `docs/images/dt04-staff-upskilling-dialog.png` — row drill-down learning path (candidate2, step DONE 100%).
- Note on seed truth: on the current dev seed only candidate1 has a saved target and still misses 2 skills (`CLEAN_CODE`, `DOCKER`), so the chart shows 2 bars; the top-5 ordering/limit logic is proven by `StaffUpskillingIntegrationTest` with a controlled fixture (both targeted candidates missing all 7 requirements).

## 4. Known environmental caveat

- The mock gate in `./check.sh` spawns its own server on port 9000. If the Docker mock container is running, the gate tests the container instance instead and can fail on stale in-memory enrollments. With the stack stopped (or on a free port) the suite passes 8/8; the final 26/26 run was taken with the stack stopped. No `mock/` files were changed by DT-04.

## 5. Acceptance checklist

| Criterion | Evidence |
|---|---|
| Lọc theo lớp ra đúng ứng viên của lớp đó | Backend test `staffFiltersByClassCode` (users 1 và 3 cho KS25-CNTT1); E2E TC-T1-DT04-01 |
| Top kỹ năng thiếu khớp dữ liệu seed | Backend test `staffSummaryMatchesSeed` (fixture kiểm soát); E2E TC-T1-DT04-02 (cấu trúc + sort) |
| File Excel khớp bảng đang lọc | Backend test `staffExportMatchesFilters` (đọc lại sharedStrings của XLSX); E2E TC-T1-DT04-03 |
| HR hoặc CANDIDATE gọi API → 403 | Backend test `staffUpskillingRbac`; E2E TC-T1-DT04-04 |
| PR vào develop có cách chạy, dữ liệu mẫu, ảnh màn hình; OpenAPI cập nhật endpoint mới | `README.md` (cách chạy + bảng dữ liệu mẫu), `docs/images/dt04-*.png`, OpenAPI 154/175 |
