# T023BE4 — DG-03: Chỉ số Năng lực Tổng hợp & Huy hiệu đã Xác thực / Composite Competency Score & Verified Badges

- **Task / PR**: `T023BE4` (`DG-03`, `` `[7/11]` `` `PR #33`)
- **Branch**: `feature/t023be4-Verified-Score` (merged cleanly with `origin/develop`, uncommitted)
- **Target Branch**: `develop`
- **Migrations**: `V61__create_composite_competency_and_badges.sql` (`24` prod), `V62__dev_composite_competency_seed.sql` (`44` dev)
- **Status**: Backend M1 (`+ M1-ReviewerPolish`) **PASS** (`148` classes / `1,833` tests, Spotless `683`, SpotBugs `0/0`, Real LSP `0/0`) | Frontend Direction A M2 (`+ M2-ChallengerFix`) **PASS** (`81` files / `1,001` tests x3 `0 act()`, CSS `31,737 B <= 31,744 B`, Entry JS `90,215 B`, Contrast `149/149`) | E2E M3-E2E **PASS** (`40/40` suites, `413` cases, `3,460` assertions, `20,677` lines) | **`HOST-VERIFIED PASS (2 Batches: 5ff07e97, fc657dcc)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)

---

## Part 1: English

### 1.1. Composite Formula, Manual Overrides & Badge Rules

`DG-03` upgrades candidate competency scoring from single-pool evidence averaging to a source-weighted composite model with target-based overall competency, audited admin score adjustments, and automatic badge granting/revocation:

1. **Per-Skill Composite Score (`CompositeCompetencyService#recomputeComposite`)**:
   - Runs automatically at the end of `SkillRecomputeService#recomputeSkills(userId)`, followed immediately by `BadgeEvaluationService#evaluateUserBadges(userId)`.
   - Evaluates the four verified external sources (`LMS`, `EXAM`, `INTERNSHIP`, `MENTOR`, excluding `SELF`) using dynamic weights from `score_weights` (defaults: `30 / 20 / 25 / 25`):
     `verified_score = sum(sourceScore * w_s) / sum(w_s for sources with verified data)`
   - Each `sourceScore` applies `SkillScoreCalculator.verifiedScore` exclusively to `verified = true` `skill_evidences` of that source (weighted by `skill_evidences.weight` and time decay `1.0` within 1 year / `0.5` older than 1 year).
2. **Overall Competency (`GET /api/v1/profiles/me/competency`, `GET /api/v1/profiles/{userId}/competency`)**:
   - Computes the arithmetic mean of `verified_score` across all skill IDs belonging to the candidate's active `DT-01` target (`candidate_targets`: `POSITION` via `PositionSkillRepository` or `JOB` via `JobQueryService#getJobRequiredSkills` + `SkillCatalogService#findByCodes`, treating unverified target skills as `0.00`).
   - Returns `(null, null)` when the candidate has not selected a target yet.
3. **Admin Manual Score Adjustments (`PUT` / `DELETE /api/v1/admin/users/{id}/skills/{skillId}/score`)**:
   - Active rows in `score_adjustments` (`removed_at IS NULL`) override `skill_scores.verified_score` across every `recomputeSkills` / `recomputeComposite` run until an Admin removes the adjustment via `DELETE`.
   - `ScoreAdjustmentService` validates `userId` and `skillId` (`1..Integer.MAX_VALUE` -> `400 VALIDATION_ERROR` instead of `ArithmeticException`), verifies existence via `IdentityPublicService#existsById` and `SkillCatalogService#findByIds` (`404 NOT_FOUND`), acquires `CandidateSkillLockService#acquireUserLock(userId)`, and calls `saveAndFlush` when closing an existing active adjustment before inserting a new one (preventing partial unique index `uq_score_adjustments_active` collisions).
   - `CompositeCompetencyService#recomputeComposite` merges `existingScores.keySet()` and batch-writes (`saveAll` / `deleteAll`) so removing an adjustment on a `0`-evidence skill clears `verified_score` or deletes the orphan `skill_scores` row cleanly.
4. **Verified Badges (`BadgeEvaluationService#evaluateUserBadges`, `GET /api/v1/profiles/{userId}/badges`)**:
   - Batch-loads `badges`, `SkillCatalogService#findByCodes`, `skill_scores`, `skill_evidences`, `CandidateInternshipProvider#findInternships`, and active `user_badges` once per evaluation (zero N+1 queries).
   - Grants `JAVA_MASTER` (`Java Thành thạo`) when `JAVA verified_score >= 85` across `>= 2` non-`SELF` verified sources; grants `IOC_COMPLETED` (`Hoàn thành IOC`) when any synced internship in `internships` has `final_score >= 7`.
   - Revokes previously active badges (`revoked_at = now`) while preserving grant/revoke audit rows (`ORDER BY granted_at DESC, id DESC`).

### 1.2. Hand-Calculated 3-Source Example (`candidate1.JAVA = 80.33`)

On the `V4`..`V62` dev seed for `candidate1` (`candidate1@rikkeijobs.test`, `user_id = 1`), `JAVA` has verified evidences from 3 sources (`LMS`, `EXAM`, `INTERNSHIP`; `MENTOR` has no data) and default weights `LMS=30`, `EXAM=20`, `INTERNSHIP=25`, `MENTOR=25`:

| Source | Seed Evidences (`V4`) | `sourceScore` | Weight (`w_s`) | `sourceContributions` (`score * w_s / 75`) |
|---|---|---|---|---|
| `LMS` | `JAVA01` (`w=0.7`): `85` (`30d` ago, decay `1.0`) & `60` (`500d` ago, decay `0.5`) -> `(85*0.7 + 60*0.35) / (0.7 + 0.35) = 80.5 / 1.05` | `76.67` | `30` | `30.67` |
| `EXAM` | `EX-JAVA-2026-10` (`w=0.8`): `80` (`10d` ago, decay `1.0`) | `80.00` | `20` | `21.33` |
| `INTERNSHIP` | `PM` `IOC-JB-2026-09` (`w=0.3`): `85` (`14d` ago, decay `1.0`) | `85.00` | `25` | `28.33` |
| **Composite Total** | **Active denominator = `30 + 20 + 25 = 75`** | **`(76.67*30 + 80.00*20 + 85.00*25) / 75 = 6025.10 / 75`** | **`75`** | **`80.33` (`ADVANCED`)** |

Sum of rounded contributions: `30.67 + 21.33 + 28.33 = 80.33`, matching `GET /api/v1/profiles/me/skills` (`JAVA.verifiedScore = 80.33`) verified in `CompositeCompetencyIntegrationTest`.

### 1.3. Flyway (`V61`/`V62`), Rule 14 Seams & `HS-05` Two-Key Privacy

- **Why Renumbered (`V31/V32 -> V61/V62`)**: `origin/develop` already occupies `V1..V60` (`23` prod / `42` dev) with `flyway.out-of-order: false`. Legacy `V31` and `V32` were removed and replaced sequentially by **`V61__create_composite_competency_and_badges.sql`** (**`24` prod**) and **`V62__dev_composite_competency_seed.sql`** (**`44` dev**).
- **Module Boundaries (Rule 14)**: `score_weights`, `badges`, `user_badges`, and `score_adjustments` belong exclusively to `candidate` with zero cross-module physical FKs (`user_id`, `skill_id`, `admin_id` are plain scalars). `CompositeCompetencyService`, `BadgeEvaluationService`, and `ScoreAdjustmentService` communicate cross-module solely via `SkillCatalogService`, `JobQueryService`, `IdentityPublicService`, and `CandidateInternshipProvider` (extended with `BigDecimal finalScore` on `CandidateInternshipView` and populated by `CandidateInternshipProviderImpl` in `internship`).
- **Conflict-Free `V62` Dev Seed**: Verifies `users.id = 1`, `users.id = 8`, `skills`, `score_weights`, and `badges`, and inserts 1 closed historical `score_adjustments` row (`removed_at IS NOT NULL`) for `candidate1` without altering `skill_evidences`, `external_records`, `candidate_targets`, or `candidate_profiles.visibility` baselines. At dev startup, `DevSkillProfileBootstrap` computes `candidate1.JAVA = 80.33` and grants `IOC_COMPLETED` (`V34` `final_score = 8.5 >= 7`).
- **`HS-05` Two-Key Door Privacy**: Both `SkillProfileService` (`/skills`, `/competency`) and `CandidateBadgeService` (`/badges`) enforce `existsByUserIdAndPublicProfileTrueAndVisibility(targetUserId, ProfileVisibility.PUBLIC)` for `HR` (`404 NOT_FOUND` for `PRIVATE`, `PENDING`, `REJECTED`, or cross-candidate reads).

### 1.4. Run Locally & Sample Data (`V62`)

Start a clean Docker Compose stack with `--env-file .env.example`:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for dev seed credentials (`DEV_SEED_PASSWORD`; never store plaintext passwords in docs):

1. Log in as `candidate1@rikkeijobs.test` (`user_id = 1`) and open `/candidate/profile` (`Hồ sơ năng lực`):
   - `JAVA` displays verified score **`80.33`** (`Tốt` / `ADVANCED`) with 3 source contributions (`LMS 30.67`, `EXAM 21.33`, `INTERNSHIP 28.33`).
   - `BadgeStrip` displays **`Hoàn thành IOC`** (earned from `V34` `final_score = 8.5`); clicking opens the portaled `.rj-dialog` modal showing `final_score >= 7/10`.
   - `OverallCompetency` displays `—` until a `DT-01` target is selected on `/candidate/gap-analysis` (`PUT /api/v1/me/target`).
2. Log in as `admin1@rikkeijobs.test` (`ADMIN`) to test manual adjustments (`PUT` / `DELETE /api/v1/admin/users/1/skills/1/score`) and verify `JAVA_MASTER` grant (`>= 85`) and revocation (`< 85`) while preserving badge history.
3. Log in as `hr2@rikkeijobs.test` (`HR`) to verify `200` on `candidate2` (`PUBLIC`) and `404 NOT_FOUND` on `candidate1` (`PRIVATE`) / `candidate3` (`REJECTED`).

### 1.5. API Contract, OpenAPI & Direction A Frontend (`31,737 B` CSS)

- **OpenAPI (`dev` profile only, disabled in `prod`)**: Exposes **`97` paths / `114` operations** on `/api/api-docs` plus **`4` paths / `4` operations** on `/api/api-docs/public-jobs`:
  - `GET /api/v1/profiles/me/competency` (`CANDIDATE` — registered before `/{userId}/competency`)
  - `GET /api/v1/profiles/{userId}/competency` (`CANDIDATE` self only, `HR` `PUBLIC` only)
  - `GET /api/v1/profiles/{userId}/badges` (`CANDIDATE` self only, `HR` `PUBLIC` only)
  - `PUT /api/v1/admin/users/{id}/skills/{skillId}/score` (`ADMIN` -> `204`)
  - `DELETE /api/v1/admin/users/{id}/skills/{skillId}/score` (`ADMIN` -> `204`)
- **Frontend Direction A Upgrade**: Restored `frontend/src/features/candidate/skillProfile.css` (`471` lines from `origin/develop`, rejecting 206 legacy `.sp-*` lines and fake tokens), upgraded `BadgeStrip.tsx`, `SkillItem.tsx`, and `SkillProfilePage.tsx` onto existing `.rj-*` primitives (portaled `.rj-dialog` + `useScrollLock` + focus trap/restore, curated `<Icon />` with `0` emoji, `.rj-surface-card--inset` source contributions, `h1 -> h2 -> h3` heading order, and `AuthContext` guard preserving non-provider tests). Production CSS `gzip -9` remains **`31,737 B`** (`<= 31,744 B`, `+0 B` vs `develop`), Entry JS `gzip -9 = 90,215 B` (`<= 105,000 B`).

### 1.6. Verification Summary

- **Backend (`M1` + `M1-ReviewerPolish`)**: **`148` `*Test.java` classes, `1,833` Maven tests PASS**, Spotless `683` files clean, SpotBugs `0/0`, Real JDT.LS (`21` files, `0/0`) & SpringBoot.LS (`22` files, `0/0`).
- **Frontend (`M2` + `M2-ChallengerFix`)**: `lint` `0`, `typecheck` `0`, Prettier `0`, **`81` Vitest files, `1,001` tests x3 (`3/3` PASS, `0 act()`)**, CSS **`31,737 B`**, Entry JS **`90,215 B`**, `compute-contrast.mjs` **`149/149`**.
- **Docker E2E (`M3-E2E`)**: **`40/40` suites, `413/413` test cases, `3,460/3,460` assertions (`20,677` lines) PASS** (including `e2e/tier1-features/test_composite_competency_badges.test.mjs` `TC-T1-DG03-01..06`: `6` tests, `114` assertions; `TC-T1-DOCS-01..06`; `TC-T2-RBAC-17`).
- **Doc & Config Sync Gates (`M3-Docs`)**: See [VERIFICATION.md](VERIFICATION.md) for raw command outputs.
- **Host `/browser`**: **`HOST-VERIFIED PASS (2 Batches: 5ff07e97, fc657dcc)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; Batch 1 `5ff07e97`: unauth `/candidate/skills -> /login`, Direction A `427` `.rj-*` / `0` emoji/`★`/`×`/`.sp-badge-revoked`, `— /100` before target, `BadgeStrip` `Hoàn thành IOC` + `.rj-dialog` portal `Tab`/`Shift+Tab`/`Escape`/backdrop focus restore, 3-source `Lập trình Java` `80.33` breakdown, `Java Backend Fresher` -> `Chỉ số năng lực chung = 57.84 / 100` `Khá` / `INTERMEDIATE`, recompute `200`; Batch 2 `fc657dcc`: R2 `0` errors, `16/16` matrix `320..1920` + `200%` Light/Dark `0` overflow/overlap including internal blocks at `320/375px`, `staff1` `HS-06` preview parity `sourceContributions` `80.33` `0` email/phone, `/candidate/{learning,cvs,profile}` clean, Swagger UI `/api/docs` `97/114` + `4/4`).

---

## Part 2: Tiếng Việt

### 2.1. Công thức Tổng hợp, Chỉnh tay Admin & Huy hiệu

`DG-03` nâng cấp cách tính điểm năng lực từ gộp chung bằng chứng sang mô hình tổng hợp theo trọng số nguồn, chỉ số năng lực chung theo mục tiêu `DT-01`, chỉnh điểm thủ công có kiểm toán và cơ chế cấp/thu hồi huy hiệu:

1. **Chỉ số tổng hợp từng kỹ năng (`CompositeCompetencyService#recomputeComposite`)**:
   - Chạy ngay cuối `SkillRecomputeService#recomputeSkills(userId)`, tiếp theo là `BadgeEvaluationService#evaluateUserBadges(userId)`.
   - Tính trên 4 nguồn xác thực ngoài `SELF` (`LMS`, `EXAM`, `INTERNSHIP`, `MENTOR`) theo trọng số động trong bảng `score_weights` (mặc định `30 / 20 / 25 / 25`):
     `verified_score = sum(điểm nguồn * w_s) / sum(w_s của các nguồn có dữ liệu xác thực)`
   - `điểm nguồn` áp dụng công thức `SkillScoreCalculator.verifiedScore` (`HS-01`) riêng cho bằng chứng `verified = true` của nguồn đó (trọng số `skill_evidences.weight` và hệ số suy giảm thời gian `1.0` trong 1 năm / `0.5` quá 1 năm).
2. **Chỉ số năng lực chung (`GET /api/v1/profiles/me/competency`, `GET /api/v1/profiles/{userId}/competency`)**:
   - Tính trung bình cộng `verified_score` của các kỹ năng thuộc mục tiêu `DT-01` (`candidate_targets`: `POSITION` hoặc `JOB`, kỹ năng mục tiêu chưa có điểm xác thực tính `0.00`); trả về `(null, null)` nếu ứng viên chưa chọn mục tiêu.
3. **Admin chỉnh tay điểm kỹ năng (`PUT` / `DELETE /api/v1/admin/users/{id}/skills/{skillId}/score`)**:
   - Bản ghi `score_adjustments` đang hiệu lực (`removed_at IS NULL`) giữ nguyên `verified_score` qua mọi lần tính lại cho tới khi Admin gỡ bỏ qua `DELETE`.
   - `ScoreAdjustmentService` kiểm tra `userId`, `skillId` (`1..Integer.MAX_VALUE` -> `400 VALIDATION_ERROR`), xác minh tồn tại qua `IdentityPublicService#existsById` và `SkillCatalogService#findByIds` (`404 NOT_FOUND`), xin khóa `CandidateSkillLockService#acquireUserLock(userId)` và `saveAndFlush` bản ghi cũ trước khi chèn bản ghi mới (tránh lỗi chỉ mục duy nhất `uq_score_adjustments_active`), đồng thời `recomputeComposite` hợp `existingScores.keySet()` và xử lý lô `saveAll`/`deleteAll` để dọn sạch dòng `skill_scores` mồ côi khi `DELETE` trên kỹ năng `0` bằng chứng.
4. **Huy hiệu đã xác thực (`BadgeEvaluationService#evaluateUserBadges`, `GET /api/v1/profiles/{userId}/badges`)**:
   - Nạp lô toàn bộ dữ liệu trước vòng lặp xét huy hiệu (`0` N+1): cấp `JAVA_MASTER` (`Java Thành thạo`) khi `JAVA >= 85` từ `>= 2` nguồn xác thực ngoài `SELF`; cấp `IOC_COMPLETED` (`Hoàn thành IOC`) khi có đợt thực tập `final_score >= 7` qua `CandidateInternshipProvider`.
   - Khi không còn đủ điều kiện, huy hiệu bị thu hồi (`revoked_at = now`) nhưng vẫn giữ nguyên lịch sử cấp/thu hồi (`ORDER BY granted_at DESC, id DESC`).

### 2.2. Ví dụ Tính tay 3 Nguồn (`candidate1.JAVA = 80.33`), Flyway `V61/V62` & Chạy thử

- **Tính tay kỹ năng `JAVA` cho `candidate1` (`user_id = 1`)**:
  - `LMS` (`JAVA01`, `w=0.7`): `(85 * 0.7 * 1.0 + 60 * 0.7 * 0.5) / (0.7 + 0.35) = 80.5 / 1.05 = 76.67` (trọng số nguồn `30` -> đóng góp `76.67 * 30 / 75 = 30.67`).
  - `EXAM` (`EX-JAVA-2026-10`, `w=0.8`): `80.00` (trọng số nguồn `20` -> đóng góp `80.00 * 20 / 75 = 21.33`).
  - `INTERNSHIP` (`PM` `IOC-JB-2026-09`, `w=0.3`): `85.00` (trọng số nguồn `25` -> đóng góp `85.00 * 25 / 75 = 28.33`).
  - Tổng hợp 3 nguồn (`30 + 20 + 25 = 75`): `(76.67*30 + 80.00*20 + 85.00*25) / 75 = 6025.10 / 75 = 80.33` (`30.67 + 21.33 + 28.33 = 80.33`, bậc `ADVANCED` / `Tốt`), khớp hoàn toàn với kết quả API trong `CompositeCompetencyIntegrationTest`.
- **Flyway `V61`/`V62` & Bảo vệ `HS-05`**: Đổi số `V31`/`V32` cũ lên `V61__create_composite_competency_and_badges.sql` (`24` prod) và `V62__dev_composite_competency_seed.sql` (`44` dev, chỉ thêm 1 bản ghi lịch sử `score_adjustments` đã đóng, bảo toàn baseline `HS-01`/`DT-01`/`DT-02`/`DT-03`). Cả `SkillProfileService` và `CandidateBadgeService` đều giữ kiểm tra `is_public = true AND visibility = 'PUBLIC'` cho `HR`.
- **Direction A (`31,737 B` CSS) & Chạy thử**: Khôi phục `skillProfile.css` (`471` dòng từ `origin/develop`), nâng cấp `BadgeStrip.tsx`, `SkillItem.tsx` và `SkillProfilePage.tsx` trên lớp `.rj-*` dùng chung (modal `.rj-dialog` qua `createPortal`, `0` emoji, đóng góp theo nguồn `.rj-surface-card--inset`). Khởi chạy Docker Compose theo mục 1.4; tra cứu mật khẩu mẫu (`DEV_SEED_PASSWORD`) tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (tuyệt đối không ghi mật khẩu văn bản thuần).

### 2.3. Tóm tắt Kiểm chứng & Trạng thái Gate

- **Backend (`M1` + `M1-ReviewerPolish`)**: **`148` lớp `*Test.java`, `1,833` Maven tests PASS**, Spotless `683` files clean, SpotBugs `0/0`, Real JDT.LS (`21` files `0/0`) & SpringBoot.LS (`22` files `0/0`), OpenAPI **`97` paths / `114` operations + `4/4` `public-jobs`**.
- **Frontend Direction A (`M2` + `M2-ChallengerFix`)**: `lint` `0`, `typecheck` `0`, Prettier `0`, **`81` tệp Vitest, `1,001` tests x3 (`3/3` PASS, `0 act()`)**, CSS **`31,737 B`** (`<= 31,744 B`, `+0 B`), Entry JS **`90,215 B`** (`<= 105,000 B`), `compute-contrast.mjs` **`149/149`**.
- **Docker E2E (`M3-E2E`)**: **`40/40` suites, `413/413` test cases, `3,460/3,460` assertions (`20,677` dòng) PASS** (gồm `e2e/tier1-features/test_composite_competency_badges.test.mjs` `TC-T1-DG03-01..06`: `6` tests, `114` asserts; `TC-T1-DOCS-01..06`; `TC-T2-RBAC-17`).
- **Docs & Config Sync (`M3-Docs`)**: Xem chi tiết raw output tại [VERIFICATION.md](VERIFICATION.md).
- **Built-in `/browser`**: **`HOST-VERIFIED PASS (2 Batches: 5ff07e97, fc657dcc)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; Batch 1 `5ff07e97`: unauth `/candidate/skills -> /login`, Direction A `427` `.rj-*` / `0` emoji/`★`/`×`/`.sp-badge-revoked`, `— /100` trước mục tiêu, `BadgeStrip` `Hoàn thành IOC` + `.rj-dialog` portal `Tab`/`Shift+Tab`/`Escape`/backdrop focus restore, phân rã 3 nguồn `Lập trình Java` `JAVA = 80.33`, chọn `Java Backend Fresher` -> `Chỉ số năng lực chung = 57.84 / 100` `Khá`, nút tính lại `200`; Batch 2 `fc657dcc`: R2 `0` lỗi, ma trận `16/16` `320..1920` + zoom `200%` Light/Dark `0` tràn/chồng lấn kể cả bên trong `Chỉ số năng lực chung`/`BadgeStrip`/`Đóng góp nguồn`/`.rj-dialog` ở `320/375px`, `staff1` `HS-06` preview parity `sourceContributions` `80.33` che liên hệ `0` email/phone, hồi quy `/candidate/{learning,cvs,profile}` sạch, Swagger UI `/api/docs` `97/114` + `4/4`).
