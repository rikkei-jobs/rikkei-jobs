# Rikkei Jobs — Shared Engineering Conventions

This document establishes the mandatory engineering standards, API design contracts, role definitions, mock integration guidelines, and skills catalogue for the **Rikkei Jobs** platform. All engineering team members must strictly comply with these conventions.

---

## 1. REST API Conventions

All application programming interfaces developed for Rikkei Jobs must adhere to the standardized REST specifications outlined below.

### 1.1 Base URI & Transport

- **Base URI Prefix**: All business endpoints MUST start with `/api/v1` (e.g., `https://api.rikkeijobs.vn/api/v1/...` or `http://localhost:8080/api/v1/...`).
- **Data Format**: Payload requests and responses must use `application/json; charset=utf-8`.
- **Security & Authentication Header**:
  - Client-to-Backend: Requests requiring user authentication MUST include the standard HTTP header:

    ```http
    Authorization: Bearer <JWT_TOKEN>
    ```

  - Backend-to-Mock / External Integrations: System-to-system requests MUST include:

    ```http
    X-Service-Key: dev-key
    ```

### 1.2 Unified Error Response Format

All HTTP error responses (HTTP status codes 4xx and 5xx) must return a consistent JSON body with exactly two fields: `code` (an uppercase machine-readable string) and `message` (a human-readable description). Stack traces or internal exceptions must NEVER leak to callers.

```json
{
  "code": "STRING_ERROR_CODE",
  "message": "Human-readable explanation of the error."
}
```

#### Allowed Status Codes & Permitted Error Codes

| HTTP Status | Trigger Condition | Allowed Error Codes | Example Message |
|---|---|---|---|
| **400 Bad Request** | Invalid payload syntax, missing required fields, boundary validation failures. | `VALIDATION_ERROR`, `BAD_REQUEST` | `"Trường email không đúng định dạng"` |
| **401 Unauthorized** | Missing, malformed, expired, or invalid JWT token; missing or invalid service key. | `UNAUTHORIZED`, `INVALID_SERVICE_KEY` | `"Yêu cầu xác thực tài khoản"` |
| **403 Forbidden** | Authenticated user lacks permission, required role, or UT-03 contact unlock clearance for the resource. | `FORBIDDEN`, `MUST_CHANGE_PASSWORD`, `CONTACT_LOCKED` | `"Không có quyền truy cập"` |
| **404 Not Found** | Target resource ID, student ID, course ID, or batch ID does not exist. | `NOT_FOUND` | `"Không tìm thấy tài nguyên yêu cầu"` |
| **405 Method Not Allowed** | HTTP method is not supported on the target URI path (e.g., `POST` to a `GET`-only route, or `PUT /api/v1/companies/{id}` now that `GET /api/v1/companies/{id}` is mapped). | `METHOD_NOT_ALLOWED` | `"Phương thức HTTP không được hỗ trợ"` |
| **409 Conflict** | Business rule conflict, e.g., duplicate enrollment, user already exists in batch, UT-02 invalid status transition / round state / `@Version` conflict, UT-06 evaluated round / unavailable or expired slot / active schedule conflict, UT-07 offer eligibility / expiry / onboard conflict, TT-02 internship placement eligibility / duplicate / already-cancelled conflict, or AI-03 practice already finished / AI temporarily disabled. | `CONFLICT`, `ALREADY_ENROLLED`, `ALREADY_MEMBER`, `DUPLICATE_APPLICATION`, `CANNOT_WITHDRAW`, `INVALID_TRANSITION`, `INVALID_APPLICATION_STATE`, `APPLICATION_TERMINAL`, `ROUND_ALREADY_EVALUATED`, `SLOT_NOT_AVAILABLE`, `SLOT_EXPIRED`, `SCHEDULE_ALREADY_EXISTS`, `OFFER_NOT_ELIGIBLE`, `OFFER_ALREADY_EXISTS`, `OFFER_EXPIRED`, `OFFER_ALREADY_RESPONDED`, `INVALID_APPLICATION_STATUS`, `OFFER_NOT_FOUND`, `ONBOARD_NOT_ELIGIBLE`, `PLACEMENT_NOT_ELIGIBLE`, `ALREADY_PLACED`, `PLACEMENT_ALREADY_CANCELLED`, `AI_DISABLED`, `PRACTICE_ALREADY_DONE` | `"Sinh viên đã ghi danh khoá học này"` |
| **429 Too Many Requests** | Rate limit exceeded (e.g., AI queries or password reset requests). | `RATE_LIMITED` | `"Bạn đã vượt quá giới hạn yêu cầu trong ngày"` |
| **502 Bad Gateway** | AI provider returned invalid JSON/schema after the single allowed retry. | `AI_INVALID_RESPONSE` | `"AI trả về dữ liệu không hợp lệ. Vui lòng thử lại sau."` |
| **503 Service Unavailable** | Downstream dependency (LMS, Exam, PM, Meet mock) is down, unreachable, or times out (>5s), or the CV service integration (`CvPort`, awaiting HS-04) is not yet available. | `EXTERNAL_UNAVAILABLE`, `CV_SERVICE_UNAVAILABLE` | `"Hệ thống bên ngoài tạm thời không khả dụng"` |

#### Concrete JSON Error Examples

##### 400 Bad Request Example

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Dữ liệu đầu vào không hợp lệ: 'email' không được để trống"
}
```

##### 401 Unauthorized Example

```json
{
  "code": "UNAUTHORIZED",
  "message": "Yêu cầu xác thực tài khoản hoặc token đã hết hạn"
}
```

##### 401 Invalid Service Key Example (External Mock)

```json
{
  "code": "INVALID_SERVICE_KEY",
  "message": "Thiếu hoặc sai header X-Service-Key"
}
```

##### 403 Forbidden Example

```json
{
  "code": "FORBIDDEN",
  "message": "Ứng viên không có quyền truy cập thông tin của ứng viên khác"
}
```

##### 404 Not Found Example

```json
{
  "code": "NOT_FOUND",
  "message": "Không tìm thấy sinh viên với mã lms-sv-999"
}
```

##### 405 Method Not Allowed Example

```json
{
  "code": "METHOD_NOT_ALLOWED",
  "message": "Phương thức HTTP POST không được hỗ trợ cho đường dẫn này"
}
```

##### 409 Conflict Example

```json
{
  "code": "ALREADY_ENROLLED",
  "message": "Sinh viên đã ghi danh khoá học LMS-C-JAVA-02 trước đó"
}
```

##### 429 Too Many Requests Example

```json
{
  "code": "RATE_LIMITED",
  "message": "Đã đạt giới hạn tối đa 20 lượt hỏi AI trong ngày cho tài khoản này"
}
```

##### 503 Service Unavailable Example

```json
{
  "code": "EXTERNAL_UNAVAILABLE",
  "message": "Hệ thống LMS bên ngoài tạm thời không phản hồi. Vui lòng thử lại sau"
}
```

### 1.3 Pagination Format (1-Based)

List endpoints returning multiple records must support 1-based pagination via query parameters:

- **Query Parameters**:
  - `page`: Page index starting from `1` (Default: `1`). If `page < 1`, return `400 VALIDATION_ERROR`.
  - `size`: Number of items per page (Default: `20`, Maximum permitted: `100`). If `size <= 0` or `size > 100`, return `400 VALIDATION_ERROR`.
- **Response Structure**:

  ```json
  {
    "items": [
      {
        "id": "018e3a2b-8a71-7000-8000-000000000001",
        "title": "Kỹ sư Java Backend",
        "companyName": "Công ty Cổ phần Ví dụ"
      }
    ],
    "total": 125,
    "page": 1,
    "size": 20
  }
  ```

### 1.4 Timestamps & Timezone Conventions

- **Format**: All timestamps exposed in JSON APIs MUST follow **ISO 8601** format with explicit timezone offsets.
  - *Standard representation*: `YYYY-MM-DDTHH:mm:ssXXX` (e.g., `2026-10-20T08:00:00+07:00` or `2026-11-10T09:15:02.311Z`).
- **Database Storage**: In PostgreSQL, all datetime columns MUST be stored as `TIMESTAMPTZ` (Timestamp with Time Zone in UTC).
- **Serialization**: The Spring Boot backend uses `java.time.Instant` or `java.time.OffsetDateTime` serialized via Jackson `JavaTimeModule` without timestamps as raw numeric epoch milliseconds.

### 1.5 OpenAPI & Swagger UI Contract (NT-02)

- **Dev Profile (`dev`)**: Swagger UI is exposed at `/api/docs` on both the direct backend (`http://127.0.0.1:8080/api/docs`) and the Nginx gateway (`http://127.0.0.1:3000/api/docs`, routed via `location ^~ /api/` in `frontend/nginx.conf`). Springdoc serves OpenAPI JSON at `/api/api-docs` (and legacy `/api-docs`), YAML at `/api/api-docs.yaml` (and `/api-docs.yaml`), and preserves legacy redirects at `/swagger-ui.html`.
- **Contract Standard**: All merged business controllers declare `@Tag`, `@Operation`, `bearerAuth` HTTP Bearer JWT security where required (unauthenticated `PUBLIC` endpoints under `/api/v1/public/**` omit `bearerAuth`), and unified `ErrorResponse` (`400`/`401`/`403`/`404`/`429`) schemas; dev-only `TestErrorController` is marked `@Hidden` and excluded from OpenAPI output. With `UT-02`, `DG-04`, `NT-05`, `HS-05`, `HS-04`, `HS-06`, `AI-02`, `DT-02`, `DT-03`, `DG-03`, `UT-07`, `UT-06`, `UT-04`, `TT-02`, and Public Job Search / Public QR Profile integrated, the OpenAPI specification is split via Springdoc `GroupedOpenApi` (`OpenApiConfig`) into two definitions selectable in Swagger UI (`url: /api/api-docs` kept as default): the default `/api/api-docs` spec exposes **`115` paths / `133` operations** (including `7` `UT-07` offer & onboarding operations, `5` `UT-06` interview scheduling operations, `3` `UT-04` Kanban board & staff selector operations, and `4` `TT-02` internship placement & company intern operations), and the `public-jobs` group (`/api/api-docs/public-jobs` and `/api/api-docs.yaml/public-jobs`) exposes **`4` paths / `4` operations** (`119` paths / `137` operations total).
- **UT-07 Offer & Onboarding Conventions (`OfferController`, `CandidateOfferController`, `OfferSentNotificationEvent`, `OfferExpirationScheduler`)**:
  - `POST /api/v1/applications/{id}/offer` (`HR`), `POST /api/v1/applications/{id}/offer/confirm-onboard` (`HR`), `GET /api/v1/me/offers` (`CANDIDATE`), `GET /api/v1/me/offers/{id}` (`CANDIDATE`), `POST /api/v1/me/offers/{id}/accept` (`CANDIDATE`), `POST /api/v1/me/offers/{id}/decline` (`CANDIDATE`), and `GET /api/v1/me/employment-records` (`CANDIDATE`) enforce `RoutePolicyRegistry` Section `9b`, `@PreAuthorize`, `OwnershipGuard` (`404` on IDOR), and canonical `Application -> Offer` `PESSIMISTIC_WRITE` lock order.
  - Sending an offer publishes immutable `OfferSentNotificationEvent` consumed by `OfferNotificationListener` (`@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)`, `@Async("notificationTaskExecutor")`, HTML-escaped Vietnamese email linking to `<app.frontend-url>/candidate/offers`, PII-free log line).
  - `OfferExpirationScheduler` runs hourly (`app.recruitment.offer-expiration-cron` / `app.recruitment.offer-expiration-zone`) under PostgreSQL session advisory lock (`pg_try_advisory_lock`) and delegates per-offer expiry to `OfferExpirationTxService` (`Propagation.REQUIRES_NEW`) so overdue `SENT` offers transition to `EXPIRED` and their applications to `REJECTED`.
- **UT-06 Interview Scheduling & Reminder Conventions (`InterviewScheduleController`, `InterviewConfirmedNotificationEvent`, `InterviewRescheduledNotificationEvent`, `InterviewReminderScheduler`)**:
  - `POST /api/v1/rounds/{roundId}/slots` (`HR`), `POST /api/v1/rounds/{roundId}/reschedule` (`HR`), `GET /api/v1/companies/me/interviews` (`HR`, declared before `/api/v1/companies/{id}`), `GET /api/v1/me/interviews` (`CANDIDATE`), and `POST /api/v1/me/interviews/{roundId}/pick` (`CANDIDATE`) enforce `RoutePolicyRegistry` Sections `7` & `9c`, `@PreAuthorize`, `OwnershipGuard` (`404` on IDOR), evaluated-round checks (`409 ROUND_ALREADY_EVALUATED`), and canonical `Application -> InterviewRound -> InterviewSlot -> InterviewSchedule` lock ordering.
  - `InterviewScheduleServiceImpl#pickSlot` executes in `Propagation.NOT_SUPPORTED`, calling `ExternalApiClient#createMeetRoom` strictly outside `@Transactional` between `InterviewScheduleTxService#preparePickSlot` and `commitPickedSlot`, and translating DB/version conflicts outside TX to `409 SLOT_NOT_AVAILABLE`.
  - Confirming a slot publishes `InterviewConfirmedNotificationEvent` (`.ics` via `IcsCalendarBuilder` with both candidate and interviewer `ATTENDEE`s and CWE-93 CRLF/delimiter sanitization) and rescheduling an active meeting publishes `InterviewRescheduledNotificationEvent`, both handled by `InterviewNotificationListener` (`AFTER_COMMIT`, `@Async("notificationTaskExecutor")`, `Asia/Ho_Chi_Minh` formatting, `HtmlUtils.htmlEscape`, PII-free logs).
  - `InterviewExpiryScheduler` runs every 5 minutes (`app.recruitment.interview-expiry-cron`): ended `OPEN` slots become `EXPIRED`, and `SCHEDULED` meetings still `PENDING` after `app.recruitment.interview-no-show-grace-minutes` (default `1440`) become `NO_SHOW`. See `docs/ut06/README.md`.
  - `InterviewReminderScheduler` runs every 15 minutes (`app.recruitment.interview-reminder-cron` / `app.recruitment.interview-reminder-zone`) under PostgreSQL session advisory lock (`pg_try_advisory_lock`), batches `findDueReminderCandidates` + `O(1)` cross-module hydration, claims 24h/1h milestones via `InterviewReminderTxService#claimReminder` (`Propagation.REQUIRES_NEW`), and dispatches reminder emails outside TX.
- **UT-04 Kanban Board & O(1) Query Conventions (`RecruitmentBoardController`, `StaffCompanyController`)**:
  - `GET /api/v1/jobs/{id}/board` (`HR` owning company -> `404` on IDOR via `OwnershipGuard.requireCompanyAccess`, `STAFF` read-only with `readOnly = true`) always returns 6 columns `[SUBMITTED, SCREENING, INTERVIEW, OFFER, HIRED, REJECTED]` using `1` intra-module SQL query (`ApplicationRepository#findBoardRowsByJobId` over `applications`, `interview_rounds`, `interview_schedules`, `interview_slots`, leveraging `V67` `idx_applications_job_status`) plus `O(1)` cross-module batch hydration (zero N+1; skips skill score lookup when `jobSkills.isEmpty()`).
  - `GET /api/v1/staff/companies?page=1&size=20` (literal route before `{id}`) and `GET /api/v1/staff/companies/{id}/jobs?page=1&size=20` (`STAFF`) enforce 1-based pagination (`page >= 1`, `1 <= size <= 100`) and return `PageResponse<CompanyResponse>` / `PageResponse<HrJobSummaryDto>`.
  - Drag-and-drop transitions reuse `POST /api/v1/applications/{id}/transition` (`{ toStatus, note }` with non-blank `note`; invalid transitions return `409 INVALID_TRANSITION`; `STAFF` receives `403 FORBIDDEN`).
- **TT-02 Internship Placement & Company Intern Conventions (`StaffInternshipPlacementController`, `CompanyInternshipController`)**:
  - `GET /api/v1/staff/internship-demands` (`STAFF`), `POST /api/v1/staff/internship-placements` (`STAFF`, `201`), `POST /api/v1/staff/internship-placements/{id}/cancel` (`STAFF`), and `GET /api/v1/companies/me/interns` (`HR`, declared before `/api/v1/companies/{id}` in `RoutePolicyRegistry`) enforce Rule 14 module boundaries (`JobQueryService`, `RecruitmentPublicService`, `IdentityPublicService`) and `O(1)` batch queries (`<= 5` / `<= 6` statements).
  - `InternshipPlacementServiceImpl#createPlacement` runs with `@Transactional(propagation = Propagation.NOT_SUPPORTED)` and a per-`applicationId` striped `ReentrantLock`, verifying `INTERNSHIP` + `APPROVED` + `HIRED` eligibility (`409 PLACEMENT_NOT_ELIGIBLE` / `ALREADY_PLACED`) before calling `ExternalApiClient#postPmBatchMember` (`0` retries, `401 -> 503 EXTERNAL_UNAVAILABLE`) outside DB transactions; failed PM calls persist zero DB rows.
- **UT-03 Contact Protection & Access Audit Conventions (`CandidateContactController`, `StaffContactController`, `ContactAccessService`)**:
  - `GET /api/v1/candidates`, `GET /api/v1/candidates/{userId}`, `POST /api/v1/candidates/{userId}/contact-requests`, `GET /api/v1/candidates/{userId}/contact` (`HR`), `GET /api/v1/me/contact-access-logs` (`CANDIDATE`), and `GET /api/v1/staff/contact-requests`, `POST /api/v1/staff/contact-requests/{id}/approve|reject`, `GET /api/v1/staff/contact-access-logs` (`STAFF`) enforce `HS-05` `isProfilePublic` + `ACTIVE` candidate guards (`404` otherwise), `!companyLocked` (`409`), `PESSIMISTIC_WRITE` on approve/reject, and `@NoControlCharacters` reason/search validation.
  - Shared `ContactAccessService#canSeeContact(companyId, userId)` grants contact visibility only via `(a) APPLICATION` (including `WITHDRAWN`) or `(b) APPROVED_REQUEST`. Ineligible `GET /api/v1/candidates/{userId}/contact` calls fail with **`403 CONTACT_LOCKED`** and emit zero `contact_access_logs` rows.
  - Combined with `DN-02`, `DN-05`, `DN-06`, `DN-03`, `AI-03`, `UT-03`, and `UT-05`, the default `/api/api-docs` spec exposes **`152` paths / `173` operations** alongside **`4/4`** on `/api/api-docs/public-jobs`.
- **UT-05 Recruitment Analytics & Excel Export Conventions (`RecruitmentReportController`, `RecruitmentReportServiceImpl`, `RecruitmentReportExcelExporter`)**:
  - `GET /api/v1/reports/recruitment` and `GET /api/v1/reports/recruitment/export` (`HR`, `STAFF` — `RoutePolicyRegistry` Section `19`) aggregate funnel counts (`VIEWS`, `APPLIED`, `INTERVIEW`, `OFFER`, `HIRED`) and daily series (`Asia/Ho_Chi_Minh`, default 30 days, max 366 days) via intra-module `GROUP BY` SQL queries + `JobViewQueryService`, `CompanyService`, and `CandidatePublicService` (`0` cross-module joins).
  - `HR` is strictly pinned to `principal.getCompanyId()` (caller `companyId` ignored, `availableCourses = []`); `STAFF` can filter `companyId`, `jobId`, and `courseName` (`<= 120` chars, rejecting control/format chars with `400 VALIDATION_ERROR`).
  - `RecruitmentReportExcelExporter` builds a 3-sheet OOXML `.xlsx` workbook (`Tổng quan`, `Theo JD`, `Theo doanh nghiệp`) via JDK `ZipOutputStream` and neutralizes formula injection (`'` prefix when raw or trimmed text starts with `=`, `+`, `-`, `@`, `\t`, `\r`, or `\n`).
- **Production Profile (`prod`)**: Springdoc (`swagger-ui` and `api-docs`) is completely disabled (`404 NOT_FOUND` on all OpenAPI/Swagger paths).

---

## 2. System Roles (RBAC)

The Rikkei Jobs access control system comprises five distinct user roles:

| Role Name | Tên hiển thị Tiếng Việt | One-line Meaning & Domain Responsibilities |
|---|---|---|
| **`CANDIDATE`** | Ứng viên | Học viên/sinh viên sở hữu hồ sơ năng lực (Skill Profile), nộp CV ứng tuyển, nhận gợi ý học tập và sử dụng trợ lý AI. |
| **`HR`** | Doanh nghiệp tuyển dụng | Đại diện doanh nghiệp quản lý hồ sơ công ty, đăng tải & quản lý tin tuyển dụng (JD), tìm kiếm ứng viên công khai và gửi thư mời tuyển dụng (offer). |
| **`MENTOR`** | Giảng viên / Hướng dẫn | Giảng viên hoặc chuyên gia hướng dẫn thực tập dự án IOC; thực hiện đánh giá năng lực ứng viên và ghi nhận kết quả chuyên môn. |
| **`STAFF`** | Cán bộ tuyển dụng | Cán bộ điều phối Rikkei Education phụ trách duyệt hồ sơ năng lực, duyệt JD doanh nghiệp, mở thông tin liên hệ và ghép đợt thực tập IOC. |
| **`ADMIN`** | Quản trị viên hệ thống | Quản trị viên hệ thống toàn quyền cấu hình danh mục 20 kỹ năng, quản trị người dùng, thiết lập trọng số đánh giá và kiểm tra nhật ký kiểm toán (audit log). |

### 2.1 Declarative Route Guard, Horizontal Ownership & Frontend RBAC (NT-02)

- **Declarative Route Policy (`RoutePolicyRegistry`)**: `com.rikkei.jobs.common.security.RoutePolicyRegistry` is the single declarative source of truth for `route -> allowed roles`, consumed in order by `SecurityConfig` with `.anyRequest().denyAll()` (deny-by-default). Literal `/me` routes MUST appear before parameterized `/{id}` or `/{userId}` routes, and every `ROLES` policy maintains `@PreAuthorize` parity verified automatically by `RbacEndpointPolicyCoverageIntegrationTest`.
- **Horizontal Ownership Helper (`OwnershipGuard`)**: `com.rikkei.jobs.common.security.OwnershipGuard` is a stateless utility in `common.security` compliant with Rule 14 module boundaries (depends only on `UserPrincipal`, `ResourceNotFoundException`, and canonical role constants). Horizontal ownership violations (cross-tenant company reads, cross-candidate profile reads, cross-mentor evaluation edits) return `404 NOT_FOUND` with unified `{"code","message"}` identical to missing IDs so IDs cannot be probed:
  - `GET /api/v1/companies/{id}`: `HR` reads only `principal.getCompanyId()` (`404` otherwise); `STAFF` reads any company; other roles receive `403 FORBIDDEN`. Now that `/{id}` is mapped, `PUT /api/v1/companies/{id}` returns `405 METHOD_NOT_ALLOWED` uniformly for own, cross-tenant, and missing IDs (`401` for anonymous).
  - `GET /api/v1/jobs/{jobId}` and `GET /api/v1/target-positions`: `authenticated-any` for approved, non-expired JDs and target positions; any future endpoint exposing draft or company-scoped JDs MUST enforce `OwnershipGuard`.
  - Complete endpoint-by-endpoint rules are maintained in [`docs/nt02/permission-matrix.md`](nt02/permission-matrix.md).
- **Frontend Shared Role Layout, Route Guard & API Wrapper**:
  - `SharedAppLayout` + `roleMenuConfig` render role-isolated Vietnamese navigation menus (unimplemented items use `aria-disabled="true"`, `tabIndex={-1}`, and `"Sắp ra mắt"` with zero navigation) while keeping role homes reachable via the Brand link.
  - `RequireAuth`, `RequireMustChangePassword`, and `RequireRole` enforce unauthenticated redirect to `/login`, forced password change at `/change-password`, and an in-place Vietnamese `ForbiddenPage` (`403`) displaying the localized role via `frontend/src/shared/i18n/enumLabels.ts` and a link back to the user's role home.
  - `frontend/src/shared/api/httpClient.ts` attaches the in-memory Bearer token automatically, clears the session and redirects to `/login` on `401`, and preserves the session on `403`.

---

## 3. Sample Accounts for Development (Dev Profile)

For local development and continuous integration testing, exactly 9 fictitious accounts are provisioned via the dev database seeds (`V2__dev_seed.sql` + `V8__dev_evaluation_seed.sql`).

- **Universal Password**: `Test@123` (Stored as BCrypt hash: `$2a$10$...`)
- **Email Domain**: `@rikkeijobs.test`

| Email | Full Name | Role | LMS User ID (`lms_user_id`) | Testing Purpose |
|---|---|---|---|---|
| `candidate1@rikkeijobs.test` | Nguyễn Văn An | `CANDIDATE` | `lms-sv-001` | Candidate with strong Java/Spring skills, completed IOC internship |
| `candidate2@rikkeijobs.test` | Trần Thị Bình | `CANDIDATE` | `lms-sv-002` | Candidate with strong ReactJS/Frontend skills, no internship yet |
| `candidate3@rikkeijobs.test` | Lê Minh Châu | `CANDIDATE` | `lms-sv-003` | Candidate with basic skills, multiple gaps, no internship |
| `hr1@rikkeijobs.test` | Đại diện Doanh nghiệp A | `HR` | *(None / NULL)* | Enterprise recruiter for Company A |
| `hr2@rikkeijobs.test` | Đại diện Doanh nghiệp B | `HR` | *(None / NULL)* | Enterprise recruiter for Company B |
| `mentor1@rikkeijobs.test` | Phạm Quốc Dũng | `MENTOR` | `lms-mt-001` | Mentor for internship batch `IOC-JB-2026-09` |
| `mentor2@rikkeijobs.test` | Trần Minh Tuấn | `MENTOR` | `lms-mt-002` | Second IOC project mentor (`V8` seed) |
| `staff1@rikkeijobs.test` | Hoàng Thu Hà | `STAFF` | `lms-st-001` | Placement coordinator reviewing candidates and JDs |
| `admin1@rikkeijobs.test` | Đỗ Thanh Hải | `ADMIN` | `lms-ad-001` | System administrator with full permissions |

*Note: In production (`prod`) or default environment without the `dev` profile, zero seed users are inserted.*

---

## 4. Mock External Systems Contract Summary

Full details and schema examples are documented in [`docs/mock-contract.md`](mock-contract.md).

- **Mock Process**: Standalone Node.js Express server running on port `9000`.
- **Authentication**: Requires HTTP header `X-Service-Key: dev-key` for all `/lms`, `/exam`, `/pm`, and `/meet` routes. The separate `/cloudinary/*` mock namespace uses Cloudinary `api_key` + SHA-1 `signature` validation instead of `X-Service-Key`.
- **11 Business Endpoints + Cloudinary Mock Namespace**: Covers LMS SSO authentication, student results, course recommendations, course enrollment, exam scores, PM internships, batch member addition, Rikkei Meet room generation, plus `/cloudinary/*` signed upload, delivery, and destroy simulation for local company logo storage.
- **5 Testing Tools**: Non-authenticated testing tools at `/mock/reload`, `/mock/requests`, `/mock/enrollments`, `/mock/reset`, and `/mock/cloudinary/fail-next`.
- **SSO Single-Use & Expiration Rule**: The mock server deliberately does NOT enforce single-use or 60-second expiration (it returns 200 on repeated calls). The **Backend** is strictly responsible for enforcing single-use and the 60s TTL window in subsequent task `NT-01` via the `used_sso_tickets` table. Neither mock nor backend implements this rejection logic in Sprint 1.

---

## 5. Fixed Skills Catalogue (20 Standard Codes)

The Rikkei Jobs competency framework defines exactly 20 standardized skill codes. The `assessment` module owns the `skills` table in the database.

### 5.1 Complete 20 Skills Table

| # | Skill Code | English Display Name | Tên hiển thị Tiếng Việt | Category |
|:---:|:---|:---|:---|:---|
| 1 | `JAVA` | Java Programming | Lập trình Java | Backend / Core |
| 2 | `SPRING_BOOT` | Spring Boot Framework | Framework Spring Boot | Backend / Framework |
| 3 | `SQL` | SQL & Relational Databases | Cơ sở dữ liệu & SQL | Database |
| 4 | `GIT` | Git Version Control | Quản lý phiên bản Git | DevOps / Tools |
| 5 | `REST_API` | RESTful API Design | Thiết kế API RESTful | Architecture |
| 6 | `HTML_CSS` | HTML5 & CSS3 | Giao diện web HTML5 & CSS3 | Frontend / Web |
| 7 | `JAVASCRIPT` | JavaScript Programming | Lập trình JavaScript | Frontend / Core |
| 8 | `REACTJS` | ReactJS Frontend Library | Thư viện ReactJS | Frontend / Framework |
| 9 | `DOCKER` | Docker & Containerization | Đóng gói ứng dụng Docker | DevOps / Infrastructure |
| 10 | `ENGLISH` | English Proficiency | Trình độ Tiếng Anh | Soft Skill / Language |
| 11 | `TESTING` | Software Testing & QA | Kiểm thử phần mềm & QA | Engineering Practice |
| 12 | `LINUX` | Linux Administration | Quản trị hệ điều hành Linux | DevOps / OS |
| 13 | `OOP` | Object-Oriented Programming | Lập trình hướng đối tượng | Software Engineering |
| 14 | `DSA` | Data Structures & Algorithms | Cấu trúc dữ liệu & Giải thuật | Computer Science |
| 15 | `CLEAN_CODE` | Clean Code & Refactoring | Viết mã sạch & Tái cấu trúc | Engineering Practice |
| 16 | `TEAMWORK` | Teamwork & Collaboration | Kỹ năng làm việc nhóm | Soft Skill |
| 17 | `COMMUNICATION`| Communication Skills | Kỹ năng giao tiếp | Soft Skill |
| 18 | `AGILE` | Agile & Scrum Methodology | Phương pháp Agile & Scrum | Process |
| 19 | `SECURITY` | Application Security | Bảo mật ứng dụng | Architecture / Security |
| 20 | `CLOUD` | Cloud Computing | Điện toán đám mây | Infrastructure |

### 5.2 Skill Level Bands (0–100 Scale)

Every evaluated skill produces an index score from `0` to `100`, mapped to 4 standardized proficiency bands:

- **`0 – 39`**: **Cơ bản** (*Basic / Elementary*) — Has foundational knowledge, requires continuous guidance.
- **`40 – 69`**: **Khá** (*Intermediate*) — Can independently complete standard tasks with occasional review.
- **`70 – 84`**: **Tốt** (*Advanced / Good*) — Highly proficient, writes clean code, solves complex domain problems.
- **`85 – 100`**: **Xuất sắc** (*Expert / Excellent*) — Deep architectural insight, mentors others, exemplary performance.

### 5.3 Data Source Scale & Conversion Rules

- **LMS & Exam Scores**: Raw scores from LMS and Exam modules are reported on a **0–10 scale** (e.g., `score: 8.5`). To convert to the Rikkei Jobs 0–100 skill index, multiply by **10**:
  $$\text{Skill Index} = \text{score} \times 10$$
- **Percentages**: Attendance rate (`attendanceRate`), homework rate (`homeworkRate`), and study progress (`progress`) are recorded as integer percentages on a **0–100 scale**.
- **Mock Data Verification**: All courses in `mock/data.json` reference valid skills within this 20-skill catalogue:
  - `LMS-C-JAVA-02`: `["JAVA", "OOP"]`
  - `LMS-C-SQL-01`: `["SQL"]`
  - `LMS-C-SPRING-01`: `["SPRING_BOOT", "REST_API"]`
  - `LMS-C-REACT-01`: `["REACTJS", "JAVASCRIPT"]`
  - `LMS-C-GIT-01`: `["GIT"]`
  - `LMS-C-DOCKER-01`: `["DOCKER", "LINUX"]`

---

## 6. Architecture & Code Boundaries (Modular Monolith)

To preserve architectural integrity across sprints, the following rules are non-negotiable:

### 6.1 Module Table Ownership

1. Each database table is strictly and exclusively owned by exactly **one domain module**.
2. **Table Ownership Mapping**:
   - `identity`: `roles`, `users`, `used_sso_tickets`
   - `candidate`: `candidates`, `candidate_skills`, `cv_templates`
   - `company` & `job`: `companies`, `job_postings`, `hr_profiles`
   - `internship`: `internship_batches`, `internship_members`, `internship_tasks`
   - `assessment`: `skills` (the 20 catalogue codes), `assessments`, `evaluation_sheets`
   - `learning`: `course_recommendations`, `study_progress`
   - `recruitment`: `applications`, `application_status_history`, `application_cv_snapshots`, `interview_rounds`, `offers`, `employment_records`
   - `ai`: Stateless assistant sessions, no persistent domain tables.

### 6.2 No Cross-Module Foreign Keys or SQL Joins

- **No Physical Foreign Keys**: Never declare a `FOREIGN KEY` between a table in Module A and a table in Module B. Store only raw identifiers (e.g., `UUID candidate_id` in recruitment tables).
- **No Cross-Module Joins**: Never execute SQL queries containing `JOIN` clauses across module boundaries.
- **Inter-Module Communication**: Modules must communicate exclusively via typed Java Service Interfaces (returning immutable Java Records/DTOs) or asynchronous Spring Application Events (`ApplicationEventPublisher`).

### 6.3 Centralized External API Client

- Domain modules must never construct raw HTTP clients (such as `RestClient`, `HttpClient`, or `WebClient`) to call external services directly.
- All external interactions with LMS, Exam, PM, and Meet must be dispatched through the unified `ExternalApiClient` located in the shared infrastructure package.

---

## 7. Definition of Done (DoD)

A task, feature, or pull request achieves "Done" status when:

1. All functional criteria from the issue specification are fully satisfied.
2. Code follows naming conventions: database `snake_case`, Java `PascalCase`/`camelCase`, API JSON `camelCase`.
3. Unit and integration tests pass with 100% green status on real running dependencies (using Testcontainers; zero facade tests).
4. Automated linters pass with zero warnings (`spotless:check`, `npm run lint`, `markdownlint`).
5. Security requirements are validated: zero hardcoded secrets, no machine-specific paths or personal home directories, no lingering `TODO` markers.
6. Local Docker Compose verification completes successfully via `docker compose up -d --build --wait`.

---

## 8. AI Agent Engineering Standards Cross-Reference

For detailed AI coding agent specifications, architectural rules, and design guidelines, consult:

- [AI Agent Configuration Guide](agent-config/README.md) — Architectural principles, 16 enterprise rules, 29 task-triggered skills in `agent-config/` mirrored to `.claude/` and `.gemini/`.
- [Frontend Design System](design/DESIGN_SYSTEM.md) — Comprehensive design tokens, calculated WCAG 2.2 AA contrast matrix, Vietnamese typography rules, and anti-AI design bar (Rule 09).
- [Third-Party Attribution](agent-config/THIRD_PARTY_NOTICES.md) — Open-source MIT licenses and adaptation details for referenced upstream repositories.
- [Authoritative Sources Inventory](agent-config/SOURCES.md) — Complete catalogue of external specifications, standards, verified URLs, and access dates.
