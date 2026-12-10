# Pull Request: DT-02 — Gợi Ý Môn, Khoá Học Bổ Sung Trên LMS, Ghi Danh, Theo Dõi (T023D34)

## 1. Tổng Quan

Task DT-02 bổ sung luồng đào tạo bổ sung dựa trên kết quả phân tích khoảng thiếu hụt của DT-01:
gợi ý khoá học LMS cho từng kỹ năng còn thiếu, ghi danh, theo dõi tiến độ từ LMS, và khi khoá học
hoàn thành thì ghi nhận minh chứng năng lực đã xác thực theo điểm khoá học rồi tính lại điểm kỹ năng.

Phạm vi đã triển khai đầy đủ ba lớp:

- DB: hai bảng mới `skill_course_mappings`, `enrollments`; seed dev 10 ánh xạ kỹ năng → khoá học và
  10 ánh xạ hoàn thành khoá học → kỹ năng cho pipeline minh chứng.
- BE: bốn API dưới `/api/v1/me` (gợi ý khoá học, danh sách ghi danh, ghi danh, cập nhật tiến độ),
  client gọi mock `POST /lms/enrollments` và `GET /lms/enrollments/{lmsUserId}`, job làm mới tiến độ
  hằng ngày, OpenAPI cập nhật.
- FE: màn "Khoá học" gom khoá học theo kỹ năng còn thiếu, nút Ghi danh, trạng thái Đã ghi danh /
  Đang học x% / Hoàn thành, nút "Cập nhật tiến độ".

Khoá học hoàn thành được ghi thành `external_records` (`source=LMS`, `source_code=lmsCourseId`,
điểm raw 0-10), sau đó `SkillRecomputeService` ánh xạ sang kỹ năng qua `skill_mappings` (V42) với
hệ số chuẩn hoá ×10 (9.2 → 92) — đúng pipeline minh chứng HS-01/NT-05, không sinh nhánh dữ liệu mới.

## 2. Thiết Kế Cơ Sở Dữ Liệu

Migration schema: `backend/src/main/resources/db/migration/V41__learning_course_enrollments.sql`.
Migration seed dev: `backend/src/main/resources/db/migration-dev/V42__dev_learning_enrollment_seed.sql`.

| Bảng | Cột chính | Ghi chú |
| --- | --- | --- |
| `skill_course_mappings` | `skill_id`, `lms_course_id`, `course_name`, `lesson_hint`, `level_from`, `level_to` | Unique theo cặp skill/course; dải bậc `level_from..level_to` dùng để lọc theo trình độ hiện tại |
| `enrollments` | `user_id`, `lms_course_id`, `skill_id`, `status`, `progress`, `score`, `enrolled_at`, `completed_at`, `updated_at`, `version` | Unique `(user_id, lms_course_id)`; `status` ∈ ENROLLED/IN_PROGRESS/COMPLETED; `progress` 0-100; `version` cho optimistic locking |

Quy ước giữ nguyên: không có khoá ngoại xuyên module; `user_id`, `skill_id`, `lms_course_id` là
scalar; DDL idempotent; seed dev dùng `ON CONFLICT DO NOTHING` và `setval`.

Seed dev (V42) ánh xạ các khoá học trong `mock/data.json`:

| Kỹ năng | Khoá học | Bậc phù hợp |
| --- | --- | --- |
| DOCKER, LINUX | `LMS-C-DOCKER-01` (Docker căn bản) | BASIC – INTERMEDIATE |
| JAVA, OOP | `LMS-C-JAVA-02` (Java nâng cao) | INTERMEDIATE – EXPERT |
| SQL | `LMS-C-SQL-01` (SQL thực hành) | BASIC – INTERMEDIATE |
| SPRING_BOOT, REST_API | `LMS-C-SPRING-01` (Spring Boot từ cơ bản) | BASIC – INTERMEDIATE |
| REACTJS, JAVASCRIPT | `LMS-C-REACT-01` (ReactJS cơ bản) | BASIC – INTERMEDIATE |
| GIT | `LMS-C-GIT-01` (Git cho người mới) | BASIC – INTERMEDIATE |

## 3. API Mới

Tất cả endpoint yêu cầu JWT Bearer, vai trò `CANDIDATE`, đi qua `MustChangePasswordFilter`, và có
route policy bắt buộc trong `RoutePolicyRegistry`.

| Method | Path | Mô tả | Mã thành công | Mã lỗi |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/me/course-suggestions` | Khoá học gợi ý theo từng kỹ năng còn thiếu của mục tiêu đã lưu | 200 | 401, 403 |
| GET | `/api/v1/me/enrollments` | Danh sách khoá học đã ghi danh, mới nhất trước | 200 | 401, 403 |
| POST | `/api/v1/me/enrollments` | Ghi danh một khoá học thuộc kỹ năng còn thiếu | 201 | 400 VALIDATION_ERROR, 401, 403, 409 ALREADY_ENROLLED, 503 EXTERNAL_UNAVAILABLE |
| POST | `/api/v1/me/enrollments/refresh` | Đồng bộ tiến độ/điểm từ LMS, ghi minh chứng khi hoàn thành | 200 | 401, 403, 503 EXTERNAL_UNAVAILABLE |

Quy tắc nghiệp vụ:

- Gợi ý lấy đúng các kỹ năng còn thiếu từ DT-01 (`GapAnalysisCalculator` trên mục tiêu đã lưu), chỉ
  giữ khoá học có dải `level_from..level_to` bao trùm bậc hiện tại (BASIC/INTERMEDIATE/ADVANCED/EXPERT).
- Ghi danh kiểm tra khoá học thuộc `skill_course_mappings` của kỹ năng đã chọn; trùng cục bộ trả 409
  trước khi gọi LMS; gọi LMS trước khi ghi DB nên LMS lỗi thì không lưu gì; mock trả 409 được ánh xạ
  thành 409 `ALREADY_ENROLLED`.
- Cập nhật tiến độ: `progress` đơn điệu không giảm, `status` chuyển COMPLETED một lần, `completed_at`
  đánh dấu một lần, không hạ cấp khoá đã hoàn thành. Khoá hoàn thành có điểm được ghi minh chứng
  (`external_records` LMS, điểm raw) rồi `recomputeSkills`, phản hồi kèm `skillDeltas` (điểm trước/sau).
- Job `EnrollmentRefreshJob` chạy hằng ngày (cron cấu hình `app.learning.*`), khoá advisory PostgreSQL
  riêng, phân trang theo các ứng viên còn khoá chưa hoàn thành.

## 4. Dữ Liệu Mẫu Và Kết Quả Mong Đợi

Với candidate1 và mục tiêu Java Backend Fresher (DT-01 readiness 71%, thiếu DOCKER 60 và
CLEAN_CODE 60):

| Kịch bản | Kết quả mong đợi |
| --- | --- |
| `GET /me/course-suggestions` | Nhóm DOCKER với khoá `LMS-C-DOCKER-01`; CLEAN_CODE không có ánh xạ nên không hiện |
| Ghi danh `LMS-C-DOCKER-01` | 201 ENROLLED, progress 0 |
| Ghi danh lại cùng khoá | 409 `ALREADY_ENROLLED`, không có thêm bản ghi |
| Mock đặt `progress=100, score=9.2, status=COMPLETED` rồi `POST /me/enrollments/refresh` | 200, `completed=1`; DOCKER 0 → 92; readiness 71 → 86; gap DOCKER biến mất khỏi gợi ý |
| Mock lỗi khi ghi danh | 503 `EXTERNAL_UNAVAILABLE`, `enrollments` không đổi |

## 5. Hướng Dẫn Chạy

### 5.1. Chạy toàn bộ bằng Docker Compose

```bash
cp .env.example .env
docker compose up -d --build --wait
```

- Frontend: `http://127.0.0.1:3000`
- Swagger UI: `http://127.0.0.1:8080/swagger-ui.html`
- OpenAPI JSON: `http://127.0.0.1:8080/api-docs`

Đăng nhập `candidate1@rikkeijobs.test` / `Test@123`, mở `http://127.0.0.1:3000/candidate/learning`.

### 5.2. Gọi API bằng cURL (minh hoạ luồng hoàn thành)

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8080/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"candidate1@rikkeijobs.test","password":"Test@123"}' \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["accessToken"])')

curl -s -X PUT http://127.0.0.1:8080/api/v1/me/target \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"positionId":1}'
curl -s http://127.0.0.1:8080/api/v1/me/course-suggestions -H "Authorization: Bearer $TOKEN"
curl -s -X POST http://127.0.0.1:8080/api/v1/me/enrollments \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"lmsCourseId":"LMS-C-DOCKER-01","skillId":9}'

# Giả lập LMS báo hoàn thành khoá học (điểm raw 9.2)
curl -s -X PATCH http://127.0.0.1:9000/mock/enrollments \
  -H 'Content-Type: application/json' \
  -d '{"lmsUserId":"lms-sv-001","courseId":"LMS-C-DOCKER-01","progress":100,"score":9.2,"status":"COMPLETED"}'

curl -s -X POST http://127.0.0.1:8080/api/v1/me/enrollments/refresh -H "Authorization: Bearer $TOKEN"
curl -s http://127.0.0.1:8080/api/v1/me/gap-analysis -H "Authorization: Bearer $TOKEN"
```

Lưu ý khi dùng lại database dev cũ: tạo lại volume để Flyway không lệch checksum; database mới chạy
tới V42.

## 6. Ảnh Chụp Màn Hình

Các ảnh dưới đây chụp từ stack Docker Compose thật (`docker compose up -d --build --wait`),
đăng nhập `candidate1@rikkeijobs.test` trên `http://127.0.0.1:3000`.

### 1. Trước khi ghi danh — Lộ trình readiness 71%, DOCKER còn thiếu 60 điểm**

![Gap analysis trước khi ghi danh](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T023D34-lms-course-enrollment/docs/images/dt-02-gap-before.png)

### 2. Gợi ý khoá học theo kỹ năng còn thiếu (`/candidate/learning`)**

![Gợi ý khoá học](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T023D34-lms-course-enrollment/docs/images/dt-02-learning-suggestions.png)

### 3. Ghi danh thành công — trạng thái "Đã ghi danh"**

![Đã ghi danh](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T023D34-lms-course-enrollment/docs/images/dt-02-learning-enrolled.png)

### 4. SaaS LMS báo tiến độ 40% — trạng thái "Đang học 40%"**

![Đang học](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T023D34-lms-course-enrollment/docs/images/dt-02-learning-in-progress.png)

### 5. LMS báo hoàn thành điểm 9.2 — "Cập nhật tiến độ" ghi minh chứng và DOCKER rời khỏi gợi ý**

![Hoàn thành](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T023D34-lms-course-enrollment/docs/images/dt-02-learning-completed.png)

### 6. Lộ trình sau khi hoàn thành — readiness 71% → 86%, gap DOCKER biến mất**

![Gap analysis sau khi hoàn thành](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/T023D34-lms-course-enrollment/docs/images/dt-02-gap-after.png)

## 7. OpenAPI

Spec sinh từ annotation controller (không có file tĩnh). Bốn endpoint mới có đầy đủ `@Tag`
("Learning Enrollment"), `@Operation`, `@ApiResponse` cho mọi mã (200/201/400/401/403/409/503 theo
endpoint) và `@SecurityRequirement(name = "bearerAuth")`.

## 8. Kiểm Thử Và Bằng Chứng

### 8.1. Lệnh đã chạy

```bash
cd frontend
npm run typecheck
npm run lint
npm test
npm run build

cd ../backend
./mvnw spotless:check
./mvnw spotbugs:check
./mvnw test
```

### 8.2. Kết quả thực tế

| Gate | Kết quả |
| --- | --- |
| Frontend `npm run typecheck` | PASS (tsc --noEmit, không lỗi) |
| Frontend `npm run lint` | PASS (ESLint, không cảnh báo) |
| Frontend `npm test` | PASS — **695/695** test, 55 tệp |
| Frontend `npm run build` | PASS — Vite build 422ms |
| Backend `./mvnw spotless:check` | PASS — BUILD SUCCESS |
| Backend `./mvnw spotbugs:check` | PASS — `BugInstance size is 0`, BUILD SUCCESS |
| Backend `./mvnw test` | PASS — **Tests run: 1562, Failures: 0, Errors: 0, Skipped: 0**, BUILD SUCCESS (8:43 min) |
| E2E `node e2e/run-all.mjs` | PASS — **33/33 suite, 375 case, 2635 assert** trên stack Docker thật |

Test mới bổ sung:

- Backend unit: `LearningServiceTest` — 13 ca (lọc dải bậc, trùng 409, LMS 409 remap, LMS lỗi không lưu DB, đồng bộ tiến độ, hoàn thành ghi minh chứng + delta điểm, payload hỏng 400, ngữ nghĩa `applyProgress`).
- Backend tích hợp: `LearningControllerIntegrationTest` — 5 ca (Testcontainers PostgreSQL 18.6 dev profile, JWT thật, mock LMS): gợi ý theo mapping, trùng 409 chỉ một bản ghi, LMS lỗi 503 không lưu, hoàn thành → DOCKER 92 + readiness tăng, refresh rỗng.
- Frontend: `CourseSuggestionsSection.test.tsx` — 8 ca.
- E2E: `test_learning_enrollment.test.mjs` — 4 ca (TC-T1-DT02-01..04) trên stack Docker thật.
- Các suite cơ học cập nhật theo hợp đồng mới: `RbacEndpointPolicyCoverageIntegrationTest`, `OpenApiCoverageIntegrationTest`, `RbacPermissionMatrixIntegrationTest`, `test_openapi_docs.test.mjs` (70 path / 82 operation), `test_rbac_matrix_boundaries.test.mjs`.
