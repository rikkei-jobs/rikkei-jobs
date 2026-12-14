# Báo cáo Tổng kết Round DG-03 (`ROUND_REPORT.md`)

- **Nhiệm vụ**: `` `[7/11]` `` PR `#33` — Round `DG-03` (`T023BE4`: Chỉ số năng lực tổng hợp và huy hiệu đã xác thực)
- **Trạng thái Git (READ-ONLY)**:
  - Nhánh hiện tại: `feature/t023be4-Verified-Score` (hợp nhất trên nền `origin/develop`), giữ toàn bộ thay đổi **uncommitted** theo quy tắc `R0`/`R1` để Team Lead kiểm tra và commit.
- **Kết luận tổng thể**:
  - Backend (`M1` + `M1-ReviewerPolish`): **PASS** (`148` lớp `*Test.java`, `1,833` Maven tests `0` fail/error/skip, Spotless `683` files clean, SpotBugs `0/0`, Real JDT.LS `21` files `0/0` & SpringBoot.LS `22` files `0/0`, OpenAPI `97` paths / `114` operations + `4/4` `public-jobs`; đã bổ sung test đối chiếu `StaffProfileReviewIntegrationTest` + sửa 2 chú thích `LOW`).
  - Frontend Direction A (`M2` + `M2-ChallengerFix`): **PASS** (`81` tệp Vitest, `1,001` tests x3 `3/3 PASS`, `0 act()`, đã khôi phục `skillProfile.css` `471` dòng từ `origin/develop`, sửa `SkillProfilePage` gọi `fetchUserSkills` và ẩn nút tính lại khi truyền `userId` người khác, Production CSS `gzip -9 = 31,737 B <= 31,744 B`, Entry JS `gzip -9 = 90,215 B <= 105,000 B`, `compute-contrast.mjs` `149/149`).
  - Docs & Config Sync (`M3-Docs` + `M3-Docs-E2ESync` + `M3-Docs-FinalSync`): **PASS** (`sync-agent-config.mjs --check` `175/175`, `validate-agent-config.mjs` `10/10`, `check-gate-sync.mjs`, `check-version-drift.mjs` `34/34`, `markdownlint-cli2` `304` files `0` lỗi, `cspell` `1,275` files `0` lỗi, `git diff --check` exit `0`).
  - Fresh Docker Stack E2E (`M3-E2E`): **PASS** (`40/40` suites, `413/413` test cases, `3,460/3,460` assertions, `20,677` lines; gồm `test_composite_competency_badges.test.mjs` `6` tests / `114` asserts `TC-T1-DG03-01..06`, `TC-T1-DOCS-01..06`, `TC-T2-RBAC-17`).
  - Built-in `/browser`: **`HOST-VERIFIED PASS (2 Batches: 5ff07e97, fc657dcc)`** (`0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`).

---

## 1. Tuân thủ Phase 0 & Nhật ký Re-read (`docs/dg-03/PHASE0_ACK.md`)

- Toàn bộ văn bản chỉ đạo (`PROMPT_BASE_RULES_EN.txt`, `DG-03_T023BE4.md`, `SPEC.md`), cấu hình agent (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`), các quy tắc `.claude/rules/` và kỹ năng áp dụng đã được đọc và ghi nhận tại `docs/dg-03/PHASE0_ACK.md`.
- Nhật ký `Re-read:` đã bổ sung đầy đủ cho Change Group `M1`, `M2`, `M3-Docs`, `M1-Hs06ParityFix`, `M3-Docs-E2ESync`, `M1-ReviewerPolish`, `M2-ChallengerFix`, `M3-Docs-FinalSync` và `M3-Docs-BrowserPass` trong `docs/dg-03/PHASE0_ACK.md`.

---

## 2. Dời Flyway `V31/V32 -> V61/V62` & Gia cố Backend (`M1`)

1. **Dời Flyway (`V31/V32 -> V61/V62`)**: `origin/develop` đã chiếm `V1..V60` (`23` prod / `42` dev) với `flyway.out-of-order = false`. Đã xóa `V31`/`V32` cũ (vốn trùng số và chèn chứng cứ phá baseline `candidate1`), đánh số mới **`V61__create_composite_competency_and_badges.sql`** (`24` prod, 0 khóa ngoại chéo module) và **`V62__dev_composite_competency_seed.sql`** (`44` dev, chỉ seed `1` bản ghi lịch sử `score_adjustments` đã kết thúc, bảo toàn `HS-01`/`DT-01`/`DT-02`/`DT-03`). Đã cập nhật toàn bộ `13` test migration và thêm `CompositeCompetencyMigrationIntegrationTest` (`3` tests).
2. **Sửa lỗi DTO/Entity, Rule 13, Rule 14 & `HS-05`**:
   - Chuyển `ScoreAdjustmentRequest`, `BadgeResponse`, `BadgeRuleDto` sang Java `record` đúng package; bỏ `@IdClass(UserBadgeId.class)` chuyển `UserBadge` sang `@Id BIGSERIAL`; đổi `ScoreAdjustment` sang `BigDecimal` (`scale = 2`) và `Integer skillId`; gỡ `@Repository` trên `candidate/repository/` (`0/22`); đọc `Badge.rule` dạng JSON `String` qua `BadgeRuleParser`.
   - Loại bỏ import chéo module (`Skill`, `SkillRepository`, `JobSkill`, `JobSkillRepository`) bằng `SkillCatalogService`, `JobQueryService`, `IdentityPublicService#existsById` và mở rộng `CandidateInternshipView` (`BigDecimal finalScore`) + `CandidateInternshipProviderImpl` để xét huy hiệu `IOC_COMPLETED` (`final_score >= 7`) chính xác.
   - Bổ sung `CandidateSkillLockService#acquireUserLock` + `saveAndFlush` đóng bản ghi cũ trước khi chèn mới (tránh `500` ở lần `PUT` thứ 2 dưới `uq_score_adjustments_active`), gộp `existingScores.keySet()` + `saveAll`/`deleteAll` trong `recomputeComposite` (xóa sạch `skill_scores` mồ côi khi `DELETE` trên kỹ năng `0` bằng chứng), nạp lô tránh N+1 trong `BadgeEvaluationService`, bổ sung `DELETE /api/v1/admin/users/{id}/skills/{skillId}/score`, bảo vệ `HS-05` `PUBLIC` trên `/competency` và `/badges`, chuẩn hóa OpenAPI `97` paths / `114` operations.
3. **Kiểm chứng Backend & Reviewer Polish (`M1-ReviewerPolish`)**: Cập nhật `6` test `HS-01` theo công thức `DG-03` (`80.33`, `84.07`, `83.67`, `11.67`, `-25.33`, `GapAnalysisIntegrationTest`), thêm mới `CompositeCompetencyServiceTest` (`5`), `BadgeEvaluationServiceTest` (`3`), `ScoreAdjustmentServiceTest` (`4`), `CompositeCompetencyIntegrationTest` (`3`), bổ sung test đối chiếu `sourceContributions`/`manuallyAdjusted` trong `StaffProfileReviewIntegrationTest` (`+1` test) cùng 2 sửa chú thích test `LOW`, đạt **`148` lớp `*Test.java` / `1,833` Maven tests PASS**, Spotless `683`, SpotBugs `0/0`, Real JDT.LS `21` (`0/0`) & SpringBoot.LS `22` (`0/0`).

---

## 3. Bảng Kiểm kê Nâng cấp Giao diện Cũ của PR `#33` -> Direction A `.rj-*` (`M2`)

| Hạng mục nâng cấp | Giao diện cũ của PR `#33` (`HEAD`) | Giao diện mới Direction A (`M2`) | Trạng thái |
|---|---|---|---|
| **Stylesheet & Ngân sách CSS** | `skillProfile.css` giữ CSS legacy tiền-`UIUX-REDESIGN` + thêm `206` dòng `.sp-*` dùng token giả (`--rj-color-divider`, `--rj-color-surface`, `--rj-color-border`, `--rj-color-text`) | Khôi phục nguyên vẹn `skillProfile.css` từ `origin/develop` (`471` dòng, `0` dòng legacy mới); tái sử dụng 100% lớp `.rj-*` trong `components.css`; Production CSS `gzip -9 = 31,737 B <= 31,744 B` (`+0 B`), Entry JS `90,215 B <= 105,000 B` | **PASS** |
| **Vỏ trang `SkillProfilePage.tsx`** | Fork bố cục giấy cũ (`.sp-page-head`, `.sp-layout`, `.sp-aside`, `.sp-skeleton`, `.sp-status`) | Giữ 100% vỏ Direction A của `develop` (`.rj-sp-identity-banner`, `.rj-sp-summary-bar`, `.rj-sp-scale-bar`, `.rj-skill-clusters-grid`, `ListSkeleton`, `ErrorState`, `EmptyState`), tích hợp khối **Chỉ số năng lực chung** (`.rj-kpi-val.rj-mono` + `.rj-badge`) và `BadgeStrip` với `headingLevel === 1 ? 2 : 3`, bảo toàn test không có `AuthProvider`; bản sửa `M2-ChallengerFix` gọi `fetchUserSkills` và ẩn nút tính lại khi truyền `userId` người khác | **PASS** |
| **Dải huy hiệu & Modal `BadgeStrip.tsx`** | Fallback `'★'`, class tự bịa `.rj-sp-badge-revoked`, tự dựng modal không portal/scroll lock/focus trap, nút đóng `'×'` | Map `badge.icon` sang curated `<Icon />` (`award`, `badge-check`, `shield-check`, `0` emoji), `.rj-btn-secondary`/`.rj-btn-quiet` + `.rj-badge.rj-badge-neutral`, modal qua `createPortal(..., document.body)` + `.rj-dialog-backdrop`/`.rj-dialog` + `<h2 className="rj-dialog-title">` + `useScrollLock` + `handleDialogTabTrap` + `restoreDialogFocus` + `<Icon name="x" />` | **PASS** |
| **Đóng góp nguồn & Chỉnh tay `SkillItem.tsx`** | Đổi mất `.rj-list-reset`, dùng class cũ `.sp-source-*`, `.sp-evidence-list` | Giữ `.rj-list-reset` của `develop`, hiển thị **Đóng góp theo nguồn** trong `.rj-surface-card--inset.rj-stack-xs` (`.rj-row-between`, `.rj-mono`) và nhãn chỉnh tay `.rj-badge.rj-badge-info` (`Chỉnh tay` / `Đã chỉnh tay`) | **PASS** |
| **Kiểm thử Frontend & Tương phản** | Chưa kiểm chứng Direction A modal/a11y/heading hierarchy | `SkillProfilePage.test.tsx` (`17` tests) + `BadgeStrip.test.tsx` (`3` tests); Vitest **`81` files / `1,001` tests x3 PASS (`0 act()`)**; `compute-contrast.mjs` **`149/149`** | **PASS** |

---

## 4. Bảng Kết quả Kiểm chứng Tổng thể & Bước tiếp theo

| Cổng / Công cụ | Kết quả thực tế | Số liệu / Bằng chứng |
|---|---|---|
| **Backend (`mvnw spotless:check spotbugs:check clean test`, LSP)** | **PASS** | **`1,833` tests (`148` `*Test.java` classes)** `0` fail/error/skip (`+1` `StaffProfileReviewIntegrationTest`, 2 chú thích `LOW`); Spotless `683` files clean; SpotBugs `0/0`; Real JDT.LS (`21`, `0/0`) & SpringBoot.LS (`22`, `0/0`) |
| **OpenAPI Contract** | **PASS** | `/api/api-docs`: **`97` paths / `114` operations**; `/api/api-docs/public-jobs`: **`4` paths / `4` operations** |
| **Frontend (`Vitest x3`, `build`, `contrast`)** | **PASS** | **`1,001` tests (`81` files)** x3 `3/3 PASS` (`0 act()`, gồm `M2-ChallengerFix` `fetchUserSkills` & ẩn nút tính lại khi truyền `userId`); CSS **`31,737 B`** gzip (`<= 31,744 B`); JS **`90,215 B`** gzip (`<= 105,000 B`); Contrast **`149/149`** |
| **Sync & Doc Linters (`M3-Docs` + `M3-Docs-E2ESync` + `M3-Docs-FinalSync` + `M3-Docs-BrowserPass`)** | **PASS** | `sync-agent-config.mjs --check` (`175/175`), `validate-agent-config.mjs`, `check-gate-sync.mjs`, `check-version-drift.mjs`, `markdownlint-cli2`, `cspell`, `git diff --check` |
| **Fresh Docker Stack E2E (`M3-E2E`)** | **PASS** | **`40/40` suites, `413/413` cases, `3,460/3,460` assertions (`20,677` lines)** PASS; gồm `test_composite_competency_badges.test.mjs` (`TC-T1-DG03-01..06`, `6` tests / `114` asserts), `TC-T1-DOCS-01..06` (`97/114` + `4/4`) và `TC-T2-RBAC-17` |
| **Built-in `/browser` Verification** | **`HOST-VERIFIED PASS (2 Batches: 5ff07e97, fc657dcc)`** | **`0 console.error`**, **`0 pageerror`**, **`0 HTTP 429`**, **`0 HTTP >= 500`**; Batch 1 (`5ff07e97`): unauth `/candidate/skills -> /login`, Direction A (`427` `.rj-*`, `0` emoji/`★`/`×`/`.sp-badge-revoked`), `— /100` trước mục tiêu, `BadgeStrip` `Hoàn thành IOC` + `.rj-dialog` portal (`Tab`/`Shift+Tab`, `Escape`, backdrop -> focus restore), phân rã 3 nguồn `Lập trình Java` (`JAVA = 80.33`: `LMS 76.67` `30%` `+30.67`, `Bài thi 80` `20%` `+21.33`, `Thực tập IOC 85` `25%` `+28.33`), sau chọn `Java Backend Fresher` -> `Chỉ số năng lực chung = 57.84 / 100` (`Khá` / `INTERMEDIATE`), nút tính lại `200`; Batch 2 (`fc657dcc`): R2 `0` lỗi, ma trận **`16/16` PASS** (`320..1920` + zoom `200%` `640x450`, Light & Dark, `0` tràn ngang, `0` chồng lấn header/`<h1>`/thẻ/nội bộ `Chỉ số năng lực chung`/`BadgeStrip`/`Đóng góp nguồn`/`.rj-dialog` ở `320/375px`), `staff1` `HS-06` preview parity (`sourceContributions`, `80.33`, che liên hệ `0` email/phone), hồi quy `/candidate/{learning,cvs,profile}` sạch, Swagger UI `/api/docs` `97` paths / `114` ops + `4/4` `public-jobs` |
