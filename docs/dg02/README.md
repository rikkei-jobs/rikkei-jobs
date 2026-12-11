# DG-02 Technical Documentation — Candidate Self-Assessment vs Measured Skill Comparison

**Round / Task**: Round DG-02 (`T022DB0`)  
**Feature**: Candidate Self-Assessment & Competency Comparison (`Tự đánh giá` / `So sánh`)  
**Dependencies**: HS-01 (Self-Declared Skills), DG-01 (Mentor Evaluation Templates), DT-01 (Candidate Target Position)

---

## Part 1: English (Authoritative Specification)

### 1.1. Purpose & Scope

Round **DG-02** enables candidates to rate their own proficiency across the same competency framework used in mentor evaluations (**DG-01**) and target positions (**DT-01**), then compare those self-ratings directly against verified, system-measured skill scores (`verified_score`).

- **Core Goal**: Help candidates calibrate self-perception against objective competency evidence by surfacing alignment (`MATCH`) and significant divergence (`OVER` or `UNDER` when `|self - measured| > 15.00`).
- **Module Placement**: Backend business logic lives in the `assessment` module (`SelfAssessmentController`, `SelfAssessmentServiceImpl`) and integrates with the `candidate` module strictly through `CandidatePublicService` using immutable DTO records (Rule 14).
- **Frontend Placement**: Embedded exclusively for the candidate viewing their own Skill Profile (`SkillProfilePage.tsx`) under the **"Đánh giá năng lực"** section using Direction A design tokens and shared primitives (`.rj-tabs`, `.rj-dialog`, `.rj-surface-card`, `<Icon />`), featuring two accessible ARIA tabs: **"So sánh"** and **"Tự đánh giá"**.

---

### 1.2. Database Schema & Durability Contract

#### Schema Migrations (`V47` & `V48`)

Production migrations use odd numbers and development seed migrations use even numbers (`V7__evaluation.sql` remains immutable):

1. **`V47__create_self_assessments.sql`** (`backend/src/main/resources/db/migration/`):
   - **Widens `evaluation_templates.context`**: Drops and recreates `chk_evaluation_templates_context` idempotently to allow `'INTERNSHIP'`, `'INTERVIEW'`, and `'SELF_ASSESSMENT'`.
   - **`self_assessments` table** (Module: `assessment`):
     - `id BIGSERIAL PRIMARY KEY`
     - `user_id BIGINT NOT NULL` (plain scalar `BIGINT`, zero cross-module foreign key to `users`)
     - `template_id BIGINT NOT NULL` (`CONSTRAINT fk_self_assessments_template FOREIGN KEY (template_id) REFERENCES evaluation_templates (id)`)
     - `submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
     - Indexes: `idx_self_assessments_user_id (user_id)`, `idx_self_assessments_template_id (template_id)`, `idx_self_assessments_user_submitted (user_id, submitted_at DESC)`.
   - **`self_assessment_scores` table** (Module: `assessment`):
     - `id BIGSERIAL PRIMARY KEY`
     - `assessment_id BIGINT NOT NULL` (`fk_self_assessment_scores_assessment` referencing `self_assessments(id)` with `ON DELETE CASCADE`)
     - `skill_id INTEGER NOT NULL` (`fk_self_assessment_scores_skill` referencing intra-module `skills(id)`)
     - `score INTEGER NOT NULL` (`chk_self_assessment_scores_score`: `CHECK (score >= 0 AND score <= 100)`)
     - `note TEXT` (`chk_self_assessment_scores_note_length`: `CHECK (note IS NULL OR char_length(note) <= 500)`)
     - `CONSTRAINT uq_self_assessment_scores_assessment_skill UNIQUE (assessment_id, skill_id)`
     - Indexes: `idx_self_assessment_scores_assessment_id (assessment_id)`, `idx_self_assessment_scores_skill_id (skill_id)`.
2. **`V48__dev_self_assessment_seed.sql`** (`backend/src/main/resources/db/migration-dev/`):
   - Loaded only in the `dev` profile; seeds the `DEFAULT` `SELF_ASSESSMENT` template and historical comparison data for `candidate2` (see [Section 1.6](#16-sample-data-v48__dev_self_assessment_seedsql)).

> **Migration Numbering & Merge Order Note (F1)**: Open pull requests reserve versions `V35..V46` (`PR 32 HS-05` `V35/V36`, `PR 36 HS-04` `V37/V38`, `PR 37 AI-02` `V39/V40`, `PR 40 DT-02` `V41/V42`, `PR 41 HS-06` `V43/V44`, `PR 43 DT-03` `V45/V46`). Therefore, DG-02 uses `V47`/`V48` and **must be merged after those lower-numbered PRs**, or renumbered again by the Team Lead if another PR claims `V47`/`V48` first. Because Flyway runs without out-of-order migration, the `V35..V46` gap is harmless on a fresh database.

#### Durability & "Latest SELF Evidence Wins" Contract (`SELF` `skill_evidences` -> `SkillRecomputeService` -> `skill_scores.self_score`)

`SelfAssessmentServiceImpl` **never writes directly to `skill_scores`**. Instead, inside a single `@Transactional(rollbackFor = Exception.class)` transaction:

1. **Advisory Lock First**: `SelfAssessmentServiceImpl.submitAssessment` calls `candidatePublicService.acquireCandidateSkillLock(userId)` (`CandidateSkillLockService.acquireUserLock`) **before** checking the 7-day cooldown, preventing concurrent double-submissions from bypassing the 7-day window.
2. **Assessment Persistence**: Inserts the `self_assessments` header (`submittedAt = OffsetDateTime.now(clock)`) and normalized `self_assessment_scores` rows (blank notes stored as `NULL`, non-blank notes trimmed and validated `<= 500` characters).
3. **Canonical Evidence Recording**: Calls `candidatePublicService.recordSelfAssessmentScores(userId, commands)`, which:
   - Acquires the re-entrant per-candidate lock.
   - Deletes prior `EvidenceSource.SELF` rows in `skill_evidences` **only for the submitted `skillIds`** (preserving unrelated `SELF` evidences such as `COMMUNICATION` or `ENGLISH` entered via HS-01).
   - Inserts one `SkillEvidence` row per submitted skill (`source = SELF`, `title = "Tự đánh giá"`, `verified = false`, `weight = 1`, `recordedAt = OffsetDateTime.now(clock)`).
   - Invokes `SkillRecomputeService.recomputeSkills(userId)`.
4. **Single Recompute Formula**: `SkillRecomputeService.applyScores()` derives `skill_scores.self_score` from the `SELF` evidence with the maximum `recordedAt` (`max(recordedAt)`). Because the score is backed by `skill_evidences`, DG-02 self-scores survive nightly syncs, on-open syncs, mentor submissions, and manual recomputes.
5. **Coexistence with HS-01 (`PUT /api/v1/profiles/me/self-skills`)**:
   - **Latest `SELF` evidence wins**: HS-01 (`SelfSkillService.replaceSelfSkills`) replaces all `SELF` `skill_evidences` (`title = "Tự khai"`, `recordedAt = now`) and calls `recomputeSkills`. Calling HS-01 after DG-02 updates `skill_scores.self_score` cleanly without `500` errors or lock conflicts, while historical `self_assessments` records remain intact. Conversely, a subsequent DG-02 submission replaces `SELF` evidences only for the template's skills with newer timestamps.

---

### 1.3. Deterministic Template Resolution Rule

Both `GET /api/v1/me/self-assessment/template` and `POST /api/v1/me/self-assessments` resolve the candidate's active template deterministically on the server (ignoring any client-chosen template mismatch):

1. **Read DT-01 Target Position**: Query `CandidatePublicService.getTargetPositionName(userId)` (`candidate_targets` -> `target_positions`).
2. **Match Active DG-01 `INTERNSHIP` Template**: If a non-blank target name exists, normalize both the target name and each active `INTERNSHIP` template's `position` (`đ -> d`, `Đ -> D`, NFKD decomposition, strip combining diacritical marks, `toLowerCase(Locale.ROOT)`, trim and collapse whitespace). A template matches when its normalized `position` is non-empty and satisfies:
   - Exact match: `normalizedTarget.equals(normalizedPos)`, **or**
   - Word-boundary prefix match: `normalizedTarget.startsWith(normalizedPos + " ")` (for example, `"Java Backend Fresher"` matches template `"Java Backend"`).
   - If multiple `INTERNSHIP` templates match, select the one with the **longest** normalized `position`, breaking ties by **lowest `template.id`**.
3. **Fallback to `DEFAULT` `SELF_ASSESSMENT` Template**: If the candidate has no target position or no `INTERNSHIP` template matches (e.g., a frontend target without a matching `INTERNSHIP` template), select the active `SELF_ASSESSMENT` template whose `position` equals `"DEFAULT"` (case-insensitive, lowest `id` if multiple).
4. **Unconfigured Error**: If neither exists (such as an unseeded `prod` database), throw `ConflictException` -> HTTP `409 Conflict` with code `SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED` (never `500`).

> **Mentor Isolation**: `EvaluationTemplateRepository.findActiveTemplates`, `EvaluationTemplateServiceImpl`, `MentorEvaluationServiceImpl`, and `EvaluationServiceImpl` explicitly exclude/reject `EvaluationContext.SELF_ASSESSMENT` so self-assessment templates never leak into mentor workflows.

---

### 1.4. API Contract Reference

All DG-02 endpoints require an authenticated JWT with role `CANDIDATE` (`RoutePolicyRegistry` + `@PreAuthorize("hasRole('CANDIDATE')")`). Errors follow the unified `ErrorResponse` schema: `{"code": "...", "message": "..."}`.

| Method & Path | Role | Purpose | Request Schema | Success Response | Error Codes |
|---|---|---|---|---|---|
| `GET /api/v1/me/self-assessment/template` | `CANDIDATE` | Resolve active criteria template and 7-day cooldown status for the authenticated candidate | None | `200 OK`: `SelfAssessmentTemplateResponse` (`templateId`, `templateName`, `position`, `lastSubmittedAt`, `nextAvailableAt`, `canSubmit`, `criteria[]` sorted by `criterion.id` asc) | `401 UNAUTHORIZED`<br>`403 FORBIDDEN` / `MUST_CHANGE_PASSWORD`<br>`409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED` |
| `POST /api/v1/me/self-assessments` | `CANDIDATE` | Submit self-assessment scores (`0..100`) and optional notes (`<= 500` chars) for all criteria of the resolved template | `SelfAssessmentRequest`: `{templateId: number, scores: [{skillId: number, score: 0..100, note?: string\|null}]}` | `201 Created`: `SelfAssessmentSubmissionResponse` (`{id, submittedAt}`) | `400 VALIDATION_ERROR` (template mismatch, missing/duplicate/foreign `skillId`, score `< 0` or `> 100`, note `> 500` chars)<br>`401 UNAUTHORIZED`<br>`403 FORBIDDEN` / `MUST_CHANGE_PASSWORD`<br>`409 SELF_ASSESSMENT_TOO_SOON` (with `dd/MM/yyyy`) or `SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED` |
| `GET /api/v1/me/skill-comparison` | `CANDIDATE` | Compare measured (`verified_score`) vs self (`self_score`) for all skills with at least one score, ordered by Vietnamese `Collator` (`skill` asc, then `skillId`) | None | `200 OK`: `SkillComparisonResponse[]` (`[{skillId, skillCode, skill, measured, self, gap, flag}]`) | `401 UNAUTHORIZED`<br>`403 FORBIDDEN` / `MUST_CHANGE_PASSWORD` |

#### Comparison Calculation Rules (`GET /api/v1/me/skill-comparison`)

- **`measured`**: `verified_score` (`BigDecimal`, nullable).
- **`self`**: `self_score` (`BigDecimal`, nullable).
- **`gap`**: `(self - measured)` rounded `HALF_UP` to 2 decimal places when **both** `measured` and `self` are non-null; `null` otherwise.
- **`flag`**:
  - `null` if `gap` is `null`
  - `"OVER"` if `gap > 15.00`
  - `"UNDER"` if `gap < -15.00`
  - `"MATCH"` if `-15.00 <= gap <= 15.00` (exact `+15.00` and `-15.00` are `"MATCH"`)

#### Sample Payloads

**`GET /api/v1/me/self-assessment/template` (`200 OK`)**:

```json
{
  "templateId": 3,
  "templateName": "Tự đánh giá năng lực – Mặc định",
  "position": "DEFAULT",
  "lastSubmittedAt": null,
  "nextAvailableAt": null,
  "canSubmit": true,
  "criteria": [
    {
      "skillId": 1,
      "skillCode": "JAVA",
      "skillName": "Java",
      "description": "Tự đánh giá kiến thức Java Core, OOP và Collections.",
      "weight": 30.00
    }
  ]
}
```

**`POST /api/v1/me/self-assessments` Request & `201 Created` Response**:

```json
{
  "templateId": 3,
  "scores": [
    { "skillId": 1, "score": 85, "note": "Tự tin phần OOP và Collections" },
    { "skillId": 2, "score": 70, "note": null }
  ]
}
```

```json
{
  "id": 2,
  "submittedAt": "2026-12-10T10:15:30Z"
}
```

**`409 Conflict` (`SELF_ASSESSMENT_TOO_SOON`)**:

```json
{
  "code": "SELF_ASSESSMENT_TOO_SOON",
  "message": "Bạn chỉ được tự đánh giá một lần mỗi 7 ngày. Có thể đánh giá lại từ ngày 17/12/2026"
}
```

**`GET /api/v1/me/skill-comparison` (`200 OK` excerpt)**:

```json
[
  {
    "skillId": 8,
    "skillCode": "GIT",
    "skill": "Git & GitHub",
    "measured": 80.00,
    "self": 95.00,
    "gap": 15.00,
    "flag": "MATCH"
  },
  {
    "skillId": 1,
    "skillCode": "JAVA",
    "skill": "Java",
    "measured": 65.00,
    "self": 85.00,
    "gap": 20.00,
    "flag": "OVER"
  }
]
```

---

### 1.5. How to Run Locally

#### 1. Start the Full Docker Stack

Run from the repository root (`rikkei-jobs/`). Always pass `--env-file .env.example` and recreate clean volumes with `down -v` before running `test_self_assessment.test.mjs` (because `candidate1` enters the 7-day cooldown during that suite):

- **Linux / macOS (Bash)**:

  ```bash
  APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true docker compose -p rikkei-jobs --env-file .env.example down -v
  APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
  ```

- **Windows PowerShell**:

  ```powershell
  $env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
  docker compose -p rikkei-jobs --env-file .env.example down -v
  docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
  ```

- **Run Full E2E Suite & Tear Down**:

  ```bash
  node e2e/run-all.mjs
  docker compose -p rikkei-jobs --env-file .env.example down -v
  ```

> **Dev/E2E Rate-Limit Headroom Only**: `.env.example` sets `APP_SECURITY_RATE_LIMIT_LOGIN_MAX_REQUESTS_PER_IP=400` and `APP_SECURITY_RATE_LIMIT_SSO_MAX_REQUESTS_PER_IP=120` so the full 33-suite E2E run (~165 `POST /api/v1/auth/login` and ~57 `POST /api/v1/auth/sso` requests inside a single 60-second window) completes without HTTP `429`. Code and `docker-compose.yml` pass-through defaults remain `160` / `60`, and **production MUST NOT set these headroom overrides**.

#### 2. Access URLs

- **Frontend Web UI**: [http://127.0.0.1:3000](http://127.0.0.1:3000) (sign in as a candidate and open the Skill Profile page to use **"Đánh giá năng lực"**)
- **Backend API Base**: [http://127.0.0.1:8080](http://127.0.0.1:8080)
- **Swagger / OpenAPI Docs**: [http://127.0.0.1:8080/api/docs](http://127.0.0.1:8080/api/docs) (and [http://127.0.0.1:3000/api/docs](http://127.0.0.1:3000/api/docs))

#### 3. Seeded Accounts (Dev Profile)

Do **not** hardcode or duplicate passwords here. Refer to the root [README — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for all seeded account emails, roles, and default development credentials:

- **Candidate 1** (`candidate1@rikkeijobs.test`, `CANDIDATE`): First-time self-assessment testing (`canSubmit = true`).
- **Candidate 2** (`candidate2@rikkeijobs.test`, `CANDIDATE`): Historical comparison states (`OVER`, `UNDER`, `MATCH`, self-only, measured-only) and re-submission (`canSubmit = true`).
- **Non-Candidate Roles** (`hr2@rikkeijobs.test`, `mentor1@rikkeijobs.test`, `staff1@rikkeijobs.test`, `admin1@rikkeijobs.test`): Verify `403 FORBIDDEN` on all 3 DG-02 routes.

---

### 1.6. Sample Data (`V48__dev_self_assessment_seed.sql`)

`V48__dev_self_assessment_seed.sql` seeds the `DEFAULT` `SELF_ASSESSMENT` template (`'Tự đánh giá năng lực – Mặc định'`, criteria: `JAVA` 30%, `SPRING_BOOT` 25%, `SQL` 20%, `GIT` 10%, `TEAMWORK` 15%) and establishes two complementary candidate demo profiles derived from `V4__dev_skill_profile_seed.sql`:

| Account | Seeded DG-02 History | `canSubmit` | What It Demonstrates |
|---|---|---|---|
| `candidate1` (`user_id = 1`) | **None** (0 rows in `self_assessments`) | `true` | Clean first-time submission flow: loads `DEFAULT` template (or `INTERNSHIP` if DT-01 target is set), starts all sliders at `"Chưa chấm"`, submits `201 Created`, transitions to `canSubmit = false` for 7 days, and persists `self_score` across `recompute`. |
| `candidate2` (`user_id = 2`) | **1 historical assessment** (`submitted_at = NOW() - INTERVAL '10 days'`) + 5 `self_assessment_scores` + 5 matching `SELF` `skill_evidences` | `true` | Immediately demonstrates all comparison states without SQL workarounds AND allows immediate re-submission because 10 days > 7-day cooldown. |

#### `candidate2` Seeded Comparison Breakdown

| Skill | `measured` (`V4`) | `self` (`V48`) | `gap` | `flag` | Comparison State Demonstrated |
|---|---:|---:|---:|---|---|
| `JAVA` | `65.00` | `85.00` | `+20.00` | `OVER` | Over-rated (`> +15.00`): `"Tự đánh giá cao hơn thực tế"` |
| `TEAMWORK` | `80.00` | `55.00` | `-25.00` | `UNDER` | Under-rated (`< -15.00`): `"Tự đánh giá thấp hơn thực tế"` |
| `GIT` | `80.00` | `95.00` | `+15.00` | `MATCH` | Exact `+15.00` boundary (`MATCH`): `"Tương đối khớp"` |
| `SPRING_BOOT` | `null` | `70.00` | `null` | `null` | Self-only (no track/bar drawn, displays `"Chưa có dữ liệu đo"`) |
| `SQL` | `null` | `60.00` | `null` | `null` | Self-only (no track/bar drawn, displays `"Chưa có dữ liệu đo"`) |
| `HTML_CSS` | `90.00` | `null` | `null` | `null` | Measured-only (bar drawn, displays `"Chưa có điểm tự đánh giá"`) |
| `JAVASCRIPT` | `88.13` | `null` | `null` | `null` | Measured-only |
| `REACTJS` | `82.06` | `null` | `null` | `null` | Measured-only |
| `OOP` | `65.00` | `null` | `null` | `null` | Measured-only |

*(Note: `candidate2` also retains `COMMUNICATION = 80.00` self-only evidence from `V4`.)*

---

### 1.7. Screenshots

Verified live UI screenshots (captured without raw secrets or real PII) are stored in `docs/dg02/screenshots/`:

| # | Scenario | File | Preview |
|---|---|---|---|
| 1 | Self-Assessment tab (Light theme) | `01-self-assessment-light.png` | ![Self Assessment Light](screenshots/01-self-assessment-light.png) |
| 2 | Self-Assessment tab (Dark theme) | `02-self-assessment-dark.png` | ![Self Assessment Dark](screenshots/02-self-assessment-dark.png) |
| 3 | Comparison tab (Light theme — `OVER`, `UNDER`, `MATCH`, no-measured, no-self) | `03-comparison-light.png` | ![Comparison Light](screenshots/03-comparison-light.png) |
| 4 | Comparison tab (Dark theme) | `04-comparison-dark.png` | ![Comparison Dark](screenshots/04-comparison-dark.png) |
| 5 | 7-day cooldown blocked status panel (`SELF_ASSESSMENT_TOO_SOON`) | `05-too-soon.png` | ![7-Day Cooldown Panel](screenshots/05-too-soon.png) |
| 6 | Accessible confirmation `.rj-dialog` modal before submission | `06-confirm-dialog.png` | ![Confirm Dialog](screenshots/06-confirm-dialog.png) |
| 7 | Mobile `375px` responsive layout (zero horizontal overflow) | `07-mobile-375.png` | ![Mobile 375px](screenshots/07-mobile-375.png) |

---

### 1.8. Known Limitations & Design Notes

1. **7-Day Cooldown Window & Timezone Formatting**: The cooldown enforces an exact `7 x 24h` interval (`lastSubmittedAt.plusDays(7)`) against the injected `java.time.Clock` (`OffsetDateTime` persisted as `TIMESTAMPTZ` in PostgreSQL), while the `dd/MM/yyyy` next-allowed date in both the `409 SELF_ASSESSMENT_TOO_SOON` error message and frontend `formatDisplayDate()` is formatted in `Asia/Ho_Chi_Minh`. Once submitted, a self-assessment cannot be edited during the cooldown period.
2. **HS-01 Overwrite Semantics**: `SkillRecomputeService` computes `skill_scores.self_score` using "latest `SELF` evidence by `recordedAt` wins". Updating self-skills via HS-01 (`PUT /api/v1/profiles/me/self-skills`) replaces all `SELF` `skill_evidences` (`"Tự khai"`) with current timestamps and updates `skill_scores.self_score`, while historical `self_assessments` and `self_assessment_scores` rows remain untouched as an audit trail.
3. **Production Unseeded Behavior**: Because production (`prod`) does not seed skills or evaluation templates, DG-02 endpoints respond cleanly with `409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED` until an administrator/system seeds active `INTERNSHIP` or `DEFAULT` `SELF_ASSESSMENT` templates.
4. **Qualitative Notes Storage**: Per-skill `note` values (`<= 500` chars) are persisted in `self_assessment_scores` for record-keeping, while `GET /api/v1/me/skill-comparison` focuses solely on numeric score gap comparison.

---

## Part 2: Tiếng Việt (Tài Liệu Chi Tiết)

### 2.1. Mục Đích & Phạm Vi (Round DG-02)

Phân hệ **DG-02** cho phép ứng viên tự chấm điểm năng lực của bản thân theo cùng khung tiêu chí đánh giá chuẩn hóa của mentor (**DG-01**) và vị trí mục tiêu (**DT-01**), sau đó đối chiếu trực tiếp điểm tự đánh giá với kết quả đo đã xác minh (`verified_score`) của hệ thống.

- **Mục tiêu cốt lõi**: Giúp ứng viên nhận diện mức độ đánh giá sát thực tế (`MATCH`) hay chênh lệch đáng kể (`OVER` hoặc `UNDER` khi `|self - measured| > 15.00`).
- **Kiến trúc Backend**: Nằm trong module `assessment` (`SelfAssessmentController`, `SelfAssessmentServiceImpl`), giao tiếp với module `candidate` hoàn toàn qua `CandidatePublicService` và DTO record bất biến (tuân thủ Rule 14).
- **Giao diện Frontend**: Tích hợp trực tiếp trong trang Hồ sơ kỹ năng của chính ứng viên (`SkillProfilePage.tsx`) tại khối **"Đánh giá năng lực"** theo chuẩn Direction A (`.rj-tabs`, `.rj-dialog`, `.rj-surface-card`, `<Icon />`), gồm hai tab ARIA chuẩn hóa: **"So sánh"** và **"Tự đánh giá"**.

---

### 2.2. Lược Đồ Cơ Sở Dữ Liệu & Hợp Đồng Bền Vững Dữ Liệu

#### Di Trú Flyway (`V47` & `V48`)

Quy ước đánh số của dự án: migration production dùng số lẻ, seed dev dùng số chẵn (`V7__evaluation.sql` giữ nguyên bất biến):

1. **`V47__create_self_assessments.sql`** (`backend/src/main/resources/db/migration/`):
   - **Mở rộng `evaluation_templates.context`**: Xóa và tạo lại ràng buộc `chk_evaluation_templates_context` theo kiểu idempotent để chấp nhận `'INTERNSHIP'`, `'INTERVIEW'` và `'SELF_ASSESSMENT'`.
   - **Bảng `self_assessments`**: Lưu thông tin lượt nộp (`id`, `user_id BIGINT NOT NULL` vô hướng không tạo FK sang `users`, `template_id` FK tới `evaluation_templates(id)`, `submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`), cùng chỉ mục `(user_id, submitted_at DESC)`.
   - **Bảng `self_assessment_scores`**: Lưu điểm từng kỹ năng (`id`, `assessment_id` FK `ON DELETE CASCADE`, `skill_id` FK nội module tới `skills(id)`, `score INTEGER CHECK (0..100)`, `note TEXT CHECK (note IS NULL OR char_length(note) <= 500)`, ràng buộc duy nhất `(assessment_id, skill_id)`).
2. **`V48__dev_self_assessment_seed.sql`** (`backend/src/main/resources/db/migration-dev/`):
   - Chỉ nạp ở profile `dev`, tạo mẫu mặc định `DEFAULT` `SELF_ASSESSMENT` và dữ liệu lịch sử mẫu cho `candidate2`.

> **Lưu ý về đánh số migration & thứ tự merge (F1)**: Các PR đang mở đã giữ chỗ dải `V35..V46` (`PR 32 HS-05` `V35/V36`, `PR 36 HS-04` `V37/V38`, `PR 37 AI-02` `V39/V40`, `PR 40 DT-02` `V41/V42`, `PR 41 HS-06` `V43/V44`, `PR 43 DT-03` `V45/V46`). Vì vậy DG-02 dùng cặp `V47`/`V48` và **phải được merge sau các PR có số thứ tự thấp hơn**, hoặc được Team Lead đánh số lại nếu có PR khác lấy `V47`/`V48` trước. Do Flyway chạy ở chế độ không cho phép out-of-order, khoảng trống `V35..V46` hoàn toàn vô hại trên cơ sở dữ liệu sạch.

#### Hợp Đồng Bền Vững `SELF` `skill_evidences` -> `SkillRecomputeService` -> `skill_scores.self_score`

`SelfAssessmentServiceImpl` **không bao giờ ghi trực tiếp vào bảng `skill_scores`**. Trong một giao dịch duy nhất `@Transactional(rollbackFor = Exception.class)`:

1. **Khóa tư vấn trước khi kiểm tra**: Gọi `candidatePublicService.acquireCandidateSkillLock(userId)` **trước** khi kiểm tra chu kỳ 7 ngày để chặn triệt để race condition khi gửi song song 2 request.
2. **Lưu phiếu tự đánh giá**: Ghi `self_assessments` (`submittedAt = OffsetDateTime.now(clock)`) và `self_assessment_scores` (`note` rỗng được chuẩn hóa thành `NULL`, chuỗi có nội dung được `trim()` và kiểm tra `<= 500` ký tự).
3. **Ghi nhận bằng chứng `SELF`**: Gọi `candidatePublicService.recordSelfAssessmentScores(userId, commands)` để:
   - Xóa các `skill_evidences` nguồn `SELF` cũ **chỉ cho các `skillId` vừa nộp** (bảo toàn các kỹ năng tự khai khác của HS-01 như `COMMUNICATION`, `ENGLISH`).
   - Thêm mới `SkillEvidence` cho từng kỹ năng (`source = SELF`, `title = "Tự đánh giá"`, `verified = false`, `weight = 1`, `recordedAt = OffsetDateTime.now(clock)`).
   - Gọi `SkillRecomputeService.recomputeSkills(userId)` để tính lại `skill_scores.self_score`.
4. **Ngữ nghĩa "bằng chứng `SELF` mới nhất thắng" (tương thích HS-01)**:
   - `SkillRecomputeService.applyScores()` luôn chọn bằng chứng `SELF` có `recordedAt` lớn nhất để gán vào `skill_scores.self_score`, giúp điểm tự đánh giá DG-02 không bị ghi đè hay mất đi khi chạy đồng bộ định kỳ, đồng bộ khi mở trang hay khi mentor nộp đánh giá.
   - Khi ứng viên gọi HS-01 (`PUT /api/v1/profiles/me/self-skills`), `SelfSkillService.replaceSelfSkills` thay thế toàn bộ `skill_evidences` nguồn `SELF` (`"Tự khai"`) với mốc thời gian mới và tính lại điểm an toàn (không lỗi `500`), trong khi lịch sử `self_assessments` vẫn được giữ nguyên.

---

### 2.3. Quy Tắc Chọn Mẫu Tất Định (Deterministic Template Resolution)

Cả `GET /api/v1/me/self-assessment/template` và `POST /api/v1/me/self-assessments` đều tự xác định mẫu hợp lệ ở phía server:

1. Đọc vị trí mục tiêu **DT-01** (`candidate_targets` -> `target_positions`) qua `CandidatePublicService.getTargetPositionName(userId)`.
2. Nếu có vị trí mục tiêu, chuẩn hóa chuỗi (chuyển `đ -> d`, `Đ -> D`, tách dấu NFKD và loại bỏ dấu thanh, chuyển chữ thường `Locale.ROOT`, gộp khoảng trắng) rồi đối chiếu với các mẫu DG-01 `INTERNSHIP` đang hoạt động (`active = TRUE`):
   - Khớp chính xác (`normalizedTarget.equals(normalizedPos)`) **hoặc** khớp tiền tố theo ranh giới từ (`normalizedTarget.startsWith(normalizedPos + " ")`, ví dụ `"Java Backend Fresher"` khớp `"Java Backend"`).
   - Nếu nhiều mẫu khớp, ưu tiên mẫu có `normalizedPos` dài nhất, sau đó `id` nhỏ nhất.
3. Nếu chưa chọn vị trí mục tiêu hoặc không có mẫu `INTERNSHIP` khớp, dùng mẫu `SELF_ASSESSMENT` đang hoạt động có `position = 'DEFAULT'` (không phân biệt hoa thường, `id` nhỏ nhất).
4. Nếu vẫn không có mẫu nào được cấu hình, trả về `409 Conflict` với mã `SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED` (không trả `500`).

---

### 2.4. Bảng Đặc Tả API

Tất cả endpoint DG-02 chỉ cho phép vai trò `CANDIDATE`:

| Phương thức & Đường dẫn | Vai trò | Mô tả | Mã trạng thái & Mã lỗi |
|---|---|---|---|
| `GET /api/v1/me/self-assessment/template` | `CANDIDATE` | Lấy mẫu tiêu chí tự đánh giá và trạng thái chu kỳ 7 ngày (`lastSubmittedAt`, `nextAvailableAt`, `canSubmit`, `criteria[]`) | `200 OK`, `401 UNAUTHORIZED`, `403 FORBIDDEN` / `MUST_CHANGE_PASSWORD`, `409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED` |
| `POST /api/v1/me/self-assessments` | `CANDIDATE` | Nộp điểm tự đánh giá (`0..100`) và ghi chú tùy chọn (`<= 500` ký tự) cho đầy đủ tiêu chí của mẫu | `201 Created`, `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN` / `MUST_CHANGE_PASSWORD`, `409 SELF_ASSESSMENT_TOO_SOON` (kèm ngày `dd/MM/yyyy`), `409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED` |
| `GET /api/v1/me/skill-comparison` | `CANDIDATE` | Trả danh sách so sánh điểm đo và điểm tự đánh giá, sắp xếp theo `Collator` tiếng Việt (`skill` tăng dần, rồi `skillId`) | `200 OK`, `401 UNAUTHORIZED`, `403 FORBIDDEN` / `MUST_CHANGE_PASSWORD` |

- **Công thức `gap` và `flag`**:
  - `gap = self - measured` (làm tròn `HALF_UP` 2 chữ số thập phân khi có đủ cả hai giá trị; `null` nếu thiếu một trong hai).
  - `flag`: `gap > 15.00` $\rightarrow$ `OVER` (*"Tự đánh giá cao hơn thực tế"*); `gap < -15.00` $\rightarrow$ `UNDER` (*"Tự đánh giá thấp hơn thực tế"*); `-15.00 <= gap <= 15.00` $\rightarrow$ `MATCH` (*"Tương đối khớp"*, tính cả mốc biên đúng `+15.00` và `-15.00`).

---

### 2.5. Hướng Dẫn Chạy Cục Bộ & Dữ Liệu Mẫu

#### Khởi chạy Docker Stack

Chạy tại thư mục gốc `rikkei-jobs/`. Luôn truyền `--env-file .env.example` và dọn sạch volume bằng `down -v` trước khi chạy `test_self_assessment.test.mjs` (do kiểm thử này nộp bài cho `candidate1`, kích hoạt chu kỳ chờ 7 ngày):

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
node e2e/run-all.mjs
docker compose -p rikkei-jobs --env-file .env.example down -v
```

> **Lưu ý Headroom Giới hạn Tần suất (Chỉ dành cho Dev/E2E)**: Tệp `.env.example` đặt `APP_SECURITY_RATE_LIMIT_LOGIN_MAX_REQUESTS_PER_IP=400` và `APP_SECURITY_RATE_LIMIT_SSO_MAX_REQUESTS_PER_IP=120` để toàn bộ 33 suite E2E (~165 lượt `POST /api/v1/auth/login` và ~57 lượt `POST /api/v1/auth/sso` trong một cửa sổ 60 giây) chạy trọn vẹn không gặp `429`. Giá trị mặc định trong code (`AuthRateLimitProperties`) và `docker-compose.yml` giữ nguyên `160` / `60`; **môi trường production tuyệt đối không đặt các biến ghi đè headroom này**.

- **Frontend Web**: [http://127.0.0.1:3000](http://127.0.0.1:3000)
- **Backend API**: [http://127.0.0.1:8080](http://127.0.0.1:8080)
- **Swagger / OpenAPI**: [http://127.0.0.1:8080/api/docs](http://127.0.0.1:8080/api/docs) (hoặc [http://127.0.0.1:3000/api/docs](http://127.0.0.1:3000/api/docs))
- **Tài khoản seed**: Không ghi mật khẩu trực tiếp trong tài liệu này; xem đầy đủ danh sách tài khoản và mật khẩu dev mặc định tại [README gốc](../../README.md#-default-sample-accounts-dev-profile).

#### Dữ Liệu Mẫu (`V48__dev_self_assessment_seed.sql`)

- **`candidate1` (`candidate1@rikkeijobs.test`, `user_id = 1`)**: Không có bản ghi `self_assessments` nào $\rightarrow$ `canSubmit = true` để kiểm thử nộp lần đầu (mọi thanh trượt khởi tạo ở trạng thái `"Chưa chấm"`).
- **`candidate2` (`candidate2@rikkeijobs.test`, `user_id = 2`)**: Có 1 bản ghi lịch sử cách đây `10 ngày` (`> 7 ngày` nên vẫn `canSubmit = true`), thể hiện đầy đủ mọi trạng thái so sánh ngay lập tức:
  - `OVER`: `JAVA` (`self 85` vs `measured 65.00`, `gap = +20.00`)
  - `UNDER`: `TEAMWORK` (`self 55` vs `measured 80.00`, `gap = -25.00`)
  - `MATCH` tại biên `+15.00`: `GIT` (`self 95` vs `measured 80.00`, `gap = +15.00`)
  - Chỉ có tự đánh giá (không vẽ thanh đo, hiển thị `"Chưa có dữ liệu đo"`): `SPRING_BOOT` (`70`), `SQL` (`60`)
  - Chỉ có điểm đo (vẽ thanh đo, hiển thị `"Chưa có điểm tự đánh giá"`): `HTML_CSS` (`90.00`), `JAVASCRIPT` (`88.13`), `REACTJS` (`82.06`), `OOP` (`65.00`).

---

### 2.6. Ảnh Chụp Màn Hình & Giới Hạn Thiết Kế

- **Thư mục ảnh minh họa**: `docs/dg02/screenshots/01-self-assessment-light.png` đến `07-mobile-375.png` (xem bảng chi tiết ở [Mục 1.7](#17-screenshots), hoàn toàn không chứa bí mật hay PII thực).
- **Giới hạn & lưu ý thiết kế**:
  1. Chu kỳ 7 ngày tính chính xác `7 x 24h` theo `Clock` (`TIMESTAMPTZ` UTC), trong khi ngày hiển thị `dd/MM/yyyy` được định dạng theo múi giờ `Asia/Ho_Chi_Minh`. Phiếu đã nộp không thể chỉnh sửa trong 7 ngày.
  2. Do cơ chế "bằng chứng `SELF` mới nhất thắng", việc cập nhật kỹ năng tự khai qua HS-01 (`PUT /api/v1/profiles/me/self-skills`) sẽ cập nhật `skill_scores.self_score` theo lần gọi mới nhất trong khi vẫn giữ nguyên lịch sử bảng `self_assessments`.
  3. Môi trường `prod` không tự seed mẫu đánh giá nên sẽ trả `409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED` cho đến khi có mẫu được cấu hình.
