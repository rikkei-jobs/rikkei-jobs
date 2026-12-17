# Canonical Candidate-to-JD Skill Matching Specification (`DN-06` / `T0231EE`)

> **Governance Notice**: This document defines the shared `70/30` skill matching formula implemented in `MatchScoreFormula.java` and `JobMatchService.java` (consumed by `DN-06`, and reusable by `DN-03`, `DN-04`, `AI-01`, `DT-01`). **Any modification to the formula weights, rounding, or `belowMinimum` rule requires team-wide agreement.**
>
> **Quy ước chung của nhóm**: Tài liệu này quy định công thức khớp kỹ năng `70/30` dùng chung (`MatchScoreFormula.java`, `JobMatchService.java`). **Mọi thay đổi đối với trọng số, làm tròn hoặc cờ `belowMinimum` phải được thống nhất trên toàn nhóm.**

---

## Part 1: English Specification

### 1. Canonical `70/30` Skill Matching Formula (`MatchScoreFormula`)

Given a Job Description (`jobs`, `job_skills`) and a Candidate (`skill_scores`):

1. **Skill Partitioning**:
   - **Required skills** (`mandatory == true`): $R = [r_1, \dots, r_m]$, count $|R| = m$.
   - **Preferred skills** (`mandatory == false`): $P = [p_1, \dots, p_k]$, count $|P| = k$.
   - Each JD requirement has `skillCode`, display `skill` name, and integer `minScore` (`required_level >= 0`).

2. **Candidate Verified Score Only (`candidateScore`)**:
   - Read **exclusively** `skill_scores.verified_score` exposed via `CandidatePublicService.getVerifiedSkillScores(userId)` (rounded `HALF_UP` from `NUMERIC(5,2)` to `Integer` in `[0, 100]`).
   - If the candidate has no `skill_scores` row for the skill OR `verified_score IS NULL` (including **self-declared `SELF` / `self_score` entries only**): `candidateScore = 0`. Self-declared skills **never** contribute points.

3. **Per-Skill Ratio $r_s \in [0.0, 1.0]$**:
   - If `minScore <= 0`: $r_s = 1.0$ (zero-division guard; trivially satisfied).
   - Otherwise: $r_s = \min\!\left(\dfrac{\text{candidateScore}}{\text{minScore}},\ 1.0\right)$.

4. **Weighted Overall Score (`0..100` integer)**:
   - Let $\bar{r}_R = \frac{1}{|R|} \sum_{s \in R} r_s$ and $\bar{r}_P = \frac{1}{|P|} \sum_{s \in P} r_s$.
   - **Case A (`|R| > 0` and `|P| > 0`)**: $\text{raw} = 70.0 \times \bar{r}_R + 30.0 \times \bar{r}_P$.
   - **Case B (`|R| > 0` and `|P| == 0`, no preferred skills)**: $\text{raw} = 100.0 \times \bar{r}_R$.
   - **Case C (`|R| == 0` and `|P| > 0`, defensive preferred-only JD)**: $\text{raw} = 100.0 \times \bar{r}_P$, `belowMinimum = false`.
   - **Case D (`|R| == 0` and `|P| == 0`, JD has no skills configured)**: `score = 0`, `belowMinimum = false`, `met = []`, `missing = []`.
   - Final rounding & clamp: `score = clamp(0, 100, Math.round(raw))` (`HALF_UP`).

5. **`belowMinimum` Flag & Exact `50%` Boundary**:
   - `belowMinimum = true` if and only if **there exists at least one required skill (`mandatory == true`)** with `minScore > 0` satisfying `candidateScore < 0.5 * minScore`.
   - Evaluated with exact integer arithmetic (`candidateScore * 2L < (long) minScore`) on the **rounded integer `candidateScore`** returned by the API so UI and formula are 100% consistent:
     - `minScore = 70`, `candidateScore = 35` -> `35 * 2 = 70` (not `< 70`) -> `belowMinimum = false`.
     - `minScore = 70`, `candidateScore = 34` -> `34 * 2 = 68 < 70` -> `belowMinimum = true`.
     - `minScore = 75`, `candidateScore = 38` -> `38 * 2 = 76` -> `false`; `candidateScore = 37` -> `37 * 2 = 74 < 75` -> `true`.

6. **`met` and `missing` Breakdown & Deterministic Ordering**:
   - **Met**: `candidateScore >= minScore` (`gap = 0`), sorted by `required DESC, skillCode ASC`.
   - **Missing**: `candidateScore < minScore` (`gap = minScore - candidateScore > 0`), sorted by `required DESC, gap DESC, skillCode ASC`.

---

### 2. Hand-Calculated Examples (Verified 1:1 Against `MatchScoreFormulaTest` & API)

#### Example 1 — `candidate1` + `V12 Job #1` (Dev Seed, Mixed Required & Preferred, `belowMinimum = false`)

- **JD #1 Requirements**:
  - Required: `JAVA (minScore = 75)`, `SPRING_BOOT (minScore = 70)`, `SQL (minScore = 60)`
  - Preferred: `REST_API (minScore = 70)`, `DOCKER (minScore = 60)`
- **`candidate1` Verified Scores (`V4` + startup recompute; `SELF`-only `COMMUNICATION = 70` ignored)**:
  - `JAVA = 80`, `SPRING_BOOT = 80`, `SQL = 80`, `REST_API = 75`, `DOCKER = 0`
- **Calculation**:
  - Required ratios: `JAVA` = $\min(80/75, 1) = 1.0$; `SPRING_BOOT` = $\min(80/70, 1) = 1.0$; `SQL` = $\min(80/60, 1) = 1.0$ -> $\bar{r}_R = (1.0 + 1.0 + 1.0) / 3 = 1.0$.
  - Preferred ratios: `REST_API` = $\min(75/70, 1) = 1.0$; `DOCKER` = $\min(0/60, 1) = 0.0$ -> $\bar{r}_P = (1.0 + 0.0) / 2 = 0.5$.
  - $\text{raw} = 70 \times 1.0 + 30 \times 0.5 = 85.0$ -> **`score = 85`**.
  - Required `50%` checks: `80*2 >= 75`, `80*2 >= 70`, `80*2 >= 60` -> **`belowMinimum = false`**.
- **API Breakdown**:
  - `met`: `[JAVA (80/75), SPRING_BOOT (80/70), SQL (80/60), REST_API (75/70)]`
  - `missing`: `[DOCKER (0/60, gap = 60)]`

#### Example 2 — Required Skill Below `50%` of `minScore` (`belowMinimum = true`)

- **JD Requirements**: Required `[JAVA (80), SPRING_BOOT (80)]`; Preferred `[GIT (50)]`.
- **Candidate Verified Scores**: `JAVA = 30`, `SPRING_BOOT = 60`, `GIT = 50` (and self-only `SQL = 90` -> ignored = `0`).
- **Calculation**:
  - Required ratios: `JAVA` = $30/80 = 0.375$ (`30 * 2 = 60 < 80` -> triggers **`belowMinimum = true`**); `SPRING_BOOT` = $60/80 = 0.75$ -> $\bar{r}_R = (0.375 + 0.75) / 2 = 0.5625$.
  - Preferred ratios: `GIT` = $\min(50/50, 1) = 1.0$ -> $\bar{r}_P = 1.0$.
  - $\text{raw} = 70 \times 0.5625 + 30 \times 1.0 = 39.375 + 30 = 69.375$ -> `Math.round(69.375)` = **`score = 69`**.
- **API Breakdown**:
  - `belowMinimum = true`
  - `met`: `[GIT (50/50)]`
  - `missing`: `[JAVA (30/80, gap = 50), SPRING_BOOT (60/80, gap = 20)]`

#### Example 3 — Required-Only JD (`100%` Weight on Required) & Exact `50%` Boundary (`belowMinimum = false`)

- **JD Requirements**: Required `[JAVA (80), SQL (60)]`; Preferred `[]`.
- **Candidate Verified Scores**: `JAVA = 40` (exact 50%: `40 * 2 = 80`, NOT `< 80`), `SQL = 60`.
- **Calculation**:
  - Required ratios: `JAVA` = $40/80 = 0.5$; `SQL` = $60/60 = 1.0$ -> $\bar{r}_R = (0.5 + 1.0) / 2 = 0.75$.
  - Preferred skills empty -> $\text{raw} = 100 \times 0.75 = 75.0$ -> **`score = 75`**, **`belowMinimum = false`**.
- **API Breakdown**:
  - `met`: `[SQL (60/60)]`
  - `missing`: `[JAVA (40/80, gap = 40)]`

#### Example 4 — `SELF`-Only / Zero Verified Skills (`score = 0`)

- **JD Requirements**: Required `[JAVA (75)]`; Preferred `[DOCKER (60)]`.
- **Candidate Skills**: Only self-declared `JAVA = 90` (`verified_score = NULL`, `verifiedScores = []`).
- **Calculation**:
  - Every `candidateScore = 0`; all ratios = `0.0`; `JAVA` has `0 * 2 < 75` -> **`belowMinimum = true`**, **`score = 0`**.
- **API Breakdown**:
  - `met`: `[]`
  - `missing`: `[JAVA (0/75, gap = 75), DOCKER (0/60, gap = 60)]`

---

### 3. Caching, Concurrency & Invalidation Architecture (`V77__match_scores.sql`)

- **Table Schema (`V77__match_scores.sql`, module `recruitment`)**:
  - `match_scores(job_id BIGINT, user_id BIGINT, score INTEGER CHECK (0..100), detail JSONB, stale BOOLEAN DEFAULT FALSE, computed_at TIMESTAMPTZ)` with `PRIMARY KEY (job_id, user_id)` and scalar IDs (zero cross-module FKs per Rule 14).
  - Partial indexes `idx_match_scores_user_stale (user_id) WHERE stale = FALSE` and `idx_match_scores_job_stale (job_id) WHERE stale = FALSE`.
- **Read-Through & Deadlock-Free Advisory Locks (`JobMatchTxService` + `MatchScoreLockHelper`)**:
  - **Cache hit**: `@Transactional(readOnly = true)` reads `match_scores` by PK `(job_id, user_id)` when `stale = FALSE`, returning stored `{score, detail, computedAt}` with zero write locks.
  - **Cache miss or `stale = TRUE`**: `@Transactional` acquires ordered 2-arg PostgreSQL transaction advisory locks via `MatchScoreLockHelper`: `pg_advisory_xact_lock(0x4D534A42, fold(jobId))` then `pg_advisory_xact_lock(0x4D535553, fold(userId))` (distinct from `CandidateSkillLockService` namespace `0x524B534B`), re-checks freshness under the lock, computes via `MatchScoreFormula`, and executes PostgreSQL atomic `INSERT ... ON CONFLICT (job_id, user_id) DO UPDATE SET score = EXCLUDED.score, detail = EXCLUDED.detail, stale = FALSE, computed_at = EXCLUDED.computed_at`.
- **Synchronous `stale = TRUE` Invalidation (`MatchScoreInvalidationListener`)**:
  - **`JobSkillsChangedEvent(jobId)`** published from `HrJobManagementServiceImpl.replaceSkillsInDb(...)` (covers `PUT /api/v1/jobs/{id}` with skills and `PUT /api/v1/jobs/{id}/skills`) -> acquires `lockJob(jobId)` (`0x4D534A42`) and sets `stale = TRUE WHERE job_id = :jobId` inside the mutating transaction.
  - **`CandidateSkillsChangedEvent(userId)`** published from `SkillRecomputeService.recomputeSkills(userId)` and `ScoreAdjustmentService.adjustScore/removeAdjustment` -> acquires `lockUser(userId)` (`0x4D535553`) and sets `stale = TRUE WHERE user_id = :userId` inside the mutating transaction.

### 4. Separation From Legacy Screening Calculator (`MatchScoreCalculator` / `AI-01`)

- `MatchScoreFormula` (`70/30`, `verified_score` only, `belowMinimum`, `match_scores` cache) is dedicated to `DN-06` (`GET /api/v1/jobs/{id}/match/me`, `GET /api/v1/jobs/{id}/match/{userId}`, and shared `JobMatchPublicService`).
- Legacy `MatchScoreCalculator` (`recruitment/integration/MatchScoreCalculator.java`, `2.0 / 1.0` weighted ratio used by `UT-01`/`UT-02`/`UT-04`) and `JobRecommendationService` (`ai/service/JobRecommendationService.java`, `2.0 / 1.0` ratio used by `AI-01`) remain unchanged in `DN-06` to guarantee zero regression on existing recruitment board badges and recommendation unit tests unless explicitly migrated in a later task.

---

## Phần 2: Đặc tả Tiếng Việt

### 1. Công thức chuẩn `70/30` (`MatchScoreFormula`)

1. **Phân nhóm kỹ năng JD (`job_skills`)**:
   - Nhóm **bắt buộc** (`mandatory = true`): $R = [r_1, \dots, r_m]$.
   - Nhóm **ưu tiên** (`mandatory = false`): $P = [p_1, \dots, p_k]$.
2. **Chỉ lấy điểm đã xác thực (`verified_score`)**:
   - Đọc duy nhất `skill_scores.verified_score` qua `CandidatePublicService.getVerifiedSkillScores(userId)` (đã làm tròn `HALF_UP` về số nguyên `0..100`).
   - Kỹ năng chỉ tự khai (`SELF` / `self_score` khi `verified_score IS NULL`) hoặc không có dữ liệu đều có `candidateScore = 0` (**không được cộng điểm**).
3. **Điểm thành phần từng kỹ năng**:
   - Nếu `minScore <= 0`: tỷ lệ kỹ năng = `1.0` (tránh chia cho `0`).
   - Ngược lại: $\min(\text{candidateScore} / \text{minScore},\ 1.0)$.
4. **Điểm tổng (`0..100`, làm tròn `HALF_UP`)**:
   - Có cả bắt buộc và ưu tiên: `70 * TB(bắt buộc) + 30 * TB(ưu tiên)`.
   - Không có kỹ năng ưu tiên (`|P| = 0`): `100 * TB(bắt buộc)`.
   - Chỉ có kỹ năng ưu tiên (`|R| = 0`): `100 * TB(ưu tiên)`, `belowMinimum = false`.
   - JD chưa cấu hình kỹ năng (`|R| = |P| = 0`): `score = 0`, `belowMinimum = false`, `met = []`, `missing = []`.
5. **Cờ cảnh báo `belowMinimum`**:
   - Bằng `true` khi tồn tại ít nhất một kỹ năng **bắt buộc** có `minScore > 0` mà `candidateScore * 2 < minScore` (dưới `50%` ngưỡng tối thiểu, kiểm tra bằng số nguyên trên `candidateScore` trả ra API; ví dụ `35/70` hay `40/80` đạt đúng `50%` nên `belowMinimum = false`, còn `34/70` hoặc `37/75` thì `belowMinimum = true`).
6. **Phân loại & Sắp xếp `met` / `missing`**:
   - `met` (`candidateScore >= minScore`, `gap = 0`): sắp xếp theo `required DESC, skillCode ASC`.
   - `missing` (`candidateScore < minScore`, `gap = minScore - candidateScore`): sắp xếp theo `required DESC, gap DESC, skillCode ASC`.

### 2. Kiến trúc bộ nhớ đệm (`V77__match_scores.sql`) & Tách biệt bộ tính cũ

- Bảng `match_scores(job_id, user_id, score, detail jsonb, stale, computed_at)` với `PK(job_id, user_id)` thuộc module `recruitment`.
- Đọc hit cache (`stale = FALSE`) chạy `@Transactional(readOnly = true)` không giữ khóa ghi.
- Khi miss cache hoặc `stale = TRUE`, `JobMatchTxService` lấy khóa tư vấn PostgreSQL theo thứ tự cố định qua `MatchScoreLockHelper` (`0x4D534A42` theo `jobId` rồi `0x4D535553` theo `userId`), kiểm tra lại cache và ghi nguyên tử bằng `INSERT ... ON CONFLICT (job_id, user_id) DO UPDATE`.
- Khi kỹ năng JD đổi (`JobSkillsChangedEvent` trong `HrJobManagementServiceImpl.replaceSkillsInDb`) hoặc `skill_scores` của ứng viên đổi (`CandidateSkillsChangedEvent` trong `SkillRecomputeService.recomputeSkills` và `ScoreAdjustmentService.adjustScore`/`removeAdjustment`), `MatchScoreInvalidationListener` chạy đồng bộ trong cùng giao dịch để đặt `stale = TRUE`, bảo đảm gọi lại API luôn ra điểm mới.
- Công thức `DN-06` (`MatchScoreFormula`) được tách riêng khỏi `MatchScoreCalculator` (`2.0 / 1.0` của `UT-01`/`UT-02`/`UT-04`) và `JobRecommendationService` (`2.0 / 1.0` của `AI-01`) để không làm sai lệch bảng sàng lọc hiện hành khi chưa có quyết định gộp toàn nhóm.
