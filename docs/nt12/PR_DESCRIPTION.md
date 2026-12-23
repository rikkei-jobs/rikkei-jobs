# PR Description — `[NT-12]` T023019: Quản trị danh mục kỹ năng, trọng số, mẫu phiếu, nhật ký

**Proposed PR Title (copy verbatim)**:

```text
[NT-12] T023019: admin governance for skills, score weights, evaluation templates, data reports, and audit logs
```

- **Task Code**: `T023019` (`NT-12` — `[Nền tảng · NT-12] Quản trị: danh mục kỹ năng, trọng số, mẫu phiếu, nhật ký`)
- **PR**: `feature/T023019-admin-governance` -> `develop` (**stacked on #57 / DT-04**: this branch is built on `feature/T023D6F-staff-upskilling-monitoring`; merge #57 first, then this PR diff shrinks to NT-12 only)
- **Verification Status**: `./check.sh` **26/26 PASS**; Backend **`2092` tests PASS** (incl. new `AdminGovernanceIntegrationTest` 8/8); Frontend **1133 tests PASS**; Docker E2E sequential fresh **DG-03 6/6, DT-02 5/5, DT-03 6/6, DT-04 6/6, NT-12 8/8, OpenAPI 6/6**; OpenAPI **166 paths / 194 operations**
- **Detailed Guide**: [`docs/nt12/README.md`](README.md) | **Verification Evidence**: [`docs/nt12/VERIFICATION.md`](VERIFICATION.md)

---

## Part 1: English

### 1.1. Summary

ADMIN configures the platform without code changes; every data correction carries a reason and an audit trail:

- **Skills (`/admin/skills`)**: full CRUD over the HS-01 catalogue plus `active` flag (new `skills.active` column, V86). The public catalogue (`GET /skills`, shared by JD forms and profile pickers) lists only active skills, while `findByIds`/`findByCodes` still resolve inactive ones so historical evidences/scores render intact. Hard delete is refused with `409 SKILL_IN_USE` when the skill backs evidences or scores — ADMIN deactivates instead via `PATCH /{id}/active`.
- **Score weights (`/admin/score-weights`)**: GET/PUT over the DG-03 table. PUT requires exactly the four sources with a total of **100** (`400 VALIDATION_ERROR` otherwise) and recomputes composite scores for all candidates on a valid save.
- **Evaluation templates (`/admin/evaluation-templates`)**: CRUD with nested criteria over the DG-01 tables; update replaces the whole criteria list (flushed in two phases to respect the `(template_id, skill_id)` unique constraint).
- **Reason-bearing edits**: `PUT /admin/profiles/{userId}` and `PUT /admin/evidences/{id}` require a non-blank `reason` (service-level Vietnamese validation, matching repo error contract). Each actually-changed field writes one `change_logs` row with old/new values; evidence score changes recompute candidate skills. Query via `GET /admin/change-logs?entity=&from=&to=`.
- **Data reports**: candidates `POST /me/data-reports` against their **own** evidences only (foreign evidence -> `404`), list outcomes via `GET /me/data-reports`; ADMIN queues by status and resolves exactly once (`RESOLVED|REJECTED` + mandatory resolution, audited in `change_logs`). FE: "Báo dữ liệu sai" button per evidence on the candidate skills page plus a "Báo cáo của tôi" section.
- **RBAC**: all `/admin/*` endpoints are ADMIN-only (`RoutePolicyRegistry` section 20); non-admin tokens get `403 FORBIDDEN`, anonymous `401`.

### 1.2. How to Run Locally & Sample Data

```bash
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Log in as `admin1@rikkeijobs.test` (dev password per root `README.md`) -> **Quản trị hệ thống** (`/admin/governance`). V87 seeds one OPEN sample data report for candidate1 so the "Báo sai" queue is non-empty; candidate1 sees it under "Báo cáo của tôi" on `/candidate/skills`.

### 1.3. Screenshots

![Admin governance skills tab](../images/nt12-admin-governance.png)

![Candidate data report dialog](../images/nt12-candidate-report.png)

### 1.4. Acceptance Checklist

| LMS Acceptance Criterion | Verified Result |
|---|---|
| Thêm kỹ năng mới → xuất hiện ở form JD và hồ sơ | **PASS** — backend + E2E TC-T1-NT12-01 (public catalogue shared by JD/profile forms) |
| Lưu trọng số tổng khác 100 → báo lỗi | **PASS** — backend + E2E TC-T1-NT12-03 + FE live-total error |
| Sửa bằng chứng không nhập lý do → bị chặn; có lý do → change_logs ghi giá trị cũ/mới | **PASS** — backend + E2E TC-T1-NT12-05 |
| Ứng viên báo sai → admin thấy; xử lý xong ứng viên thấy kết quả | **PASS** — backend + E2E TC-T1-NT12-06 |
| Tắt kỹ năng đã có bằng chứng → dữ liệu cũ còn nguyên | **PASS** — backend `evidencedSkillDeactivateOnly` + E2E TC-T1-NT12-02 |
| Token không phải ADMIN gọi /admin/* → 403 | **PASS** — backend + E2E TC-T1-NT12-07 |
| PR vào develop: cách chạy, dữ liệu mẫu, ảnh màn hình; OpenAPI cập nhật | **PASS** — this body, `docs/nt12/README.md`, screenshots above, OpenAPI 166/194 |

---

## Part 2: Tiếng Việt (Tóm Tắt PR)

### 2.1. Tổng Quan

Trang **Quản trị hệ thống** (`/admin/governance`) gồm 5 tab: **Kỹ năng** (thêm/sửa/bật-tắt/xoá, kỹ năng đã có bằng chứng chỉ tắt được chứ không xoá cứng), **Trọng số** (4 nguồn LMS/EXAM/INTERNSHIP/MENTOR, tổng bắt buộc bằng 100), **Mẫu phiếu** (CRUD kèm tiêu chí), **Báo sai** (xử lý báo cáo của ứng viên) và **Lịch sử thay đổi** (nhật ký `change_logs` lọc theo đối tượng/thời gian). Ứng viên bấm **Báo dữ liệu sai** cạnh từng bằng chứng ở `/candidate/skills` và xem kết quả xử lý ở mục **Báo cáo của tôi**. Mọi sửa hồ sơ/bằng chứng đều bắt buộc nhập lý do và ghi giá trị cũ/mới vào `change_logs`.

### 2.2. Kiểm chứng đo được

- `./check.sh` **26/26 PASS**; backend **2092 tests PASS**; frontend **1133 tests PASS**.
- E2E tuần tự trên stack sạch: DG-03 6/6, DT-02 5/5, DT-03 6/6, DT-04 6/6, NT-12 8/8, OpenAPI 6/6 (166 paths / 194 operations).
- Ảnh màn hình chụp thật trên Docker `:3000`, 0 lỗi console. Lưu ý: nhánh này xếp chồng trên PR #57 (DT-04) — merge #57 trước.
