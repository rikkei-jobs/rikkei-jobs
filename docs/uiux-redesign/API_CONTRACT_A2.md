# Round A2 — Public Job Search Backend API Contract

- **Round**: `UIUX-REDESIGN (Amendment A2)`
- **Phase**: `Phase B-0` (Gate A2 Approved — Contract locked & updated BEFORE Phase B backend code)
- **Authoritative Spec**: `D:\GitHub\Rikkei\.agents\PROMPT_UIREDESIGN_A2_EN.txt` Sections 3–4, Backend Rules `05`, `06`, `07`, `10`, `13`, `14`, `15`, `16`
- **Owning Backend Module**: `com.rikkei.jobs.company` (with `RoutePolicyRegistry` and independent `PublicRateLimiter` in `com.rikkei.jobs.common.security`)
- **Database Schema Baseline**: Flyway production `V27__nt05_external_sync.sql`, dev seed `V26__dev_dg04_seed.sql` (**NO Flyway migration in Round A2**; `V28`–`V36` reserved by open PRs)

---

## 1. Architectural Decisions & Invariants

1. **Read-Only `GET`-Only Public Surface (`/api/v1/public/**`)**:
   - Exposes exactly three `GET` endpoints:
     - `GET /api/v1/public/jobs` — paginated public job search & filter
     - `GET /api/v1/public/jobs/facets` — real open-job counts by location & skill (plus total & closing-soon counts)
     - `GET /api/v1/public/jobs/{jobId}` — public job detail, optional public company summary, and related open jobs
   - Existing authenticated endpoints (`GET /api/v1/jobs/{jobId}`, `GET /api/v1/hr/jobs`, `GET /api/v1/me/job-recommendations`) keep their exact security policies, DTOs, and behaviour untouched.
2. **Strict Visibility Filter (`Clock`-Injected)**:
   - Every query under `/api/v1/public/**` MUST filter strictly on:
     `jobs.status = 'APPROVED' AND jobs.deadline > OffsetDateTime.now(clock)`
   - Boundary condition: if `deadline.equals(now)` (`!deadline.isAfter(now)`), the job is treated as **expired** and MUST NOT be returned (consistent with `JobQueryService.getOpenJob` and `HrJobSummaryDto`).
   - Any `DRAFT`, `EXPIRED`, closed/other-status, non-positive (`<= 0`), or unknown `jobId` MUST return an **indistinguishable, byte-identical `404` JSON response**.
3. **Zero Cross-Module Joins, Nullable/Missing `companies` Resilience & Name-Match Rule**:
   - `jobs`, `job_skills`, and `companies` all belong to the `company` module (`V9__company_profile.sql`, `V11__jobs_and_recommendations.sql`).
   - **Critical verified DB/Seed fact**: `jobs.company_id` is nullable (`V11`) with no physical FK to `companies`, and `V12__dev_job_seed.sql` seeds jobs referencing `company_id = 3, 4, 5` (`VTI Group`, `CMC Global`, `NashTech Vietnam`) that have **no row in `companies`** (`V10__dev_company_seed.sql` seeds only IDs `1` and `2`). Additionally, `job 1` and `job 6` have `jobs.company_name = 'Rikkeisoft'` while `companies.id = 1` has `name = 'Công ty Cổ phần Công nghệ Nam Phương'`, and `job 2` and `job 8` have `jobs.company_name = 'FPT Software'` while `companies.id = 2` has `name = 'Công ty Cổ phần Giải pháp Số Đông Dương'`.
   - Therefore:
     - Display `companyName` ALWAYS comes from `jobs.company_name` (`NOT NULL`, consistent with `JobDetailDto` and `OpenJobDto`).
     - Company metadata (`logoUrl`, `industry`, `size`, `city`, `address`, `website`, `description`) MUST be fetched via `companyRepository.findAllById(companyIds)` / `companyRepository.findById(companyId)` inside the `company` module (`LEFT JOIN` semantics — **never `INNER JOIN`**). If `companyId == null` or the row does not exist in `companies`, `companyLogoUrl` and `company` are `null` and the job remains visible.
     - **Gate A2 Condition 3 — Company Name Mismatch Rule**: Compare `companies.name` and `jobs.company_name` after `Normalizer.normalize(raw.trim(), Normalizer.Form.NFC)` using `.equalsIgnoreCase(...)`. When the normalized names differ (or either is blank/null), keep the job visible (`companyName = job.getCompanyName()`, `companyId = job.getCompanyId()`), and set **`company = null` and `companyLogoUrl = null`** across list, detail, and `relatedJobs`. Only an `ACTIVE` company whose `name` matches `jobs.company_name` (`NFC + trim + equalsIgnoreCase`) exposes `company` and `companyLogoUrl`.
   - Skill metadata (`skillName`, `skillGroup`) is resolved via `SkillCatalogService.findByCodes(codes)` (`assessment` module public Java interface returning `SkillDto(id, code, name, group)`). **Zero SQL joins across modules and zero edits to `assessment/**`.**
4. **Gate A2 Condition 2 — `LOCKED` Company Exclusion Rule**:
   - Every query under `/api/v1/public/**` MUST exclude jobs whose `companyId` references a `companies` row with `status = 'LOCKED'`, using the unified predicate:
     `j.companyId IS NULL OR NOT EXISTS (SELECT 1 FROM Company c WHERE c.id = j.companyId AND c.status = CompanyStatus.LOCKED)`
     (and equivalent JPA `Specification<Job>` `CriteriaBuilder` `Subquery<Long>`).
   - This filter applies identically across:
     - `GET /api/v1/public/jobs` (`items` and `totalItems`)
     - `GET /api/v1/public/jobs/facets` (`totalOpenJobs`, `closingSoonCount`, `locations`, `skills`)
     - `GET /api/v1/public/jobs/{jobId}` (throws `ResourceNotFoundException`, emitting the exact **byte-identical `404 NOT_FOUND`** body as `DRAFT`, `EXPIRED`, `jobId <= 0`, and unknown IDs)
     - `relatedJobs` in `GET /api/v1/public/jobs/{jobId}`
   - Because the predicate uses `IS NULL OR NOT EXISTS (...)`, jobs with `company_id IS NULL` and `V12` jobs with missing `companies` rows (`company_id = 3, 4, 5`) remain visible. Existing authenticated `JobQueryService.getOpenJob` (`GET /api/v1/jobs/{jobId}`) remains unchanged per `PROMPT_UIREDESIGN_A2_EN.txt` Section 3.
5. **Frontend Auth Header Rule (`MustChangePasswordFilter`)**:
   - `MustChangePasswordFilter` resides in `identity/security` (out of scope to modify). If an authenticated user with `mustChangePassword = true` sends `Authorization: Bearer ...` to `/api/v1/public/**`, `MustChangePasswordFilter` intercepts with `403 MUST_CHANGE_PASSWORD`.
   - Therefore, frontend calls to `/api/v1/public/**` MUST pass `{ skipAuth: true }` in `httpClient.ts` so no `Authorization` header is attached (anonymous public contract works identically whether the browser has a session or not).

---

## 2. Endpoint Specifications

### 2.1 `GET /api/v1/public/jobs` — Public Job Search & Pagination

- **Auth / Policy**: `PolicyAccessType.PUBLIC` (`permitAll()`), `methodScoped = false` (unsupported methods return `405 METHOD_NOT_ALLOWED`).
- **Rate Limit**: `PublicRateLimiter` (`app.public-api.rate-limit.*`).

#### Query Parameters & Validation (`400 VALIDATION_ERROR` on invalid input)

| Parameter | Type | Default | Constraints & Normalization |
|---|---|---|---|
| `q` | `String` | `null` | Optional. Trimmed; blank -> `null`. Max length **`120`** chars after trim (`> 120` -> `400 VALIDATION_ERROR`). **Accent-insensitive Vietnamese search (no migration/extension)**: Java normalizes input via `Normalizer.Form.NFC` -> `.toLowerCase(Locale.ROOT)` -> 67-char Vietnamese folding (`đ -> d`, vowels folded to ASCII lowercase) & stripping `Character.NON_SPACING_MARK`, then escapes `! -> !!`, `% -> !%`, `_ -> !_` and binds `"%" + escaped + "%"` as a parameterized `LIKE ... ESCAPE '!'` pattern against PostgreSQL `translate(lower(j.title), PG_TRANSLATE_FROM, PG_TRANSLATE_TO)` OR `translate(lower(j.companyName), PG_TRANSLATE_FROM, PG_TRANSLATE_TO)` (`PG_TRANSLATE_FROM`/`PG_TRANSLATE_TO` = 134 chars: 67 lowercase + 67 uppercase -> ASCII lowercase). Matches uppercase, lowercase, accented, and unaccented Vietnamese (`"ky su"` / `"KỸ SƯ"` finds `"Kỹ sư"`). |
| `location` | `String` | `null` | Optional. Trimmed; blank -> `null`. Max length **`120`** chars after trim (`> 120` -> `400 VALIDATION_ERROR`). Exact case-insensitive match: `LOWER(TRIM(j.location)) = LOWER(:location)`. |
| `skillCode` | `List<String>` / CSV | `[]` | Optional. Supports repeated params (`?skillCode=JAVA&skillCode=SQL`) **and** comma-separated values (`?skillCode=JAVA,SQL`). Each token trimmed, blank tokens ignored (comma-only malformed values rejected), converted to uppercase via `Locale.ROOT`, deduplicated. Max **`10`** distinct codes (`> 10` -> `400 VALIDATION_ERROR`). Each code max `50` chars, must match `^[A-Z0-9_]+$` and exist in `SkillCatalogService.findByCodes(...)` (unknown or malformed code -> `400 VALIDATION_ERROR`). Filter semantics: **AND** across requested codes (a job must require every requested `skillCode` in `job_skills`). |
| `sort` | `String` | `newest` | Strict whitelist: `newest` (`createdAt DESC, id DESC`) or `deadline_asc` (`deadline ASC, id ASC`). Trimmed; blank -> `newest`. Any other value -> `400 VALIDATION_ERROR`. |
| `page` | `int` | `1` | 1-based page number (`>= 1`). `< 1` or non-integer -> `400 VALIDATION_ERROR`. |
| `size` | `int` | `20` | Page size (`1..50`). `< 1`, `> 50`, or non-integer -> `400 VALIDATION_ERROR`. |

#### Response Schema (`200 OK`) — `PageResponse<PublicJobSummaryDto>`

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
      "createdAt": "2026-11-01T08:00:00Z",
      "requiredSkills": [
        { "skillCode": "JAVA", "skillName": "Lập trình Java", "requiredLevel": 75, "mandatory": true },
        { "skillCode": "SPRING_BOOT", "skillName": "Framework Spring Boot", "requiredLevel": 70, "mandatory": true },
        { "skillCode": "SQL", "skillName": "Cơ sở dữ liệu & SQL", "requiredLevel": 60, "mandatory": true },
        { "skillCode": "REST_API", "skillName": "Thiết kế API RESTful", "requiredLevel": 70, "mandatory": false },
        { "skillCode": "DOCKER", "skillName": "Đóng gói ứng dụng Docker", "requiredLevel": 60, "mandatory": false }
      ]
    },
    {
      "id": 3,
      "title": "Backend Engineer (Spring Boot)",
      "companyId": 3,
      "companyName": "VTI Group",
      "companyLogoUrl": null,
      "location": "Hà Nội",
      "salaryRange": "18 - 30 triệu",
      "deadline": "2027-12-31T16:59:59Z",
      "createdAt": "2026-11-01T08:00:00Z",
      "requiredSkills": [
        { "skillCode": "JAVA", "skillName": "Lập trình Java", "requiredLevel": 80, "mandatory": true },
        { "skillCode": "SPRING_BOOT", "skillName": "Framework Spring Boot", "requiredLevel": 75, "mandatory": true },
        { "skillCode": "REST_API", "skillName": "Thiết kế API RESTful", "requiredLevel": 75, "mandatory": true },
        { "skillCode": "SQL", "skillName": "Cơ sở dữ liệu & SQL", "requiredLevel": 70, "mandatory": false }
      ]
    }
  ],
  "page": 1,
  "size": 20,
  "totalItems": 10,
  "totalPages": 1
}
```

*(Note: When `totalItems == 0`, returns `items: []`, `page`, `size`, `totalItems: 0`, `totalPages: 0` with HTTP `200 OK`.)*

---

### 2.2 `GET /api/v1/public/jobs/facets` — Real Open-Job Facets & Home Counts

- **Auth / Policy**: `PolicyAccessType.PUBLIC` (`permitAll()`), `methodScoped = false`.
- **Ordering Invariant**: MUST be declared **BEFORE** `GET /api/v1/public/jobs/{jobId}` in `RoutePolicyRegistry.POLICIES` (`literal-before-parameterized`).
- **Query Parameters**: None.
- **Visibility Filter**: Counts ONLY `jobs.status = 'APPROVED' AND jobs.deadline > OffsetDateTime.now(clock)` AND `(jobs.company_id IS NULL OR NOT EXISTS (SELECT 1 FROM companies c WHERE c.id = jobs.company_id AND c.status = 'LOCKED'))`.

#### Response Schema (`200 OK`) — `PublicJobFacetsDto`

- `totalOpenJobs` (`long`): total open `APPROVED` jobs (`deadline > now`).
- `closingSoonCount` (`long`): count of open `APPROVED` jobs with `deadline <= now.plusDays(7)` (computed strictly from `Clock`, never fabricated).
- `locations` (`List<LocationFacetDto>`): distinct non-blank `location` values with `jobCount > 0`, sorted by `jobCount DESC, location ASC`.
- `skills` (`List<SkillFacetDto>`): distinct `skillCode` values attached to open jobs with `jobCount > 0`, enriched with `skillName` and `skillGroup` from `SkillCatalogService.findByCodes(...)`, sorted by `jobCount DESC, skillCode ASC`.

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
    { "skillCode": "JAVA", "skillName": "Lập trình Java", "skillGroup": "BACKEND", "jobCount": 7 },
    { "skillCode": "SQL", "skillName": "Cơ sở dữ liệu & SQL", "skillGroup": "DATABASE", "jobCount": 6 },
    { "skillCode": "SPRING_BOOT", "skillName": "Framework Spring Boot", "skillGroup": "BACKEND", "jobCount": 3 },
    { "skillCode": "REACTJS", "skillName": "Thư viện ReactJS", "skillGroup": "FRONTEND", "jobCount": 3 },
    { "skillCode": "GIT", "skillName": "Quản lý phiên bản Git", "skillGroup": "DEVOPS", "jobCount": 3 },
    { "skillCode": "REST_API", "skillName": "Thiết kế API RESTful", "skillGroup": "ARCHITECTURE", "jobCount": 3 }
  ]
}
```

---

### 2.3 `GET /api/v1/public/jobs/{jobId}` — Public Job Detail & Related Open Jobs

- **Auth / Policy**: `PolicyAccessType.PUBLIC` (`permitAll()`), `methodScoped = false`.
- **Path Variable**: `jobId` (`Long`). Non-numeric path value (e.g., `/api/v1/public/jobs/abc`) -> `400 VALIDATION_ERROR` via `MethodArgumentTypeMismatchException`.
- **Visibility & Anti-Probing `404` Rule (Locked: `"code": "NOT_FOUND"`)**:
  - `jobId <= 0`, `DRAFT` (e.g. dev seed `id = 11`), `EXPIRED` (`deadline <= now(clock)`, e.g. dev seed `id = 12`), jobs belonging to a `LOCKED` company, closed/other status, or nonexistent ID MUST all throw `ResourceNotFoundException` and return an **indistinguishable, byte-identical `404`** `ErrorResponse` with `"code": "NOT_FOUND"` (consistent with `GET /api/v1/jobs/{jobId}`, `GlobalExceptionHandler`, and `docs/conventions.md` §1.2; `JOB_NOT_FOUND` is explicitly NOT used).

#### Response Schema (`200 OK`) — `PublicJobDetailDto`

- `id` (`Long`)
- `title` (`String`)
- `companyId` (`Long`, nullable)
- `companyName` (`String`, always from `jobs.company_name`)
- `companyLogoUrl` (`String`, nullable — populated from `companies.logo_url` ONLY when `company` is `ACTIVE` AND `companies.name` matches `jobs.company_name` under `NFC + trim + equalsIgnoreCase`; otherwise `null`)
- `location` (`String`, nullable)
- `salaryRange` (`String`, nullable)
- `deadline` (`OffsetDateTime`, ISO 8601)
- `createdAt` (`OffsetDateTime`, ISO 8601)
- `description` (`String`, nullable)
- `requiredSkills` (`List<JobSkillRequirementDto>`): `{ skillCode, skillName, requiredLevel, mandatory }`
- `company` (`PublicCompanySummaryDto`, nullable when `companyId == null`, row missing in `companies`, or `companies.name` differs from `jobs.company_name` under `NFC + trim + equalsIgnoreCase`): `{ id, name, logoUrl, industry, size, city, address, website, description }`
- `relatedJobs` (`List<PublicJobSummaryDto>`, up to 4 open jobs `id != jobId` with `status = 'APPROVED' AND deadline > now(clock)` and non-`LOCKED` company, sharing >= 1 `skillCode` or same `location`, sorted deterministically `createdAt DESC, id DESC`; empty array `[]` if none; each item also sets `companyLogoUrl = null` on name mismatch)

##### Example 1: Dev Seed `GET /api/v1/public/jobs/1` (`V12` `'Rikkeisoft'` != `V10` `'Công ty Cổ phần Công nghệ Nam Phương'` -> `company: null`, `companyLogoUrl: null`)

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
  "createdAt": "2026-11-01T08:00:00Z",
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
      "id": 3,
      "title": "Backend Engineer (Spring Boot)",
      "companyId": 3,
      "companyName": "VTI Group",
      "companyLogoUrl": null,
      "location": "Hà Nội",
      "salaryRange": "18 - 30 triệu",
      "deadline": "2027-12-31T16:59:59Z",
      "createdAt": "2026-11-01T08:00:00Z",
      "requiredSkills": [
        { "skillCode": "JAVA", "skillName": "Lập trình Java", "requiredLevel": 80, "mandatory": true },
        { "skillCode": "SPRING_BOOT", "skillName": "Framework Spring Boot", "requiredLevel": 75, "mandatory": true },
        { "skillCode": "REST_API", "skillName": "Thiết kế API RESTful", "requiredLevel": 75, "mandatory": true },
        { "skillCode": "SQL", "skillName": "Cơ sở dữ liệu & SQL", "requiredLevel": 70, "mandatory": false }
      ]
    }
  ]
}
```

##### Example 2: Matching-Name `ACTIVE` Company (`companies.name` == `jobs.company_name` via `NFC + trim + equalsIgnoreCase`)

When an `ACTIVE` company's profile name matches `jobs.company_name`, `companyLogoUrl` and `company` are populated with the public summary fields:

```json
{
  "id": 101,
  "title": "Kỹ sư Java Spring Boot",
  "companyId": 10,
  "companyName": "Công ty Cổ phần Công nghệ Nam Phương",
  "companyLogoUrl": "https://res.cloudinary.com/rikkei-jobs/image/upload/v1/companies/namphuong.png",
  "company": {
    "id": 10,
    "name": "Công ty Cổ phần Công nghệ Nam Phương",
    "logoUrl": "https://res.cloudinary.com/rikkei-jobs/image/upload/v1/companies/namphuong.png",
    "industry": "Công nghệ thông tin",
    "size": "51-200",
    "city": "Hà Nội",
    "address": "Tầng 8, Tòa nhà Sông Đà, Đường Phạm Hùng, Quận Nam Từ Liêm",
    "website": "https://company-a.rikkeijobs.test",
    "description": "Doanh nghiệp phát triển nền tảng phần mềm, dịch vụ đám mây và giải pháp dữ liệu cho khách hàng doanh nghiệp tại Việt Nam."
  }
}
```

---

## 3. Error Contract (`ErrorResponse`)

All errors follow `com.rikkei.jobs.common.dto.ErrorResponse` (`{"code":"...","message":"..."}`) via `GlobalExceptionHandler`:

| HTTP Status | `code` | Trigger Conditions | Example JSON Body |
|---|---|---|---|
| `400 Bad Request` | `VALIDATION_ERROR` | `page < 1`, `size < 1` or `size > 50`, `sort` not in `{newest, deadline_asc}`, `q` > 120 chars, `location` > 120 chars, `skillCode` count > 10 / invalid format / unknown code, non-numeric `jobId` | `{"code":"VALIDATION_ERROR","message":"Tham số tìm kiếm hoặc phân trang không hợp lệ"}` |
| `404 Not Found` | `NOT_FOUND` *(locked at Gate A2)* | `jobId <= 0`, `DRAFT` job, `EXPIRED` job (`deadline <= now(clock)`), job belonging to a `LOCKED` company, closed status, or unknown `jobId` (byte-identical body for all via `ResourceNotFoundException`) | `{"code":"NOT_FOUND","message":"Không tìm thấy JD đang tuyển dụng"}` |
| `405 Method Not Allowed` | `METHOD_NOT_ALLOWED` | `POST`/`PUT`/`PATCH`/`DELETE` on `/api/v1/public/jobs`, `/facets`, or `/{jobId}` (`methodScoped = false`) | `{"code":"METHOD_NOT_ALLOWED","message":"Phương thức POST không được hỗ trợ"}` |
| `429 Too Many Requests` | `RATE_LIMITED` | Client IP exceeds `app.public-api.rate-limit.max-requests-per-ip` within window; includes `Retry-After` response header (seconds) | `{"code":"RATE_LIMITED","message":"Bạn gửi quá nhiều yêu cầu, vui lòng thử lại sau"}` |

---

## 4. Forbidden Fields Checklist (Zero Exposure Guarantee)

The following fields MUST NEVER appear at **any JSON nesting level** (root object, `items[*]`, `company`, `relatedJobs[*]`, `facets`, or error bodies) under `/api/v1/public/**`:

- **Company internal / sensitive fields**: `taxCode`, `tax_code`, `createdBy`, `created_by`, `logoPublicId`, `logo_public_id`, `version`, `status` (company `ACTIVE`/`LOCKED` status; note `jobs.status` is also omitted from public DTOs since all returned jobs are guaranteed open `APPROVED`).
- **Identity / User / Staff / Mentor / HR / Candidate PII**: `userId`, `actorId`, `mentorId`, `hrId`, `staffId`, `candidateId`, `email`, `phone`, `fullName`, `passwordHash`, `lmsUserId`.
- **Recruitment / Assessment / AI private data**: `applications`, `applicationCount`, `appliedByMe`, `interviewRounds`, `cvSnapshot`, `skillScores`, `evaluations`, `score`, `explanation`.

Phase B MUST include an automated integration test (`assertNoForbiddenKeysRecursively`) that traverses the full Jackson `JsonNode` tree of `/api/v1/public/jobs`, `/api/v1/public/jobs/facets`, and `/api/v1/public/jobs/{jobId}` and fails if any key in the checklist appears anywhere in the payload.

---

## 5. Explicit Limitations (No Migration, No Invented Fields)

1. **No Flyway Migration (`V27` Max)**:
   - Open PRs already occupy versions `V28` through `V36`. Round A2 introduces **zero Flyway migrations**.
2. **Accent-Insensitive Keyword Search (`q`) Without Migration/Extension & Residual Index Limitation**:
   - PostgreSQL extensions `unaccent` and `pg_trgm` are NOT installed in existing migrations (`V1`–`V27`).
   - To deliver Vietnamese accent-insensitive search (`"ky su"` matching `"Kỹ sư"`, `"da nang"` matching `"Đà Nẵng"`) **without** any Flyway migration or extension (Gate A2 Condition 4), `q` uses PostgreSQL's built-in `translate(lower(...), PG_TRANSLATE_FROM, PG_TRANSLATE_TO)` (134-character mapping: `67` Vietnamese lowercase + `67` Vietnamese uppercase -> ASCII lowercase `a..d`, including `đ`/`Đ` -> `d`), paired with Java `Normalizer.Form.NFC` -> `.toLowerCase(Locale.ROOT)` -> 67-char folding / combining-mark strip -> `!`, `%`, `_` escaping and parameterized `LIKE ... ESCAPE '!'`.
   - **Residual Limitations**:
     1. **No functional/GIN `pg_trgm` index without migration**: `translate(lower(...)) LIKE '%...%'` cannot use a standard B-Tree index; queries rely on the `idx_jobs_status_deadline` pre-filter (`status = 'APPROVED' AND deadline > now`) and server-side pagination bound (`size <= 50`).
     2. **NFC storage assumption**: PostgreSQL `translate()` operates on precomposed UTF-8 (NFC) characters in `jobs.title` and `jobs.company_name` (verified on `postgres:18.6-alpine` with `V12` dev seed and standard UTF-8 input).
   - **Follow-up path**: If a future scale milestone requires `pg_trgm` GIN or functional expression indexes, a separate Team-Lead-approved Flyway migration (`>= V37`) would be required.
3. **No Invented Filter Columns (`D4`)**:
   - Inspecting `V11__jobs_and_recommendations.sql` and `Job.java` confirms `jobs` has columns: `id`, `title`, `company_id`, `company_name`, `location`, `salary_range`, `status`, `deadline`, `description`, `created_at`, `updated_at`.
   - Columns such as `workMode` (remote/onsite), `experienceLevel`, or `category` do NOT exist in DB and therefore MUST NOT be offered as query parameters, facets, or response fields.

---

## 6. Security & Independent Rate-Limiting Design

### 6.1 `RoutePolicyRegistry` Declaration Order

Add to `com.rikkei.jobs.common.security.RoutePolicyRegistry.POLICIES` (immediately after existing public routes, with literal paths **strictly before** parameterized `{jobId}`):

```java
RoutePolicy.publicRoute(
        HttpMethod.GET,
        "/api/v1/public/jobs",
        false,
        false,
        false,
        "Public paginated job search"),
RoutePolicy.publicRoute(
        HttpMethod.GET,
        "/api/v1/public/jobs/facets",
        false,
        false,
        false,
        "Public open-job location and skill facets (declared BEFORE /{jobId})"),
RoutePolicy.publicRoute(
        HttpMethod.GET,
        "/api/v1/public/jobs/{jobId}",
        false,
        false,
        false,
        "Public approved non-expired job detail"),
```

- `SecurityConfig` consumes `POLICIES` in order and keeps `.anyRequest().denyAll()` at the end.
- CSRF remains disabled globally (`SessionCreationPolicy.STATELESS`); public routes are `GET`-only.
- Existing `GET /api/v1/jobs/{jobId}` (`AUTHENTICATED_ANY`) remains untouched.

### 6.2 Independent `PublicRateLimiter` (`com.rikkei.jobs.common.security`)

- **Why independent from `AuthRateLimiter`**:
  - `identity/**` is outside Phase B's allowed paths, and `AuthRateLimitProdValidator` enforces `APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS` / `TRUSTED_PROXIES` for `app.security.rate-limit.*` in `prod` tests.
  - Putting `PublicRateLimiter`, `PublicRateLimitProperties`, `PublicRateLimitInterceptor`, and `PublicRateLimitWebConfig` inside `com.rikkei.jobs.common.security` leaves `identity/**` and `AuthRateLimitProdValidator` 100% untouched and preserves existing auth rate-limit buckets and limits.
- **Configuration (`application.yml` — nested strictly inside the single existing `app:` block to satisfy `YamlDuplicateKeyGuardTest`)**:

  ```yaml
  # Nested under the existing single top-level `app:` key in application.yml (never add a second `app:` root key)
    public-api:
      rate-limit:
        enabled: ${APP_PUBLIC_API_RATE_LIMIT_ENABLED:true}
        window-seconds: ${APP_PUBLIC_API_RATE_LIMIT_WINDOW_SECONDS:60}
        max-requests-per-ip: ${APP_PUBLIC_API_RATE_LIMIT_MAX_REQUESTS:120}
        trust-proxy-headers: ${APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS:false}
        trusted-proxies: ${APP_SECURITY_RATE_LIMIT_TRUSTED_PROXIES:}
  ```

  - **Gate A2 Condition 1 Alignment**:
    - Directly reuses `APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS` (default `false`) and `APP_SECURITY_RATE_LIMIT_TRUSTED_PROXIES` (default empty) already passed to `backend` by `docker-compose.yml` (`172.28.0.0/16` fallback).
    - **Zero edits** to `docker-compose.yml`, `.env.example`, `identity/**`, or existing `AuthRateLimiter` / `AuthRateLimitProdValidator` login limits.
    - `application-prod.yml` inherits `app.public-api.rate-limit.*` cleanly, and all `@ActiveProfiles("prod")` integration tests (`SecurityHardeningIntegrationTest`, etc.) already supply `APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true` and `APP_SECURITY_RATE_LIMIT_TRUSTED_PROXIES=127.0.0.1` without startup failure.
- **Algorithm**: Fixed-window `Clock`-injected counter with `ReentrantLock` and `LinkedHashMap` capped at `MAX_BUCKETS = 10_000` (O(1) expired-head eviction then eldest eviction, identical security properties to `AuthRateLimiter`). Ignores `X-Forwarded-For` unconditionally; reads single-value `X-Real-IP` (normalized via `InetAddress.ofLiteral(...)`) ONLY when `trustProxyHeaders == true` and peer `remoteAddr` matches `trustedProxies` CIDR/IP. On limit exceeded: sets `Retry-After` header and throws `RateLimitException` -> `429 RATE_LIMITED`.
- **Live Docker Stack Proof Plan (Gate API)**:
  - Because `.env.example` sets `APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=false`, the Compose verification stack starts with `APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true` alongside `--env-file .env.example` (inheriting `APP_SECURITY_RATE_LIMIT_TRUSTED_PROXIES=172.28.0.0/16` from `docker-compose.yml`), without modifying Compose or `.env*` files.
  - **Proof 1 (Trusted Proxy `172.28.0.0/16` -> Backend)**: Send `120` requests with `X-Real-IP: 203.0.113.10` (`200 OK`), request `#121` with same `X-Real-IP` and a forged `X-Forwarded-For: 198.51.100.99` -> `429 RATE_LIMITED` + `Retry-After` (proving forged `X-Forwarded-For` cannot bypass), then a request with `X-Real-IP: 203.0.113.20` -> `200 OK` (proving distinct clients are counted separately).
  - **Proof 2 (Through Nginx `:3000`)**: `nginx.conf` sets `proxy_set_header X-Real-IP $remote_addr;`, overwriting client-spoofed `X-Real-IP` and `X-Forwarded-For` headers so rotating spoofed headers at `:3000` still hits `429 RATE_LIMITED` after `120` requests.

---

## 7. Query Plan & Index Audit (Without Flyway Migration)

| Query / Operation | Indexes Available (`V9`, `V11`, `V1`) | Expected Execution Plan & N+1 Safeguard |
|---|---|---|
| Open jobs count & page (`status = 'APPROVED' AND deadline > :now`) | `idx_jobs_status_deadline (status, deadline)`, `jobs_pkey (id)` | `Index Scan` on `idx_jobs_status_deadline` for base visibility. `deadline_asc` aligns with second index key (`Sort` minimal); `newest` (`createdAt DESC, id DESC`) performs bounded Top-N sort on matching rows. |
| `skillCode` filter (`EXISTS (SELECT 1 FROM JobSkill js WHERE js.jobId = j.id AND js.skillCode = :code)`) | `idx_job_skills_code (skill_code)`, `idx_job_skills_job_id (job_id)` | Intra-module semi-join using `idx_job_skills_job_id` / `idx_job_skills_code`. Zero cross-module SQL join. |
| `q` keyword (`translate(lower(title), ...) LIKE :pat ESCAPE '!' OR translate(lower(companyName), ...) LIKE :pat ESCAPE '!'`) | Filtered after `idx_jobs_status_deadline` | Accent-insensitive without migration/extension; leading `%` cannot use B-Tree/GIN `pg_trgm` without a future approved migration; runs only on open non-`LOCKED` `APPROVED` jobs bounded by `size <= 50`. |
| Enrichment (`company` + `job_skills` + `skills` for page) | `companies_pkey (id)`, `idx_job_skills_job_id`, `skills_code_key` | Maximum **5 O(1) queries per search request** regardless of `size` (1 `COUNT`, 1 `SELECT Job` page, 1 batch `companyRepository.findAllById`, 1 batch `jobSkillRepository.findByJobIdIn`, 1 batch `skillCatalogService.findByCodes`). Zero N+1; compatible with `open-in-view: false`. |
| Facets (`GET /api/v1/public/jobs/facets`) | `idx_jobs_status_deadline`, `idx_job_skills_job_id` | 3 O(1) queries: aggregate open-job counts/locations in `company`, aggregate open-job skill counts in `company`, batch `skillCatalogService.findByCodes`. |

---

## 8. Exact Planned Files for Phase B & Test Plan (TDD)

### 8.1 Planned Backend & Doc Edits in Phase B

- **Production code (`company` & `common/security` & `resources`)**:
  1. `backend/src/main/java/com/rikkei/jobs/company/dto/PublicCompanySummaryDto.java` (new record)
  2. `backend/src/main/java/com/rikkei/jobs/company/dto/PublicJobSummaryDto.java` (new record)
  3. `backend/src/main/java/com/rikkei/jobs/company/dto/PublicJobDetailDto.java` (new record)
  4. `backend/src/main/java/com/rikkei/jobs/company/dto/PublicJobFacetsDto.java` (new record, containing `LocationFacetDto` & `SkillFacetDto` or sibling records)
  5. `backend/src/main/java/com/rikkei/jobs/company/repository/JobRepository.java` (extend `JpaSpecificationExecutor<Job>` + JPQL queries for facets and related open jobs)
  6. `backend/src/main/java/com/rikkei/jobs/company/service/PublicJobService.java` (new `@Service @Transactional(readOnly = true)` with injectable `Clock`, `JobRepository`, `JobSkillRepository`, `CompanyRepository`, `SkillCatalogService`)
  7. `backend/src/main/java/com/rikkei/jobs/company/controller/PublicJobController.java` (new `@RestController @RequestMapping("/api/v1/public/jobs")` with Springdoc OpenAPI `@Tag`, `@Operation`, `@ApiResponses` — no `bearerAuth`)
  8. `backend/src/main/java/com/rikkei/jobs/common/config/OpenApiConfig.java` (declare `GroupedOpenApi` `"public-jobs"` at `/api/api-docs/public-jobs` & `/api/api-docs.yaml/public-jobs`, plus an `OpenApiMethodFilter` bean so default `/api/api-docs` keeps the `52` core paths / `56` operations)
  9. `backend/src/main/java/com/rikkei/jobs/common/security/RoutePolicyRegistry.java` (declare 3 `PUBLIC` GET policies, `/facets` before `/{jobId}`, plus `PUBLIC` infra policy `/api/api-docs.yaml/**` for grouped YAML specs)
  10. `backend/src/main/java/com/rikkei/jobs/common/security/PublicRateLimitProperties.java` (new `@ConfigurationProperties("app.public-api.rate-limit")`)
  11. `backend/src/main/java/com/rikkei/jobs/common/security/PublicRateLimiter.java` (new fixed-window `Clock`-injected limiter)
  12. `backend/src/main/java/com/rikkei/jobs/common/security/PublicRateLimitInterceptor.java` & `PublicRateLimitWebConfig.java` (apply strictly to `/api/v1/public/**`)
  13. `backend/src/main/resources/application.yml` (add `app.public-api.rate-limit.*` defaults and `springdoc.swagger-ui.url` / `urls` preserving `url: /api/api-docs`)
- **Documentation updates in Phase B**:
  - `docs/conventions.md` (document the `52` core + `3` `public-jobs` OpenAPI group split)
  - `docs/nt02/permission-matrix.md` (add the 3 `PUBLIC` endpoints, `/api/api-docs.yaml/**`, & ordering invariant)

### 8.2 Phase B Test Plan (Red-Green-Refactor, Testcontainers `postgres:18.6-alpine`)

1. **`RoutePolicyRegistryTest`** (update):
   - Assert `GET /api/v1/public/jobs/facets` appears strictly before `GET /api/v1/public/jobs/{jobId}` and all 3 routes are `PolicyAccessType.PUBLIC` with `devOnly = false` and `methodScoped = false`.
2. **`PublicJobServiceTest` / `PublicJobSearchNormalizerTest`** (unit tests with `MutableClock`):
   - Visibility boundary: `deadline == now` -> hidden/`404`, `deadline == now + 1s` -> visible, `DRAFT` -> hidden/`404`.
   - `LOCKED` company exclusion across list, facets, detail (`404 NOT_FOUND`), and `relatedJobs`; `companyId == null` and missing `companies` row (`id = 3, 4, 5` in `V12`) remain visible with `company = null`, `companyLogoUrl = null`.
   - Company name comparison (`NFC + trim + equalsIgnoreCase`): mismatch sets `company = null` and `companyLogoUrl = null` while preserving `companyName = job.getCompanyName()`; match on `ACTIVE` company populates both `company` and `companyLogoUrl`.
   - `q` normalization: `NFC` folding, 67-char Vietnamese map (`đ`/`Đ` -> `d`), combining-mark stripping, trimming, max length `120` rejection, `%`, `_`, `!` LIKE escaping.
   - `skillCode` repeated + CSV parsing, max `10` limit, unknown code rejection (`400`), AND semantics.
   - `sort` whitelist (`newest`, `deadline_asc`, reject unknown), `page >= 1`, `size` default `20`, max `50`, reject `51` / `0`.
3. **`PublicJobControllerIntegrationTest`** (`@SpringBootTest` + Testcontainers `postgres:18.6-alpine` + `MutableClock`):
   - Anonymous `GET /api/v1/public/jobs`, `/facets`, `/{id}` return `200` with accurate `V12` counts (`10` open jobs; `11` DRAFT and `12` EXPIRED excluded; `jobs/1` returns `company = null`, `companyLogoUrl = null`).
   - Accent-insensitive `q` integration tests against real PostgreSQL `18.6`: uppercase, lowercase, accented, unaccented, `đ`/`Đ`, NFD vs NFC input (`"ky su"` and `"KỸ SƯ"` find `"Kỹ sư"`; `"da nang"` finds `"Đà Nẵng"`), plus `%`, `_`, `!` literal matching and SQL injection payload `' OR 1=1 --`.
   - `LOCKED` company integration tests: create/mark a company `LOCKED` and verify its open `APPROVED` jobs disappear from `/api/v1/public/jobs` (`items` + `totalItems`), `/facets` (`totalOpenJobs`, `closingSoonCount`, `locations`, `skills`), `relatedJobs`, and return **byte-identical `404 NOT_FOUND`** on `/{jobId}`.
   - Company name match vs mismatch integration tests: `ACTIVE` company with matching name (`NFC + trim + equalsIgnoreCase`) returns `company` + `companyLogoUrl`; mismatching name keeps job visible with `company = null` & `companyLogoUrl = null`; `V12` missing `companies` rows (`3, 4, 5`) and `company_id IS NULL` stay visible.
   - Negative security & validation tests:
     - `DRAFT` (`11`), `EXPIRED` (`12`), `LOCKED` company job, unknown (`999999`), non-positive (`0`, `-1`) return **byte-identical `404`** JSON (`"code": "NOT_FOUND"`).
     - `size=51`, `size=0`, `page=0`, `sort=invalid`, `q` > 120 chars, `location` > 120 chars, >10 `skillCode`s, unknown `skillCode`, non-numeric `jobId` -> `400 VALIDATION_ERROR`.
     - **Recursive JSON forbidden-fields assertion**: fail test if ANY key from Section 4 (`taxCode`, `createdBy`, `logoPublicId`, `version`, `email`, `phone`, `userId`, `candidateId`, `applications`, `applicationCount`, `score`, `explanation`, etc.) exists anywhere in response JSON.
     - Unsupported HTTP method (`POST /api/v1/public/jobs`) returns `405 METHOD_NOT_ALLOWED`.
     - Existing `GET /api/v1/jobs/{jobId}` still returns `401` when unauthenticated.
4. **`PublicRateLimiterTest` & `PublicRateLimitIntegrationTest`**:
   - Reads `X-Real-IP` only when `trustProxyHeaders == true` and `remoteAddr` matches `trustedProxies` (`172.28.0.0/16`); ignores `X-Real-IP` from untrusted peers (`10.0.0.5`) and always ignores forged `X-Forwarded-For`; buckets distinct client IPs independently; exceeding limit returns `429 RATE_LIMITED` (`ErrorResponse`) + `Retry-After` header; resets cleanly via `MutableClock`; preserves existing `POST /api/v1/auth/login` rate limit completely unchanged.
5. **Existing Compliance Suites**:
   - `RbacEndpointPolicyCoverageIntegrationTest`, `RbacPermissionMatrixIntegrationTest` (including `/api/v1/public/**` for anonymous + 5 roles), `OpenApiCoverageIntegrationTest`, `SecurityHardeningIntegrationTest`, `YamlDuplicateKeyGuardTest`, and `AuthRateLimitProdValidatorTest` all pass with total backend tests `> 1488` across `> 109` report files.
