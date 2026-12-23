# NT-12 (T023019) Verification Evidence

- **Branch**: `feature/T023019-admin-governance` (stacked on `feature/T023D6F-staff-upskilling-monitoring`, PR #57)
- **Stack**: Java 25, Spring Boot `4.2.0`, Flyway `12.11.0`, PostgreSQL `18.6-alpine`, React `19.3.1`, Vite `8.3.7`, Vitest `5.1.0`
- **Status**: **ALL GATES PASS** — `./check.sh` **26/26 PASS** (final run with Docker stack stopped so the mock gate port 9000 was free).

---

## 1. Backend & Flyway (V86/V87)

- **Migrations**:
  - `V86__admin_governance.sql` (prod): `skills.active`, `change_logs`, `data_reports` with status check constraint and indexes. Scalar references only (no cross-module FKs).
  - `V87__dev_admin_governance_seed.sql` (dev): one sample OPEN data report for candidate1 (idempotent insert).
- **Inventory updates**: totals moved again (prod 36 -> 37, dev 65 -> 67, OpenAPI 154/175 -> 166/194); predecessor migration-inventory assertions updated in the same change.
- **Full Maven suite**: `2092` tests **PASS** (`Failures: 0, Errors: 0`), including new `AdminGovernanceIntegrationTest` (`8` tests: skill create/catalogue visibility/duplicate 409, evidenced-skill deactivate-only with data intact, unused hard-delete, weights total!=100 rejection, template CRUD, reason-required edits + change-log old/new values, data-report lifecycle, RBAC 403/401).
- **SpotBugs/Spotless**: PASS inside `./check.sh` (an initial `NP_NULL_ON_SOME_PATH` on the two admin edit services was fixed with explicit null guards and service-level Vietnamese validation messages, matching the repo pattern).

## 2. Frontend

- ADMIN page `/admin/governance` with 5 tabs (Kỹ năng, Trọng số, Mẫu phiếu, Báo sai, Lịch sử thay đổi) on shared Direction A primitives; all four async states per tab (skeleton / error+retry / empty / data). Weights tab shows live total and blocks invalid saves client-side (backend also enforces).
- Candidate side: "Báo dữ liệu sai" button per evidence in `SkillItem` (own profile only), `DataReportDialog` submit flow, and "Báo cáo của tôi" section showing resolutions.
- Tests: `AdminGovernancePage` 4/4, `DataReportDialog` 2/2, updated SSOT (54 protected routes, ADMIN menu) — full Vitest suite **1133 tests PASS**; ESLint/typecheck/build PASS inside `./check.sh`.

## 3. Live Docker verification (HOST-VERIFIED)

- Fresh stack (`down -v` + `up -d --build --wait`), sequential E2E (concurrency 1, run-all order): DG-03 composite **6/6**, DT-02 enrollment **5/5**, DT-03 learning path **6/6**, DT-04 staff upskilling **6/6**, NT-12 admin governance **8/8** (twice consecutively), OpenAPI **6/6** (166 paths / 194 operations).
- Screenshots via Playwright on Docker `:3000` (`0` console/page errors): `docs/images/nt12-admin-governance.png` (skills tab), `docs/images/nt12-candidate-report.png` (candidate report dialog over the evidence list).

## 4. Known environmental caveats (pre-existing, unchanged by NT-12)

- The mock gate in `./check.sh` spawns its own server on port 9000; if the Docker mock container occupies it, the gate can test the wrong instance. Final 26/26 run was taken with the stack stopped.
- DG-03 E2E `TC-T1-DG03-01` assumed candidate1 has no saved target. V85 (DT-04) seeds one, so the test now deletes the target at its start to establish its own precondition (fix carried on the DT-04 branch, PR #57, already green in CI).

## 5. Acceptance checklist

| Criterion | Evidence |
|---|---|
| Thêm kỹ năng mới → xuất hiện ở form JD và hồ sơ | Backend test (public catalogue `GET /skills` contains new skill; JD/profile forms share that catalogue); E2E TC-T1-NT12-01 |
| Lưu trọng số tổng khác 100 → báo lỗi | Backend test `scoreWeightsTotalMustBe100`; E2E TC-T1-NT12-03; FE inline total error |
| Sửa bằng chứng không nhập lý do → bị chặn; có lý do → change_logs ghi giá trị cũ/mới | Backend test `adminEditsRequireReasonAndLog`; E2E TC-T1-NT12-05 |
| Ứng viên báo sai → admin thấy; xử lý xong ứng viên thấy kết quả | Backend test `dataReportLifecycle`; E2E TC-T1-NT12-06 |
| Tắt kỹ năng đã có bằng chứng → dữ liệu cũ còn nguyên | Backend test `evidencedSkillDeactivateOnly` (evidence count unchanged, catalogue hides skill); E2E TC-T1-NT12-02 |
| Token không phải ADMIN gọi /admin/* → 403 | Backend test `adminEndpointsRbac`; E2E TC-T1-NT12-07 |
| PR vào develop có cách chạy, dữ liệu mẫu, ảnh màn hình; OpenAPI cập nhật | `README.md`, `docs/images/nt12-*.png`, OpenAPI 166/194 |
