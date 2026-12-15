# PR Description — `[DG-03]` T023BE4: Chỉ số Năng lực Tổng hợp & Huy hiệu đã Xác thực

**Proposed PR Title (copy verbatim)**:

```text
[DG-03] T023BE4: Chỉ số năng lực tổng hợp và huy hiệu đã xác thực
```

- **Task Code**: `T023BE4` (`DG-03` — `[Đánh giá năng lực · DG-03] Chỉ số năng lực tổng hợp và huy hiệu đã xác thực`)
- **PR**: `` `[7/11]` `` `PR #33` (`feature/t023be4-Verified-Score` -> `develop`, merged cleanly with `origin/develop`, uncommitted)
- **Verification Status**: Backend M1 (`+ M1-ReviewerPolish`) **PASS** (`148` classes / `1,833` tests, Spotless `683`, SpotBugs `0/0`, Real LSP `0/0`), Frontend Direction A M2 (`+ M2-ChallengerFix`) **PASS** (`81` files / `1,001` tests x3 `0 act()`, CSS `31,737 B <= 31,744 B`, JS `90,215 B`, Contrast `149/149`), Fresh Docker E2E M3-E2E **PASS** (`40/40` suites, `413/413` test cases, `3,460/3,460` assertions, `20,677` lines), Docs/Config Sync **PASS**, and **`HOST-VERIFIED PASS (2 Batches: 5ff07e97, fc657dcc)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`)
- **Detailed Guide**: [`docs/dg-03/README.md`](README.md) | **Verification Evidence**: [`docs/dg-03/VERIFICATION.md`](VERIFICATION.md) | **Round Report (VI)**: [`docs/dg-03/ROUND_REPORT.md`](ROUND_REPORT.md)

---

## Part 1: English

### 1.1. Summary & Architecture

- **Source-Weighted Composite Competency (`CompositeCompetencyService#recomputeComposite`)**:
  - Executes immediately at the end of `SkillRecomputeService#recomputeSkills(userId)`, followed by `BadgeEvaluationService#evaluateUserBadges(userId)`.
  - Computes each skill's `verified_score` across active verified external sources (`LMS`, `EXAM`, `INTERNSHIP`, `MENTOR`, excluding `SELF`) using dynamic `score_weights` (defaults `30 / 20 / 25 / 25`): `sum(sourceScore * w_s) / sum(w_s for sources with verified data)`, where `sourceScore` applies `SkillScoreCalculator.verifiedScore` per source.
  - Computes `OverallCompetency` (`GET /api/v1/profiles/me/competency`, `GET /api/v1/profiles/{userId}/competency`) as the mean across the candidate's `DT-01` target skills (returning `(null, null)` when no target is selected).
- **Admin Manual Score Adjustments (`PUT` / `DELETE /api/v1/admin/users/{id}/skills/{skillId}/score`)**:
  - Active `score_adjustments` (`removed_at IS NULL`) override `skill_scores.verified_score` across recomputes until removed via `DELETE`.
  - Enforces `400 VALIDATION_ERROR` (blank/over-length `reason`, out-of-range score, non-positive or overflowing `skillId`), `404 NOT_FOUND` (missing user/skill via `IdentityPublicService#existsById` & `SkillCatalogService#findByIds`, or missing active adjustment on `DELETE`), `CandidateSkillLockService#acquireUserLock`, `saveAndFlush` before re-inserting under `uq_score_adjustments_active`, and orphan `skill_scores` cleanup on `0`-evidence skills.
- **Verified Badges (`BadgeEvaluationService`, `GET /api/v1/profiles/{userId}/badges`)**:
  - Batch-loads all inputs once per evaluation (zero N+1 queries), grants `JAVA_MASTER` (`JAVA >= 85` from `>= 2` non-`SELF` verified sources) and `IOC_COMPLETED` (`internships.final_score >= 7` via `CandidateInternshipProvider`), revokes badges when criteria drop below threshold (`revoked_at` set, history preserved), and enforces `HS-05` Two-Key Door (`is_public = true AND visibility = PUBLIC`) for `HR` reads (`404 NOT_FOUND` otherwise).

### 1.2. Hand-Calculated 3-Source `JAVA` Example Matching API (`80.33`)

For `candidate1@rikkeijobs.test` (`user_id = 1`) on dev seeds `V4`..`V62` with default weights (`LMS=30`, `EXAM=20`, `INTERNSHIP=25`, `MENTOR=25`, no `MENTOR` data on `JAVA`):

1. **`LMS`** (`JAVA01`, `weight = 0.7`): `85` (`30d` ago -> decay `1.0`) and `60` (`500d` ago -> decay `0.5`) -> `(85*0.7 + 60*0.35) / (0.7 + 0.35) = 80.5 / 1.05 = 76.67` -> weighted contribution `76.67 * 30 / 75 = 30.67`.
2. **`EXAM`** (`EX-JAVA-2026-10`, `weight = 0.8`): `80` (`10d` ago -> decay `1.0`) -> `80.00` -> weighted contribution `80.00 * 20 / 75 = 21.33`.
3. **`INTERNSHIP`** (`PM` `IOC-JB-2026-09`, `weight = 0.3`): `85` (`14d` ago -> decay `1.0`) -> `85.00` -> weighted contribution `85.00 * 25 / 75 = 28.33`.
4. **Composite Result**: `(76.67 * 30 + 80.00 * 20 + 85.00 * 25) / (30 + 20 + 25) = 6025.10 / 75 = 80.33` (`30.67 + 21.33 + 28.33 = 80.33`, `ADVANCED`), matching `GET /api/v1/profiles/me/skills` (`JAVA.verifiedScore = 80.33`) in `CompositeCompetencyIntegrationTest`.

### 1.3. Flyway (`V61`/`V62`), Direction A (`31,737 B` CSS) & How to Run

- **Flyway `V31/V32 -> V61/V62`**: Renumbered sequentially above `V59`/`V60` to **`V61__create_composite_competency_and_badges.sql`** (`24` prod) and **`V62__dev_composite_competency_seed.sql`** (`44` dev, preserving `HS-01`/`DT-01`/`DT-02`/`DT-03` baselines and seeding 1 closed historical `score_adjustments` row for `candidate1`).
- **Direction A Frontend**: Restored `frontend/src/features/candidate/skillProfile.css` (`471` lines from `origin/develop`), rebuilt `BadgeStrip.tsx` (portaled `.rj-dialog`, `useScrollLock`, focus trap/restore, curated `<Icon />`, `0` emoji), `SkillItem.tsx` (`.rj-surface-card--inset` source breakdown & `.rj-badge-info` manual indicator), and `SkillProfilePage.tsx` (`OverallCompetency` card + `BadgeStrip`, `h1 -> h2 -> h3`, non-`AuthProvider` test compatibility, calling `fetchUserSkills` and hiding the recompute button when `userId` targets another profile). CSS `gzip -9` remains **`31,737 B`** (`<= 31,744 B`, `+0 B`), Entry JS `90,215 B` (`<= 105,000 B`).
- **Run Locally & Sample Data (`V62`)**:

```powershell
$env:APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS = "true"
docker compose -p rikkei-jobs --env-file .env.example down -v
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for `DEV_SEED_PASSWORD` (zero plaintext secrets in PR prose):

```bash
CAND_TOKEN=$(curl -s -X POST http://127.0.0.1:8080/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"candidate1@rikkeijobs.test\",\"password\":\"${DEV_SEED_PASSWORD}\"}" \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["accessToken"])')

curl -s http://127.0.0.1:8080/api/v1/profiles/me/skills -H "Authorization: Bearer $CAND_TOKEN"
curl -s http://127.0.0.1:8080/api/v1/profiles/1/badges -H "Authorization: Bearer $CAND_TOKEN"
curl -s http://127.0.0.1:8080/api/v1/profiles/me/competency -H "Authorization: Bearer $CAND_TOKEN"
```

### 1.4. LMS Acceptance Checklist (`DG-03_T023BE4.md`)

| LMS Acceptance Criterion | Status & Evidence |
|---|---|
| PR includes hand-calculated 1-skill example from 3 sources matching API result | **PASS** — `candidate1.JAVA = 80.33` (`LMS 76.67`, `EXAM 80.00`, `INTERNSHIP 85.00`), verified in `CompositeCompetencyIntegrationTest` and E2E `TC-T1-DG03-01` |
| Changing `score_weights` updates composite score | **PASS** — `CompositeCompetencyServiceTest` (`5`), `CompositeCompetencyIntegrationTest` (`50/50/0/0 -> 78.34`), E2E `TC-T1-DG03-02` |
| Meeting threshold grants badge; dropping below revokes badge | **PASS** — `BadgeEvaluationServiceTest` (`3`), `CompositeCompetencyIntegrationTest`, E2E `TC-T1-DG03-03` (`IOC_COMPLETED`, `JAVA_MASTER` grant -> revoke -> history preserved) |
| Admin override without reason -> `400`; with reason -> full audit history | **PASS** — `ScoreAdjustmentServiceTest` (`4`), `CompositeCompetencyIntegrationTest`, E2E `TC-T1-DG03-03..05` (`400 VALIDATION_ERROR`, `404 NOT_FOUND`, 2nd `PUT`, `DELETE` cleanup) |
| PR to `develop`: run guide, sample data, UI check, OpenAPI updated | **PASS** — Run guide, `V62` sample data (zero secrets), OpenAPI **`97/114` + `4/4`** (`OpenApiCoverageIntegrationTest` & `TC-T1-DOCS-01..06`), Direction A CSS **`31,737 B <= 31,744 B`**, **`HOST-VERIFIED PASS (2 Batches: 5ff07e97, fc657dcc)`** |

### 1.5. OpenAPI & Verification Summary

- **OpenAPI (`dev` profile only)**: **`97` paths / `114` operations** on `/api/api-docs` + **`4` paths / `4` operations** on `/api/api-docs/public-jobs` (adds `/api/v1/profiles/me/competency`, `/api/v1/profiles/{userId}/competency`, `/api/v1/profiles/{userId}/badges`, and `PUT`/`DELETE /api/v1/admin/users/{id}/skills/{skillId}/score`).
- **Backend (`M1` + `M1-ReviewerPolish`)**: **`148` `*Test.java` classes, `1,833` Maven tests PASS**, Spotless `683` files clean, SpotBugs `0/0`, Real JDT.LS (`21` files, `0/0`) & SpringBoot.LS (`22` files, `0/0`).
- **Frontend Direction A (`M2` + `M2-ChallengerFix`)**: `lint` `0`, `typecheck` `0`, Prettier `0`, **`81` Vitest files, `1,001` tests x3 (`3/3` PASS, `0 act()`)**, CSS **`31,737 B`** (`<= 31,744 B`, `+0 B`), Entry JS **`90,215 B`** (`<= 105,000 B`), `compute-contrast.mjs` **`149/149`**.
- **Docker E2E (`M3-E2E`)**: **`40/40` suites, `413/413` test cases, `3,460/3,460` assertions (`20,677` lines) PASS**, including `e2e/tier1-features/test_composite_competency_badges.test.mjs` (`6` tests, `114` asserts: `TC-T1-DG03-01..06`), `TC-T1-DOCS-01..06`, and `TC-T2-RBAC-17`.
- **Built-in `/browser`**: **`HOST-VERIFIED PASS (2 Batches: 5ff07e97, fc657dcc)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`):
  - **Batch 1 (`5ff07e97`)**: Unauthenticated `/candidate/skills -> /login`; Direction A (`427` `.rj-*`, `0` emoji/`★`/`×`/`.sp-badge-revoked`); `— /100` before target selection; `BadgeStrip` `Hoàn thành IOC` + portaled `.rj-dialog` (`Tab`/`Shift+Tab`, `Escape`, backdrop -> focus restore); 3-source breakdown for `Lập trình Java` (`JAVA = 80.33`: `LMS 76.67` `30%` `+30.67`, `Bài thi 80` `20%` `+21.33`, `Thực tập IOC 85` `25%` `+28.33`); selecting `Java Backend Fresher` updated `Chỉ số năng lực chung` to `57.84 / 100` (`Khá` / `INTERMEDIATE`), recompute button returned `200`.
  - **Batch 2 (`fc657dcc`)**: Full R2 interactions `0` errors; **`16/16` PASS** matrix (`320..1920` + `200%` zoom `640x450`, Light & Dark, `0` horizontal overflow, `0` overlap across header/`<h1>`/cards and internal `Chỉ số năng lực chung`/`BadgeStrip`/`Đóng góp nguồn`/`.rj-dialog` at `320/375px`); `staff1` `HS-06` preview parity (`sourceContributions`, `80.33`, contact masked `0` email/phone); regressions on `/candidate/{learning,cvs,profile}` clean; Swagger UI `/api/docs` `97` paths / `114` ops + `4/4` `public-jobs`.
- **Doc & Config Sync Gates (`M3-Docs` + `M3-Docs-E2ESync` + `M3-Docs-FinalSync` + `M3-Docs-BrowserPass`)**: `sync-agent-config.mjs --check`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` **PASS**.

---

## Part 2: Tiếng Việt (Tóm Tắt PR)

### 2.1. Tổng Quan Nghiệp Vụ, Ví dụ Tính tay & Hướng Dẫn Chạy

- **Công thức tổng hợp `DG-03`**: `CompositeCompetencyService#recomputeComposite` chạy ngay sau `SkillRecomputeService#recomputeSkills` và nối tiếp bằng `BadgeEvaluationService#evaluateUserBadges`. Điểm mỗi kỹ năng tính từ `LMS` (`30`), `EXAM` (`20`), `INTERNSHIP` (`25`), `MENTOR` (`25`) trong `score_weights`: `sum(điểm nguồn * w_s) / sum(w_s của các nguồn có dữ liệu xác thực ngoài SELF)`. Chỉ số năng lực chung tính trung bình các kỹ năng của mục tiêu `DT-01`.
- **Ví dụ tính tay `candidate1.JAVA = 80.33` khớp API**: `LMS` (`76.67`, trọng số `30` -> `30.67`), `EXAM` (`80.00`, trọng số `20` -> `21.33`), `INTERNSHIP` (`85.00`, trọng số `25` -> `28.33`), tổng `6025.10 / 75 = 80.33` (`30.67 + 21.33 + 28.33 = 80.33`, bậc `ADVANCED`), khớp 100% với `GET /api/v1/profiles/me/skills` trong `CompositeCompetencyIntegrationTest`.
- **Chỉnh tay Admin, Huy hiệu & Bảo vệ `HS-05`**: `PUT`/`DELETE /api/v1/admin/users/{id}/skills/{skillId}/score` giữ nguyên điểm chỉnh tay cho tới khi Admin gỡ bỏ (`400` khi thiếu lý do/tham số sai, `404` khi thiếu user/skill/override, khóa tư vấn + `saveAndFlush` tránh `500` khi chỉnh lần 2, dọn sạch `skill_scores` mồ côi khi `DELETE`). Huy hiệu `JAVA_MASTER` (`JAVA >= 85`, `>= 2` nguồn) và `IOC_COMPLETED` (`final_score >= 7` qua `CandidateInternshipProvider`) được cấp/thu hồi có giữ lịch sử; `HS-05` chặn `HR` với `404` khi hồ sơ chưa `PUBLIC`.
- **Flyway `V61/V62`, Direction A (`31,737 B` CSS) & Chạy thử**: Đánh số lại từ `V31`/`V32` sang `V61`/`V62` (`24` prod / `44` dev, giữ sạch baseline `candidate1`), khôi phục `skillProfile.css` (`471` dòng) và nâng cấp `BadgeStrip.tsx`/`SkillItem.tsx`/`SkillProfilePage.tsx` bằng lớp `.rj-*` (`0` emoji, CSS `31,737 B <= 31,744 B`). Khởi chạy Docker Compose theo mục 1.3; tra cứu `DEV_SEED_PASSWORD` tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile).
- **Trạng thái kiểm chứng**: Backend **`148` classes / `1,833` tests PASS** (gồm `M1-ReviewerPolish`, Spotless `683`, SpotBugs `0/0`, Real LSP `0/0`, OpenAPI **`97` paths / `114` operations + `4/4`**); Frontend **`81` files / `1,001` tests x3 (`0 act()`, gồm `M2-ChallengerFix` `fetchUserSkills` + ẩn nút tính lại)**, CSS **`31,737 B`**, Entry JS **`90,215 B`**, Contrast **`149/149`**; Fresh Docker E2E **`40/40` suites, `413/413` test cases, `3,460/3,460` assertions (`20,677` dòng) PASS** (gồm `test_composite_competency_badges.test.mjs` `6` tests / `114` asserts `TC-T1-DG03-01..06`, `TC-T1-DOCS-01..06`, `TC-T2-RBAC-17`); Docs/Config Sync **PASS**; Antigravity built-in `/browser` **`HOST-VERIFIED PASS (2 Batches: 5ff07e97, fc657dcc)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; Batch 1 `5ff07e97`: unauth `/candidate/skills -> /login`, Direction A `427` `.rj-*` / `0` emoji/`★`/`×`/`.sp-badge-revoked`, `— /100` trước mục tiêu, `BadgeStrip` `Hoàn thành IOC` + `.rj-dialog` portal `Tab`/`Shift+Tab`/`Escape`/backdrop -> focus restore, phân rã 3 nguồn `JAVA = 80.33`, chọn `Java Backend Fresher` -> `Chỉ số năng lực chung = 57.84 / 100` `Khá`, nút tính lại `200`; Batch 2 `fc657dcc`: R2 `0` lỗi, ma trận `16/16` `320..1920` + `200%` Light/Dark `0` tràn/chồng lấn kể cả bên trong `Chỉ số năng lực chung`/`BadgeStrip`/`Đóng góp nguồn`/`.rj-dialog` ở `320/375px`, `staff1` `HS-06` preview parity `sourceContributions` `80.33` che liên hệ `0` email/phone, hồi quy `/candidate/{learning,cvs,profile}` sạch, Swagger UI `97/114` + `4/4`).
