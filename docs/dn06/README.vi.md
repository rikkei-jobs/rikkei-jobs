# DN-06 (T0231EE) — Điểm khớp ứng viên với JD theo kỹ năng

> **Phiên bản tiếng Anh**: [`README.md`](./README.md) · **Công thức chuẩn**: [`../matching.md`](../matching.md)

**DN-06 (`T0231EE`)** triển khai bộ tính điểm khớp kỹ năng đã xác thực theo công thức `70/30`, bảng bộ nhớ đệm `match_scores` kèm vô hiệu hóa đồng bộ, các API cho ứng viên/HR/STAFF, và thành phần giao diện dùng chung `<MatchScoreCard />` theo chuẩn Direction A (`0 B` CSS mới).

---

## 1. Kiến trúc & Phạm vi

### 1.1 Cơ sở dữ liệu (`Flyway V77`)

- `backend/src/main/resources/db/migration/V77__match_scores.sql`:
  - Tạo bảng `match_scores(job_id, user_id, score, detail JSONB, stale, computed_at)` thuộc module `recruitment` với khóa chính `PRIMARY KEY (job_id, user_id)`, dùng scalar ID theo Rule 14, ràng buộc `chk_match_scores_score CHECK (score BETWEEN 0 AND 100)`, và hai chỉ mục từng phần `idx_match_scores_user_stale`, `idx_match_scores_job_stale` (`WHERE stale = FALSE`).
  - Tổng số migration sau `V77`: **`32` migration production** và **`58` migration dev**.

### 1.2 Backend APIs, Bộ nhớ đệm & Bảo mật (`Spring Boot`)

- **Công thức & Service dùng chung**:
  - `MatchScoreFormula` (công thức `70/30` chỉ dùng `verified_score`, fallback `100 * TB(bắt buộc)` khi không có kỹ năng ưu tiên, cờ `belowMinimum` kiểm tra `< 50%` ngưỡng tối thiểu). Xem [`../matching.md`](../matching.md) để tra cứu toàn bộ trường hợp biên và 4 ví dụ tính tay.
  - `JobMatchPublicService.getOrComputeMatch(Long jobId, Long userId)` cho các module hạ nguồn (`DN-03`, `DN-04`, v.v.).
  - `JobMatchTxService` + `MatchScoreLockHelper` (khóa tư vấn PostgreSQL `0x4D534A42` / `0x4D535553`) + `MatchScoreInvalidationListener` (`JobSkillsChangedEvent`, `CandidateSkillsChangedEvent`).
- **REST Endpoints (`JobMatchController`)**:
  1. **`GET /api/v1/jobs/{id}/match/me`** (`ROLE_CANDIDATE`):
     - Kiểm tra qua `JobQueryService.getOpenPublicJob(jobId)` (`APPROVED`, còn hạn, và `company.status <> LOCKED`), trả về `404 NOT_FOUND` nếu JD không tồn tại, chưa duyệt, hết hạn hoặc doanh nghiệp bị khóa.
     - Trả về `400 VALIDATION_ERROR` khi `id <= 0`.
  2. **`GET /api/v1/jobs/{id}/match/{userId}`** (`ROLE_HR`, `ROLE_STAFF`):
     - Với `HR`: bắt buộc JD thuộc `principal.getCompanyId()`, `userId` phải là `CANDIDATE`, và thỏa quy tắc riêng tư **HS-05** (`isProfilePublic || applicationRepository.existsByJobIdAndUserId(id, userId)`), nếu không trả về `404 NOT_FOUND`.
     - Với `STAFF`: xác minh JD tồn tại và `userId` là `CANDIDATE`.
     - Trả về `400 VALIDATION_ERROR` khi `id <= 0` hoặc `userId <= 0`.
- **Phân quyền Route & OpenAPI**:
  - `RoutePolicyRegistry` đăng ký `/api/v1/jobs/{id}/match/me` trước `/api/v1/jobs/{id}/match/{userId}`.
  - OpenAPI `/api/api-docs`: **`130` paths / `149` operations**; `/api/api-docs/public-jobs`: **`4/4`**.

### 1.3 Giao diện Frontend (`Direction A`, `0 B` CSS mới)

- **API & Component dùng chung**:
  - `frontend/src/shared/api/jobMatch.ts` (`getMyJobMatch`, `getCandidateJobMatch`, kiểu `JobMatchResponse` & `JobMatchSkillItem`; tương ứng với OpenAPI `JobMatchResponse` & `JobMatchSkillItemDto`).
  - `frontend/src/shared/components/MatchScoreCard.tsx`: vòng tròn `%` bằng SVG inline dùng biến `--rj-*`, biểu ngữ cảnh báo `belowMinimum` (`.rj-alert-warning`), thẻ kỹ năng đạt màu xanh (`met`), thẻ kỹ năng thiếu màu đỏ (`"Thiếu {gap} điểm ({candidateScore}/{minScore})"`), cùng trạng thái tải (`ListSkeleton`), lỗi (`ErrorState`), và JD chưa cấu hình kỹ năng (`"JD này chưa cấu hình kỹ năng yêu cầu."`).
- **Tích hợp trên các màn hình (cột chính, `0 B` CSS mới)**:
  - `PublicJobDetailPage.tsx` (`/jobs/:jobId`): chỉ gọi `/match/me` khi đã đăng nhập với vai trò `CANDIDATE`.
  - `JobDetailPanel.tsx` (`/candidate/jobs/:jobId`): gọi song song không chặn dữ liệu JD và hiển thị lỗi cục bộ nếu thất bại.
  - `ApplicationDetailPage.tsx` (`/hr/applications/:id`, `/staff/applications/:id`): hiển thị `<MatchScoreCard headingLevel={2} />` tại cột chính `.rec-detail-primary` (`"Phân tích khớp kỹ năng JD (70/30)"`) đồng thời giữ `<MatchScoreBadge />` ở thanh inspector rail.

---

## 2. Hướng dẫn chạy & Dữ liệu mẫu

```powershell
# Khởi chạy stack đầy đủ
docker compose --env-file .env.example up -d --build --wait

# Chạy kiểm thử công thức & API Backend
mvn -f backend/pom.xml test -Dtest=MatchScoreFormulaTest,JobMatchServiceTest,JobMatchControllerIntegrationTest

# Chạy kiểm thử Frontend & build
npm --prefix frontend test -- --run
npm --prefix frontend run build
```

- **Tài khoản mẫu**: Xem [Tài khoản mẫu mặc định (`dev` profile)](../../README.md#-default-sample-accounts-dev-profile) (không lưu mật khẩu dạng plain text trong tài liệu).
  - `candidate1@rikkeijobs.test` (`userId = 1`) với `V12 Job #1` (`JAVA 75`, `SPRING_BOOT 70`, `SQL 60` bắt buộc; `REST_API 70`, `DOCKER 60` ưu tiên) -> **`85%`**, `belowMinimum = false`, đạt `4` kỹ năng (`JAVA`, `SPRING_BOOT`, `SQL`, `REST_API`), thiếu `1` kỹ năng (`DOCKER`, thiếu `60` điểm).
  - `hr1@rikkeijobs.test` (Công ty 1, sở hữu `Job #1`) / `staff1@rikkeijobs.test` (`STAFF`) -> xem `GET /api/v1/jobs/1/match/1` và màn hình `/hr/applications/:id`.

---

## 3. Trạng thái kiểm chứng

Xem [`VERIFICATION.md`](./VERIFICATION.md) để tra cứu kết quả Final Gate 1 (`.\check.ps1` `26/26`, `./check.sh` `26/26`, Maven `2,030/2,030`, Real LSP `42/42` `0/0`, Vitest `95/95` x3, CSS `31,692 B` Node / `31,557 B` GNU, Docker E2E `49/49`), Final Gate 2 (`0` defects), và kiểm thử `/browser` trên host (`PASS CÓ ĐIỀU KIỆN`, chuyển 2 lỗi header sẵn có sang `NT-11`).
