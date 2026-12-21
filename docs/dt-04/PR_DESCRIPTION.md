# PR Description — `[DT-04]` T023D6F: Cán bộ theo dõi đào tạo bổ sung theo lớp, khoá

**Proposed PR Title (copy verbatim)**:

```text
[DT-04] T023D6F: staff upskilling monitoring by class and course with summary, XLSX export, and learning-path drill-down
```

- **Task Code**: `T023D6F` (`DT-04` — `[Đào tạo bổ sung · DT-04] Cán bộ theo dõi đào tạo bổ sung theo lớp, khoá`)
- **PR**: `feature/T023D6F-staff-upskilling-monitoring` -> `develop`
- **Verification Status**: `./check.sh` **26/26 PASS**; Backend **`2084` tests PASS** (incl. new `StaffUpskillingIntegrationTest` 8/8); Frontend gates PASS (new `StaffUpskillingPage` 5/5, learning+identity 92/92); Docker E2E sequential fresh **DT-02 5/5, DT-03 6/6, DT-04 6/6, OpenAPI 6/6**; OpenAPI **154 paths / 175 operations**
- **Detailed Guide**: [`docs/dt-04/README.md`](README.md) | **Verification Evidence**: [`docs/dt-04/VERIFICATION.md`](VERIFICATION.md)

---

## Part 1: English

### 1.1. Summary

STAFF can now monitor supplementary training (DT-01 gap -> DT-02 enrollments -> DT-03 learning path) grouped by class/course:

- **List (`GET /api/v1/staff/upskilling`)**: 1-based paged cohort (`courseName`, `classCode`, enrollment `status`, missing-skill `skillId` filters). Each row carries DT-01 `target`, `missingSkills`, `readiness`, and DT-02 `enrollments` (course name resolved from `skill_course_mappings`). Gap snapshots are batch-fetched via the new `CandidatePublicService#getGapSnapshotsByUserIds` (one query for scores, one resolution per distinct target) and enrollments in one `findByUserIdIn` query — no N+1 across the module boundary.
- **Summary (`GET /staff/upskilling/summary`)**: total candidates, candidates currently studying, candidates with at least one completed course, total enrollments, and top-5 missing skills (count desc, `skillCode` asc tie-break).
- **Export (`GET /staff/upskilling/export`)**: same filters as the table (no pagination), rendered as a real `.xlsx` with Apache POI (new `poi-ooxml` dependency, same license family as the existing PDFBox CV export). One row per candidate; missing skills and enrollments joined per column.
- **Drill-down (`GET /staff/upskilling/{candidateId}/learning-path`)**: the candidate's DT-03 ACTIVE path (`404 NOT_FOUND` when none), needed because `/me/learning-path` is candidate-scoped.
- **RBAC**: all four endpoints are STAFF-only (`@PreAuthorize` + `RoutePolicyRegistry` section 19); HR/CANDIDATE receive `403 FORBIDDEN`, anonymous `401`.

### 1.2. Database

- `V84` (prod): `idx_candidate_profiles_class_course (class_code, course_name)`, `idx_enrollments_status_user (status, user_id)`.
- `V85` (dev seed): candidate1 target = `JAVA_BACKEND_FRESHER` with deliberately zero enrollments (preserves the V60/DT-02 invariant that DT-02 suites start empty); candidate3 SQL `IN_PROGRESS` + Git `ENROLLED` without target/path (preserves DT-03 404 behaviour); candidate2 Java `IN_PROGRESS` without target (preserves the DG-02 DEFAULT-position comparison). Predecessor migration-inventory assertions updated to the new totals (prod 36, dev 65, OpenAPI 154/175).

### 1.3. How to Run Locally & Sample Data

```bash
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Log in as `staff1@rikkeijobs.test` (dev password per root `README.md`, `DEV_SEED_PASSWORD`) -> menu **Đào tạo bổ sung** (`/staff/upskilling`). Sample cohort (V32 + V85): candidate1 `KS25-CNTT1/K25` target `JAVA_BACKEND_FRESHER` readiness 71% (missing `CLEAN_CODE`, `DOCKER`), candidate2 `KS25-CNTT2/K25` Java `IN_PROGRESS` 60% + Docker `COMPLETED` 92, candidate3 `KS25-CNTT1/K25` SQL `IN_PROGRESS` 45% + Git `ENROLLED`.

### 1.4. Screenshots

![Staff upskilling cohort screen](../images/dt04-staff-upskilling.png)

![Learning path drill-down dialog](../images/dt04-staff-upskilling-dialog.png)

Captured live on Docker `:3000` with Playwright (`0` console errors). On the current dev seed only candidate1 has a saved target and misses 2 skills, so the chart shows 2 bars; top-5 ordering is proven by the backend integration test fixture.

### 1.5. Acceptance Checklist

| LMS Acceptance Criterion | Verified Result |
|---|---|
| Lọc theo lớp ra đúng ứng viên của lớp đó | **PASS** — `StaffUpskillingIntegrationTest#staffFiltersByClassCode` + E2E TC-T1-DT04-01 |
| Top kỹ năng thiếu khớp dữ liệu seed | **PASS** — backend fixture test (top-5, count desc, code asc) + E2E TC-T1-DT04-02 |
| File Excel khớp với bảng đang lọc | **PASS** — backend test reads back XLSX shared strings; E2E TC-T1-DT04-03 |
| HR hoặc CANDIDATE gọi API → 403 | **PASS** — backend RBAC test + E2E TC-T1-DT04-04 |
| PR vào develop: cách chạy, dữ liệu mẫu, ảnh màn hình; OpenAPI cập nhật | **PASS** — this PR body, `docs/dt-04/README.md`, `docs/images/dt04-*.png`, OpenAPI 154/175 |

---

## Part 2: Tiếng Việt (Tóm Tắt PR)

### 2.1. Tổng Quan

Cán bộ (STAFF) theo dõi đào tạo bổ sung theo lớp (`KS25-CNTT1/2`) và khoá (`K25`): thẻ tổng số ứng viên/đang học/đã hoàn thành, biểu đồ cột top kỹ năng thiếu, bảng lọc theo lớp/khoá/trạng thái học/kỹ năng còn thiếu, bấm một dòng xem lộ trình DT-03 của ứng viên, nút **Xuất Excel** khớp đúng bộ lọc đang áp dụng. Bốn endpoint mới đều chỉ dành cho STAFF (HR/CANDIDATE nhận 403). `V84` thêm chỉ mục tổng hợp theo lớp/khoá, `V85` seed dữ liệu mẫu giữ nguyên các invariant của DT-02 (candidate1 không enrollment), DT-03 (candidate3 chưa có lộ trình) và DG-02 (candidate2 chưa có mục tiêu).

### 2.2. Kiểm chứng đo được

- `./check.sh` **26/26 PASS** (chạy khi Docker stack đã tắt để cổng mock 9000 trống; gate mock tự spawn server ở cổng 9000 nên sẽ fail nếu Docker mock đang chiếm cổng — lưu ý môi trường có từ trước, DT-04 không sửa file `mock/` nào).
- Backend **2084 tests PASS**, Frontend gates PASS, SQLFluff/Markdownlint/CSpell/contrast/agent-config PASS.
- E2E tuần tự trên stack sạch: DT-02 5/5, DT-03 6/6, DT-04 6/6, OpenAPI 6/6 (154 paths / 175 operations).
- Ảnh màn hình chụp thật trên Docker `:3000` (`docs/images/dt04-staff-upskilling.png`, `dt04-staff-upskilling-dialog.png`), 0 lỗi console.
