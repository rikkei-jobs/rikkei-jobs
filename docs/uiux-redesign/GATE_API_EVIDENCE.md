# Bằng chứng Cổng Kiểm định GATE API — Public Job Search Backend (Round A2 Phase B)

- **Nhánh Git**: `feature/uiux-compact-scale` (HEAD `816a7d0`)
- **Hợp đồng tham chiếu**: `docs/uiux-redesign/API_CONTRACT_A2.md`
- **Tổng hợp bởi**: `teamwork_worker_f3_recruit_docs` (tổng hợp trung thực từ 4 báo cáo Phase B: `worker_b_backend`, `reviewer_b_gate`, `challenger_b_gate`, `auditor_b_gate`)
- **Trạng thái cổng GATE API**: **PASS (ĐỦ ĐIỀU KIỆN)**

---

## 1. Bảng Tổng hợp Phán quyết GATE API (4 Vai trò Độc lập)

| Vai trò Kiểm định | Agent | Phán quyết | Phạm vi Xác minh Trực tiếp |
|---|---|---|---|
| **Backend Implementer** | `worker_b_backend` | **HOÀN TẤT** | TDD Pha Red -> triển khai `PublicJob*` & `PublicRateLimit*`, `spotless:check`, `spotbugs:check`, `clean test`, Postgres 18.6 live HTTP |
| **Forensic Auditor** | `auditor_b_gate` | **CLEAN** | Check 1 (logic thật, 0 facade/hardcode), Check 2 (tách biệt rate limiter), Check 3 (`FORBIDDEN_HITS=0`, `find -H` 0 artifact, `114` XML khớp `1515/1515`) |
| **Gate Reviewer** | `reviewer_b_gate` | **APPROVE** | Chạy lại độc lập `mvnw spotless:check spotbugs:check clean test` (`1515/1515`), review 4 điều kiện GATE A2 & 3 ghi nhận đối kháng |
| **Stack Challenger** | `challenger_b_gate` | **CONFIRM** | Chạy live Docker Compose (`postgres:18.6-alpine` + `nginx/1.30.6` `:3000`), Test A (`172.28.0.7`), Test B (Nginx + `/auth/login`), 38 payload JSON |

---

## 2. Kết quả Biên dịch, Phân tích tĩnh & Bộ Kiểm thử Maven

Chạy độc lập tại `D:\GitHub\Rikkei\rikkei-jobs\backend` với JDK 25 (Eclipse Adoptium):

```text
Command: .\mvnw.cmd spotless:check spotbugs:check clean test
[INFO] --- spotless:3.11.0:check (default-cli) @ rikkei-jobs-backend ---
[INFO] Spotless.Java is keeping 492 files clean - 0 needs changes to be clean
[INFO] --- spotbugs:4.10.5.0:check (default-cli) @ rikkei-jobs-backend ---
[INFO] BugInstance size is 0
[INFO] Error size is 0
[INFO] No errors/warnings found
[INFO] Compiling 375 source files with javac [debug parameters release 25] to target\classes
[INFO] Compiling 117 source files with javac [debug parameters release 25] to target\test-classes
[INFO] Results:
[INFO] Tests run: 1515, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
```

- **Số tệp Surefire `backend/target/surefire-reports/TEST-*.xml`**: **`114`** tệp (vượt mốc baseline `> 109`).
- **Tổng số test**: **`1515`** bài kiểm thử (vượt mốc baseline `> 1488`, tăng `+27` test trong `+5` tệp mới và `+2` test bổ sung trong các bộ hiện có), `0` failures, `0` errors, `0` skipped.
- **Chi tiết các suite kiểm thử GATE API**:
  - `PublicRateLimiterTest`: `6/6` PASS (`MutableClock`, CIDR/IPv4/IPv6, `X-Real-IP` đơn trị, bỏ qua `X-Forwarded-For`, giới hạn `MAX_BUCKETS = 10_000`)
  - `PublicRateLimitIntegrationTest`: `2/2` PASS (proxy tin cậy `172.28.0.0/16`, `429 RATE_LIMITED` + `Retry-After`, cô lập bucket `POST /api/v1/auth/login`)
  - `PublicJobSearchNormalizerTest`: `7/7` PASS (ánh xạ 134 ký tự tiếng Việt `đ`/`Đ` -> `d`, `NFC`, escape `!`, `%`, `_`, whitelist `sort`, `skillCode`)
  - `PublicJobServiceTest`: `4/4` PASS (phân trang `1 <= size <= 50`, loại `LOCKED`, kiểm tra lệch tên công ty)
  - `PublicJobControllerIntegrationTest`: `6/6` PASS (PostgreSQL 18.6 Testcontainers, Anti-N+1 `<= 5` câu SQL O(1), quét đệ quy JSON `0` trường nhạy cảm)
  - `RoutePolicyRegistryTest`: `10/10` PASS (`/api/v1/public/jobs/facets` đứng nghiêm ngặt trước `/{jobId}`, bảo toàn `GET /api/v1/jobs/{jobId}`)
  - `RbacPermissionMatrixIntegrationTest`: `205/205` PASS, `OpenApiCoverageIntegrationTest`: `3/3` PASS (`55` paths, `59` operations), `AiGovernanceIntegrationTest`: `17/17` PASS

---

## 3. Ví dụ HTTP Request & Response Thực tế cho 3 Endpoint Công khai

Thu trực tiếp trên PostgreSQL `18.6-alpine` + Nginx `1.30.6` (`http://127.0.0.1:3000/api/v1/public/...`):

### 3.1. `GET /api/v1/public/jobs?q=ky%20su&size=2` (Tìm kiếm tiếng Việt không dấu)

```http
GET /api/v1/public/jobs?q=ky%20su&size=2 HTTP/1.1
Host: 127.0.0.1:3000
```

```http
HTTP/1.1 200 OK
Content-Type: application/json
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
```

```json
{
  "items": [
    {
      "id": 1,
      "title": "Kỹ sư Lập trình Java Backend (Junior/Middle)",
      "companyId": 1,
      "companyName": "Rikkeisoft",
      "companyLogoUrl": null,
      "location": "Hà Nội",
      "salaryRange": "15 - 25 triệu",
      "deadline": "2027-12-31T16:59:59Z",
      "createdAt": "2026-12-01T14:42:36.933579Z",
      "requiredSkills": [
        { "skillCode": "JAVA", "skillName": "Lập trình Java", "requiredLevel": 75, "mandatory": true },
        { "skillCode": "SPRING_BOOT", "skillName": "Framework Spring Boot", "requiredLevel": 70, "mandatory": true },
        { "skillCode": "SQL", "skillName": "Cơ sở dữ liệu & SQL", "requiredLevel": 60, "mandatory": true },
        { "skillCode": "REST_API", "skillName": "Thiết kế API RESTful", "requiredLevel": 70, "mandatory": false },
        { "skillCode": "DOCKER", "skillName": "Đóng gói ứng dụng Docker", "requiredLevel": 60, "mandatory": false }
      ]
    }
  ],
  "page": 1,
  "size": 2,
  "totalItems": 1,
  "totalPages": 1
}
```

### 3.2. `GET /api/v1/public/jobs/facets`

```http
GET /api/v1/public/jobs/facets HTTP/1.1
Host: 127.0.0.1:3000
```

```http
HTTP/1.1 200 OK
Content-Type: application/json
```

```json
{
  "totalOpenJobs": 10,
  "closingSoonCount": 0,
  "locations": [
    { "location": "Hà Nội", "jobCount": 5 },
    { "location": "TP. Hồ Chí Minh", "jobCount": 3 },
    { "location": "Đà Nẵng", "jobCount": 2 }
  ],
  "skills": [
    { "skillCode": "JAVA", "skillName": "Lập trình Java", "skillGroup": "PROGRAMMING", "jobCount": 7 },
    { "skillCode": "SQL", "skillName": "Cơ sở dữ liệu & SQL", "skillGroup": "BACKEND", "jobCount": 6 },
    { "skillCode": "GIT", "skillName": "Quản lý phiên bản Git", "skillGroup": "DEVOPS", "jobCount": 3 },
    { "skillCode": "REACTJS", "skillName": "Thư viện ReactJS", "skillGroup": "FRONTEND", "jobCount": 3 },
    { "skillCode": "REST_API", "skillName": "Thiết kế API RESTful", "skillGroup": "BACKEND", "jobCount": 3 },
    { "skillCode": "SPRING_BOOT", "skillName": "Framework Spring Boot", "skillGroup": "BACKEND", "jobCount": 3 }
  ]
}
```

Ghi chú: Danh sách đầy đủ trả toàn bộ 17 mã kỹ năng đang gắn với 10 JD mở.

### 3.3. `GET /api/v1/public/jobs/1` (Ẩn `company` & `companyLogoUrl` khi lệch tên công ty)

```http
GET /api/v1/public/jobs/1 HTTP/1.1
Host: 127.0.0.1:3000
```

```http
HTTP/1.1 200 OK
Content-Type: application/json
```

```json
{
  "id": 1,
  "title": "Kỹ sư Lập trình Java Backend (Junior/Middle)",
  "companyId": 1,
  "companyName": "Rikkeisoft",
  "companyLogoUrl": null,
  "location": "Hà Nội",
  "salaryRange": "15 - 25 triệu",
  "deadline": "2027-12-31T16:59:59Z",
  "createdAt": "2026-12-01T14:42:36.933579Z",
  "description": "Tham gia phát triển hệ thống Enterprise quy mô lớn bằng Java 25 & Spring Boot.",
  "requiredSkills": [
    { "skillCode": "JAVA", "skillName": "Lập trình Java", "requiredLevel": 75, "mandatory": true },
    { "skillCode": "SPRING_BOOT", "skillName": "Framework Spring Boot", "requiredLevel": 70, "mandatory": true },
    { "skillCode": "SQL", "skillName": "Cơ sở dữ liệu & SQL", "requiredLevel": 60, "mandatory": true },
    { "skillCode": "REST_API", "skillName": "Thiết kế API RESTful", "requiredLevel": 70, "mandatory": false },
    { "skillCode": "DOCKER", "skillName": "Đóng gói ứng dụng Docker", "requiredLevel": 60, "mandatory": false }
  ],
  "company": null,
  "relatedJobs": [
    {
      "id": 10,
      "title": "Software Engineer (Agile Team)",
      "companyId": 5,
      "companyName": "NashTech Vietnam",
      "companyLogoUrl": null,
      "location": "TP. Hồ Chí Minh",
      "salaryRange": "15 - 24 triệu",
      "deadline": "2027-12-31T16:59:59Z",
      "createdAt": "2026-12-01T14:42:36.933579Z"
    }
  ]
}
```

- Với `companyId = 1` ở seed `V12` (`'Rikkeisoft'`) lệch tên với bản ghi `companies` id=1 (`'Công ty Cổ phần Công nghệ Nam Phương'`), dịch vụ chuẩn hóa `NFC + trim + equalsIgnoreCase` ẩn `company: null` và `companyLogoUrl: null`, đồng thời trả đầy đủ khi tên khớp và công ty ở trạng thái `ACTIVE`.
- Với `jobId = 3` (`VTI Group`, chưa có hàng `companies` id=3), API vẫn trả `200 OK` bình thường với `company: null`.

---

## 4. Bằng chứng Bảo mật Âm tính, Tìm kiếm Tiếng Việt & Rate Limiter Docker Compose

### 4.1. Kiểm thử Âm tính & Quét đệ quy 38 Payload JSON (`challenger_b_gate`)

- **5 trường hợp `404 NOT_FOUND` giống hệt từng byte** (`{"code":"NOT_FOUND","message":"Không tìm thấy JD đang tuyển dụng"}`):
  - `GET /api/v1/public/jobs/11` (`DRAFT`)
  - `GET /api/v1/public/jobs/12` (`EXPIRED`)
  - `GET /api/v1/public/jobs/999999` (không tồn tại)
  - `GET /api/v1/public/jobs/0`
  - `GET /api/v1/public/jobs/-1`
- **Kiểm tra đầu vào `400 VALIDATION_ERROR`**:
  - `size=51`, `size=0`, `page=0`, `sort=title`, `q > 120` ký tự, `location > 120` ký tự, `skillCode=HACK`, `> 10` mã `skillCode`, `/api/v1/public/jobs/abc`.
- **Chống SQL Injection & Escape ký tự LIKE**:
  - `?q=' OR 1=1 --`, `?q=%25`, `?q=_`, `?q=!` -> `200 OK` với `totalItems = 0`.
- **Khóa phương thức & bảo toàn route xác thực cũ**:
  - `POST`, `PUT`, `DELETE`, `PATCH /api/v1/public/jobs` -> `405 METHOD_NOT_ALLOWED`.
  - `GET /api/v1/jobs/1` (ẩn danh, route cũ giữ nguyên) -> `401 UNAUTHORIZED`.
- **Quét đệ quy khóa cấm trên 38 payload JSON thực tế**: `0` khóa nhạy cảm (`taxCode`, `createdBy`, `logoPublicId`, `version`, `email`, PII, AI/application fields).
- **Tìm kiếm tiếng Việt không dấu không cần migration/extension**:
  - `q=ky%20su`, `q=K%E1%BB%B8%20S%C6%AF`, `q=Ky\u0303%20su\u031b` (NFD) -> đều trả `totalItems = 1` (ID `1`).

### 4.2. Kiểm chứng Thực nghiệm Trusted Proxy & Chống giả mạo `X-Forwarded-For`

Chạy Docker Compose với `APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true` và `APP_SECURITY_RATE_LIMIT_TRUSTED_PROXIES=172.28.0.0/16`:

- **Test A (Container `172.28.0.7` trong mạng `172.28.0.0/16` gọi trực tiếp `http://backend:8080`, `epochWindow=29935617`)**:
  - 120 request liên tiếp với `X-Real-IP=203.0.113.10` & `X-Forwarded-For=198.51.100.1` -> 120x `200 OK`.
  - Request #121 giữ `X-Real-IP=203.0.113.10` nhưng giả mạo `X-Forwarded-For=198.51.100.99` -> **`429 RATE_LIMITED`** (`Retry-After: 58`, `{"code":"RATE_LIMITED","message":"Bạn gửi quá nhiều yêu cầu, vui lòng thử lại sau"}`).
  - Client IP khác `X-Real-IP=203.0.113.20` -> **`200 OK`** (bucket độc lập).
  - Giá trị đa trị có dấu phẩy `X-Real-IP='203.0.113.10, 203.0.113.99'` -> **`200 OK`** (từ chối header đa trị, rơi về `remoteAddr` hợp lệ).
  - Request #122 với `X-Real-IP=203.0.113.10` -> vẫn bị chặn **`429 RATE_LIMITED`**.
  - `SUMMARY_TEST_A: failures=0`.
- **Test B (Qua Nginx `:3000` + Tách biệt `POST /api/v1/auth/login`, `epochWindow=29935618`)**:
  - 120 request qua `http://127.0.0.1:3000/api/v1/public/jobs` dù xoay vòng `X-Forwarded-For` & `X-Real-IP` giả mạo -> 120x `200 OK`.
  - Request #121 qua Nginx -> **`429 RATE_LIMITED`** (`Retry-After: 58`).
  - Ngay sau `429` của public API, gọi `POST /api/v1/auth/login` -> 20 lần đầu trả **`401 UNAUTHORIZED`** (không bị ảnh hưởng bởi public bucket), lần thứ 21 trả **`429 RATE_LIMITED`** (`Retry-After: 56`).
  - `SUMMARY_TEST_B: failures=0`.
  - Dọn dẹp sạch qua `docker compose down -v`.

---

## 5. Ghi nhận Đối kháng từ Gate Reviewer (`reviewer_b_gate`)

3 điểm tinh chỉnh mức Medium/Low đã được ghi nhận (không chặn GATE API và không mở rộng phạm vi sửa backend trong Phase F):

1. **`[Medium]` `PublicRateLimitInterceptor.java:28`**: Interceptor hiện kiểm tra `"GET".equalsIgnoreCase(request.getMethod())`, trong khi `RoutePolicyRegistry` cấu hình `methodScoped = false`, khiến yêu cầu HTTP `HEAD /api/v1/public/jobs` đi qua `@GetMapping` nhưng không trừ quota rate limit. Khuyến nghị bổ sung đếm cả `HEAD` ở lần bảo trì backend kế tiếp.
2. **`[Low]` `JobRepository.java:100` & `PublicJobService.java:172`**: Khi JD có `location == null`, `findRelatedPublicJobs` truyền `:hasLocation = false, :location = null` vào biểu thức `LOWER(:location)` (nhánh `:hasLocation = true` đoản mạch trước và Hibernate suy kiểu `VARCHAR`, rủi ro thấp).
3. **`[Low]` `PublicJobController.java:67`**: Với truy vấn `?skillCode=,`, `StringToCollectionConverter` của Spring MVC chuyển thành danh sách rỗng (`200 OK` không lọc), trong khi mã không hợp lệ (`HACK`) hoặc `> 10` mã vẫn trả `400 VALIDATION_ERROR`.

---

## 6. Tóm tắt Diff Phạm vi Phase B (`9` Tệp Sửa, `16` Tệp Mới)

- **Tệp chỉnh sửa (`9` tệp, trong đó `7` tệp backend/test + `2` tài liệu cổng + `PHASE0_ACK.md`)**:
  - `backend/src/main/java/com/rikkei/jobs/common/security/RoutePolicyRegistry.java` (`+23`)
  - `backend/src/main/java/com/rikkei/jobs/company/repository/JobRepository.java` (`79 +-`)
  - `backend/src/main/resources/application.yml` (`+7`)
  - `backend/src/test/java/com/rikkei/jobs/ai/AiGovernanceIntegrationTest.java` (`3 +-`, `52 -> 55` paths)
  - `backend/src/test/java/com/rikkei/jobs/common/security/RoutePolicyRegistryTest.java` (`+41`)
  - `backend/src/test/java/com/rikkei/jobs/security/OpenApiCoverageIntegrationTest.java` (`+32`)
  - `backend/src/test/java/com/rikkei/jobs/security/RbacPermissionMatrixIntegrationTest.java` (`+22`)
  - `docs/conventions.md`, `docs/nt02/permission-matrix.md`, `docs/uiux-redesign/PHASE0_ACK.md`
- **Tệp tạo mới (`16` tệp backend/test)**:
  - `common/security`: `PublicRateLimitProperties.java`, `PublicRateLimiter.java`, `PublicRateLimitInterceptor.java`, `PublicRateLimitWebConfig.java`
  - `company`: `PublicCompanySummaryDto.java`, `PublicJobSummaryDto.java`, `PublicJobDetailDto.java`, `PublicJobFacetsDto.java`, `PublicJobSearchNormalizer.java`, `PublicJobService.java`, `PublicJobController.java`
  - `test`: `PublicRateLimiterTest.java`, `PublicRateLimitIntegrationTest.java`, `PublicJobSearchNormalizerTest.java`, `PublicJobServiceTest.java`, `PublicJobControllerIntegrationTest.java`
- **Tính toàn vẹn phạm vi**: `0` chỉnh sửa ở `identity/**`, `assessment/**`, `recruitment/**`, `db/migration/**`, `docker-compose.yml`, `nginx*`, `pom.xml`, `mock/**`, `e2e/**`.
