# PR Description — `[DN-06]` T0231EE: Điểm khớp ứng viên với JD theo kỹ năng (API)

**Proposed PR Title (copy verbatim)**:

```text
[DN-06] T0231EE: Điểm khớp ứng viên với JD theo kỹ năng (API)
```

- **Task Code**: `T0231EE` (`DN-06` — Điểm khớp ứng viên với JD theo kỹ năng (API))
- **Branch**: `feature/t0231ee-dn06-match-score` -> `develop` (uncommitted)
- **Canonical Formula Spec**: [`docs/matching.md`](../matching.md)

---

## 1. Tóm tắt thay đổi

Triển khai hoàn chỉnh phân hệ **DN-06 (`T0231EE`)** theo đúng chuẩn công thức `70/30` và giao diện Direction A (`0 B` CSS mới):

- **Tài liệu công thức chuẩn ([`docs/matching.md`](../matching.md))**: Quy ước công thức `70/30` dùng `verified_score`, làm tròn `HALF_UP`, xử lý không có kỹ năng ưu tiên (`100 * TB bắt buộc`), ngưỡng `belowMinimum` (`< 50%` `min_score`), cơ chế bộ nhớ đệm + vô hiệu hóa đồng bộ, và `4` ví dụ tính tay khớp 1:1 với kết quả API.
- **Database (`V77__match_scores.sql`)**: Tạo bảng `match_scores(job_id, user_id, score, detail JSONB, stale, computed_at)` thuộc module `recruitment` (`PK(job_id, user_id)`, không khóa ngoại chéo module theo Rule 14, có partial index cho `stale = FALSE`).
- **Backend APIs & Bộ nhớ đệm**:
  - `MatchScoreFormula`: cài đặt thuần khiết công thức `70/30` (bỏ qua điểm tự khai `SELF`, xử lý `minScore = 0`, tách biệt khỏi `MatchScoreCalculator` `2.0/1.0` của `UT-02`/`UT-04` và `AI-01`).
  - `JobMatchService` + `JobMatchPublicService` + `JobMatchTxService`: đọc hit cache `@Transactional(readOnly = true)`, miss/stale lấy khóa tư vấn PostgreSQL theo thứ tự (`0x4D534A42`, `0x4D535553`) qua `MatchScoreLockHelper` và ghi nguyên tử `ON CONFLICT DO UPDATE`.
  - `MatchScoreInvalidationListener`: tự động đánh dấu `stale = TRUE` đồng bộ trong cùng giao dịch khi JD đổi kỹ năng (`JobSkillsChangedEvent` trong `HrJobManagementServiceImpl.replaceSkillsInDb`) hoặc `skill_scores` của ứng viên đổi (`CandidateSkillsChangedEvent` trong `SkillRecomputeService` & `ScoreAdjustmentService`).
  - `GET /api/v1/jobs/{id}/match/me` (`CANDIDATE`, kiểm tra `JobQueryService.getOpenPublicJob`: `APPROVED`, còn hạn, công ty không bị khóa -> `404` nếu không hợp lệ) và `GET /api/v1/jobs/{id}/match/{userId}` (`HR` sở hữu JD + quyền riêng tư `HS-05` `isProfilePublic || existsByJobIdAndUserId`, hoặc `STAFF`; `id`/`userId <= 0 -> 400`).
  - OpenAPI: **`130` paths / `149` operations** (và **`4/4`** `public-jobs`).
- **Frontend (`Direction A`, `0 B` CSS mới)**:
  - `MatchScoreCard.tsx` (`frontend/src/shared/components/MatchScoreCard.tsx`) & `jobMatch.ts` (`frontend/src/shared/api/jobMatch.ts`): vòng tròn `%` SVG inline, biểu ngữ `belowMinimum`, thẻ kỹ năng đạt màu xanh (`met`), thẻ kỹ năng thiếu màu đỏ (`"Thiếu X điểm"`).
  - Tích hợp tại cột chính của `PublicJobDetailPage.tsx` (`/jobs/:jobId` — chỉ gọi khi `CANDIDATE` đã đăng nhập), `JobDetailPanel.tsx` (`/candidate/jobs/:jobId`), và `ApplicationDetailPage.tsx` (`/hr/applications/:id` & `/staff/applications/:id`, giữ nguyên `MatchScoreBadge` ở inspector rail).

---

## 2. Cách chạy & Dữ liệu mẫu

```powershell
# Khởi chạy Docker Compose đầy đủ
docker compose --env-file .env.example up -d --build --wait

# Chạy toàn bộ gate kiểm tra chất lượng
.\check.ps1
./check.sh
```

- Giao diện Web: `http://127.0.0.1:3000`
- Swagger UI: `http://127.0.0.1:3000/api/docs`
- **Tài khoản mẫu (`dev` profile)**: Tham chiếu [`README.md` mục Default Sample Accounts](../../README.md#-default-sample-accounts-dev-profile) (không nhúng mật khẩu vào PR):
  - `candidate1@rikkeijobs.test` (`userId = 1`) khớp với `V12 Job #1` (`JAVA 75`, `SPRING_BOOT 70`, `SQL 60` bắt buộc; `REST_API 70`, `DOCKER 60` ưu tiên).
  - `hr1@rikkeijobs.test` (Công ty 1, sở hữu `Job #1`) và `staff1@rikkeijobs.test` (`STAFF`).

---

## 3. Tóm tắt 4 ví dụ tính tay khớp 1:1 kết quả API (chi tiết tại [`docs/matching.md`](../matching.md))

1. **Ví dụ 1 (`candidate1` + `V12 Job #1`)**: `JAVA 80/75` (`1.0`), `SPRING_BOOT 80/70` (`1.0`), `SQL 80/60` (`1.0`) -> TB bắt buộc = `1.0`; `REST_API 75/70` (`1.0`), `DOCKER 0/60` (`0.0`) -> TB ưu tiên = `0.5` (`COMMUNICATION=70` tự khai bị bỏ qua). Kết quả: `70*1.0 + 30*0.5` = **`85%`**, `belowMinimum = false`, `missing = [DOCKER (thiếu 60)]`.
2. **Ví dụ 2 (Kỹ năng bắt buộc `< 50%` `minScore`)**: Required `[JAVA 80, SPRING_BOOT 80]`, Preferred `[GIT 50]`; ứng viên `[JAVA 30, SPRING_BOOT 60, GIT 50]` + tự khai `SQL 90` (bỏ qua). `JAVA` = `30/80 = 0.375` (`30*2 < 80` -> **`belowMinimum = true`**), `SPRING_BOOT` = `0.75`, `GIT` = `1.0` -> `70*0.5625 + 30*1.0 = 69.375` -> **`69%`**.
3. **Ví dụ 3 (Không có kỹ năng ưu tiên + biên đúng `50%`)**: Required `[JAVA 80, SQL 60]`, Preferred `[]`; ứng viên `[JAVA 40, SQL 60]`. `40*2 = 80` không `< 80` -> `belowMinimum = false`; `100 * (0.5 + 1.0)/2` = **`75%`**.
4. **Ví dụ 4 (Chỉ có kỹ năng tự khai / `0` verified)**: `score = 0%`, `belowMinimum = true`, `met = []`, toàn bộ kỹ năng JD nằm trong `missing`.

---

## 4. Thay đổi test hiện có

1. **`17` file test kiểm tra Flyway migration (`backend/src/test/java/com/rikkei/jobs/...`) & `AiGovernanceIntegrationTest.java` (dòng `505`, `525`, `559`)**:
   - Lý do: Bổ sung `V77__match_scores.sql` (`31 -> 32` migration production, `57 -> 58` migration dev, mã phiên bản `"77"`) và 2 endpoint mới của `DN-06` (`128 -> 130` OpenAPI paths).
2. **`backend/src/test/java/com/rikkei/jobs/security/OpenApiCoverageIntegrationTest.java` (dòng `948-967`)**:
   - Lý do: Kiểm tra 2 endpoint `/api/v1/jobs/{id}/match/me`, `/api/v1/jobs/{id}/match/{userId}`, hai schema `JobMatchResponse` / `JobMatchSkillItemDto`, và cập nhật tổng OpenAPI từ `128/147` lên **`130` paths / `149` operations** (`public-jobs` giữ nguyên `4/4`).
3. **`backend/src/test/java/com/rikkei/jobs/common/security/RoutePolicyRegistryTest.java` (dòng `628-649`)**:
   - Lý do: Khẳng định thứ tự đăng ký `/api/v1/jobs/{id}/match/me` (`CANDIDATE`) trước `/api/v1/jobs/{id}/match/{userId}` (`HR`, `STAFF`).
4. **`frontend/src/features/recruitment/__tests__/ApplicationDetailPage.test.tsx` (`136, 3503`), `OfferWorkflowUT07.test.tsx` (`5, 122`), `JobDetailPanel.test.tsx` (`94, 184`), `PublicJobsPages.test.tsx` (`180, 524, 561, 869`)**:
   - Lý do: Stub `jobMatchApi.getCandidateJobMatch` / `jobMatchApi.getMyJobMatch` trong các test hiện có của màn hình tích hợp `<MatchScoreCard />` để tránh gọi mạng thật chưa mock, giữ `0 act()` warnings và bổ sung kiểm chứng gọi đúng role (`CANDIDATE`) / fallback lỗi cục bộ.

---

## 5. Kết quả kiểm chứng & Trạng thái `/browser` (`PASS CÓ ĐIỀU KIỆN`)

- [x] **Final Gate 1**: `.\check.ps1` (**`26/26`** `17m0s`), `./check.sh` (**`26/26`** `16m38s`, `346` docs), Maven **`2,030/2,030`** (`SpotBugs 0/0`, `Spotless 820`, `javac 645/175`), Real LSP **`42/42` `0/0`** (`0` rác Eclipse), Vitest x3 **`95/95` files / `1,094/1,094` tests** (`0 act()`), CSS **`31,692 B` Node / `31,557 B` GNU** (`0 B` CSS mới), Entry JS **`91,616 B` / `91,444 B`**, Contrast **`149/149`**, Fresh Docker E2E **`49/49` suites** (`474` cases, `4,539` asserts, `85.63s`, `mock/data.json` `0` diff, `0/0/0 rikkei*`), OpenAPI **`130/149`** + **`4/4`** `public-jobs`.
- [x] **Final Gate 2 (`Reviewer` `2f331c29` + `Challenger` `d171bccc`)**: **`0` defects**.
- [x] **Host `/browser` Batch 1 (`a3ef1a22`) — PASS 100%**: `/jobs/1` ẩn danh không rò rỉ/không lỗi; `candidate1` `85%`, `4` đạt, thiếu `DOCKER` (`-60`); `candidate2` `belowMinimum` & bỏ qua `SELF`-only `COMMUNICATION = 0`; `staff1` `/staff/applications/3` hiển thị `<MatchScoreCard>` sạch; đổi `JAVA min_score 60 -> 100` vô hiệu hóa cache ngay (`100 -> 95`).
- [x] **Host `/browser` Batch 2 (`d6c18ce2`) — PASS Có Điều Kiện (Option A)**: `<MatchScoreCard>` sạch trên ma trận Light/Dark (`0` tràn ngang/chồng lấn), `/jobs/1` `8/8` PASS, luồng HR & STAFF PASS, Swagger UI `/api/docs` **`130/149` + `4/4`**.

### Pre-existing issues phát hiện khi kiểm thử, chuyển NT-11

Xác nhận qua `git diff origin/develop` rằng `DN-06` **không sửa markup/CSS phần đầu trang** của `JobDetailPanel.tsx` và `ApplicationDetailPage.tsx`; hai lỗi bố cục sẵn có dưới đây đã được chuyển vào `NT-11_BACKLOG.md`:

1. `/candidate/jobs/:id` (`JobDetailPanel`) tại `375x900` (Light & Dark): `<h1>` co hẹp trong khi nút `"Ứng tuyển"` và `"Phân tích so với JD này"` chồng lên vùng tiêu đề.
2. `/staff/applications/:id` & `/hr/applications/:id` (`ApplicationDetailPage`) tại `1024x900` (Light & Dark): `<h1>` bị bóp còn `27.6px` bề rộng và cụm stepper ở giữa bị chật.
