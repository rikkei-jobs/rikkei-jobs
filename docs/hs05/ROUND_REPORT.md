# Báo cáo Tổng kết Round HS-05 (`ROUND_REPORT.md`)

- **Nhiệm vụ**: Round HS-05 — Công khai hồ sơ có đồng ý, cán bộ duyệt hồ sơ (`T022E95`, PR `#32`)
- **Trạng thái Git (READ-ONLY)**:
  - Nhánh hiện tại: `feature/t022e95-profile-visibility` (`HEAD = 1e1ab28`), đang merge uncommitted với `develop` (`MERGE_HEAD = 965efed`, tổ tiên chung `merge-base = 7a5c9f6`).
  - Toàn bộ thay đổi giải quyết xung đột, sửa lỗi, renumber migration, bổ sung test và đồng bộ tài liệu đều giữ **uncommitted** trên đĩa để Team Lead kiểm tra và commit; **`0`** dấu xung đột (`git diff --check` sạch).
- **Kết luận tổng thể**: **ALL PASS** — Gate 1 (`.\check.ps1` `26/26` PASS trong `15m20s`, `./check.sh` `26/26` PASS trong `14m58s`, Fresh Docker E2E lúc `:00` `53.13s`), Gate 2 (Cold-Start Reviewer PASS, Empirical Challenger `100% PASS`), Real Language Servers (`0` diagnostics), và Antigravity Built-in `/browser` (Batch 1 + Batch 2 **ALL PASS**, `0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`); Docker đã dọn sạch **`0/0/0`**.

---

## 1. Tuân thủ Phase 0 & Nhật ký Re-read (`docs/hs05/PHASE0_ACK.md`)

- Trước khi sửa bất kỳ tệp nào, toàn bộ văn bản chỉ đạo (`PROMPT_BASE_RULES_EN.txt`, `SPEC.md`, `ORIGINAL_REQUEST.md`), cấu hình agent (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`), trọn bộ 16 rules (`.claude/rules/01..16`) và toàn bộ skills áp dụng đã được đọc và lập bảng ràng buộc + phương án kiểm chứng độc lập tại `docs/hs05/PHASE0_ACK.md`.
- Nhật ký `Re-read:` đã được ghi đầy đủ trước từng Change Group: `M1` (Phase 0 ACK, DB, merge conflict, BE/IDE fixes), `M2` (FE status sync, Direction A, CSS budget, a11y/focus/pagination), `M3-E2E` (`test_openapi_docs.test.mjs`, `test_profile_visibility.test.mjs`), `M3-Docs` (`10-testing-strategy.md`, `01-architecture-overview.md`, `docs/hs05/*`), `M2-Fix` (`inFlightRef` + `CandidateProfilePage.test.tsx` race fix), `M3-V49-Sync` (đổi số migration `V35/V36 -> V49/V50`), và `M4-Final-Docs` (`e2e/README.md`, `VERIFICATION.md`, `PR_DESCRIPTION.md`, `ROUND_REPORT.md`).

---

## 2. Rà soát Lịch sử PR Cũ, 10 Commit PR `#32` & Hợp đồng Phụ thuộc

### 2.1. Tác động từ các PR đã merge trên `develop`

| PR / Task | Giao cắt & Rủi ro hồi quy đã kiểm tra | Kết luận |
|---|---|---|
| **PR `#10` (`HS-01`), `#30` (`HS-02`), `#31` (`HS-03`)** | Điều kiện HR đọc `/profiles/{userId}/skills`, `/portfolio`, `/files/{id}` chuyển sang kiểm tra đồng thời 2 khóa `is_public = true AND visibility = 'PUBLIC'` (`CandidateProfileRepository#existsByUserIdAndPublicProfileTrueAndVisibility`). `PUT /profiles/me` từ chối `publicProfile = true` bằng `400 VALIDATION_ERROR`. | Đã xác minh không rò rỉ dữ liệu khi `PRIVATE`/`PENDING`/`REJECTED` và tải file portfolio hoạt động đúng khi `PUBLIC`. |
| **PR `#13` (`UT-01`), `#21` (`UT-02`)** | HR xem `/hr/jobs/{jobId}/applications/{id}/cv-snapshot` và `/applications/{id}/cv-snapshot` theo `OwnershipGuard.requireCompanyAccess` trên đơn ứng tuyển hợp lệ. | Đã bảo toàn `200 OK` cho `cv-snapshot` ngay cả khi hồ sơ ứng viên ở trạng thái `PRIVATE`, không làm vỡ luồng tuyển dụng. |
| **PR `#17` (`TT-01`), `#25` (`DG-04`)** | `InternshipServiceImpl` gọi `CandidatePublicService#isProfilePublic(userId)`; `ProfileEvaluationServiceImpl` kiểm tra predicate 2 cờ trên `/profiles/{userId}/evaluations`. | Đã nối đúng predicate 2 cờ và kiểm thử qua cả integration test lẫn E2E. |
| **PR `#28` (`DG-02`, `965efed`)** | Đưa vào `V47`/`V48`, Spring Boot `4.2.0`, Flyway `12.11.0`, bỏ `@Repository` khỏi mọi `JpaRepository` interface (`43d299c`), `PropertyPath.of(...)` (`380f542`), và rate-limit headroom dev/E2E (`cb8f7a9`). Gây xung đột `UU` tại `6` tệp và lệch số migration tại `4` tệp test khác. | Đã giải quyết toàn bộ `6` tệp `UU`, cập nhật `4` tệp đếm migration (`18` prod / `32` dev), và đổi HS-05 sang `V49/V50` để tương thích tuần tự với `V47/V48`. |
| **PR `#42` (`UIUX-HS`, `7a5c9f6`)** | Chuẩn hóa `CandidateProfilePage.tsx`, `ProfileInfoSection.tsx`, `candidateProfilePortfolio.css` và nâng trần CSS gzip lên `31,744 B`. | HS-05 giữ nguyên hoàn toàn cấu trúc `ProfileInfoSection.tsx` của `UIUX-HS`, đồng bộ badge 4 trạng thái và tinh gọn CSS `.hs05-*` xuống `31,413 B` gzip. |

### 2.2. Rà soát 10 commit trên PR `#32` & Hợp đồng phụ thuộc (`HS-06`, `DN-03`, `DN-06`, `UT-03`)

- Các commit trên `feature/t022e95-profile-visibility` (`819c96f` .. `1e1ab28`) đã xử lý phần lớn review vòng 1 & 2, nhưng qua kiểm tra comment `PRR_kwDOVo8hAc8AAAABb4ShSQ` và rà soát đối chiếu `SPEC.md` đã phát hiện thêm các tồn đọng còn lại (`ProfileVisibilityIntegrationTest.reset()` phụ thuộc ID cứng, chữ `V30` sai trong `ProfileSeparationIntegrationTest`, guard toàn bảng ở seed `profile_reviews`, dead method `CandidateProfileService.isProfilePublic`, FQN inline `ValidationException` ở `ProfileReviewController`, thiếu index `(visibility, updated_at)` cho `HS-06`, thiếu `@Repository` cleanup & `PropertyPath.of` theo chuẩn `develop`, và lỗi lệch trạng thái hiển thị + vi phạm Rule 08/09 ở FE).
- **Tương thích `HS-06` (PR `#41`), `DN-03`, `DN-06`, `UT-03`**:
  - Giữ nguyên tuyệt đối chữ ký/path/status code của 7 endpoint HS-05 (`/api/v1/profiles/me/*` và `/api/v1/staff/*`).
  - Bổ sung chỉ mục `idx_candidate_profiles_visibility_updated_at (visibility, updated_at)` phục vụ truy vấn hàng đợi/danh sách ở `HS-06`.
  - Cung cấp predicate dùng chung `CandidatePublicService#isProfilePublic(Long)` và `CandidateProfileRepository#existsByUserIdAndPublicProfileTrueAndVisibility` không lộ PII (`email`, `phone`) cho `DN-03`, `DN-06`, `UT-03`.

---

## 3. Thực nghiệm Flyway: Lý do Đổi Số `V35/V36 -> V49/V50`

1. **Vấn đề thực nghiệm**: Trên `origin/develop` (`965efed`), `DG-02` đã có các migration `V47__create_self_assessments.sql` và `V48__dev_self_assessment_seed.sql`. Khi kiểm chứng kịch bản nâng cấp thật từ `origin/develop` với cấu hình sản xuất chuẩn `outOfOrder = false`, việc chèn phiên bản thấp hơn (`V35`/`V36`) vào sau `V47`/`V48` gây lỗi **`FlywayValidateException`**.
2. **Giải pháp tuân thủ R0/Rule 06**: Tuyệt đối không chỉnh sửa bất kỳ migration nào đã tồn tại trên `develop` (`V1..V34`, `V47`, `V48`), chỉ đổi số migration mới của PR `#32` sang **`V49__profile_visibility_hs05.sql`** (prod) và **`V50__dev_profile_visibility_seed.sql`** (dev).
3. **Chứng minh thực nghiệm**: Bài kiểm thử `ProfileVisibilityIntegrationTest.upgradeFromDevelopBaselineAppliesV49AndV50InOrder` dựng schema nâng cấp từ mốc `origin/develop` (`V1..V33, V47` ở `prod`; `V1..V34, V47, V48` ở `dev`) lên `latest` với `outOfOrder(false)` và xác nhận chuyển tiếp sạch **`17 -> 18`** (`prod`, thêm `49`) và **`30 -> 32`** (`dev`, thêm `49`, `50`).
4. **Lưu ý thứ tự merge cho `HS-06` (PR `#41`)**: Sau khi PR `#32` (`V49/V50`) được merge vào `develop`, PR `#41` (`HS-06`) cần renumber các migration của mình lên trên `V50` trước khi merge.

---

## 4. Tổng hợp Phát hiện & Khắc phục theo TDD (`F-MERGE`, `F-DB`, `F-BE`, `F-IDE`, `F-FE`, `F-E2E`, `F-DOC`)

| Nhóm | Tệp trọng tâm đã sửa | Nội dung khắc phục & Kiểm chứng TDD |
|---|---|---|
| **`F-MERGE-01..06` & `F-MIG-COUNT-07`** | `AiGovernanceIntegrationTest`, `DefaultProfileIntegrationTest`, `ProfileSeparationIntegrationTest`, `OpenApiCoverageIntegrationTest`, `SecurityHardeningIntegrationTest`, `Company/Internship/Recruitment/SelfAssessmentMigrationIntegrationTest`, `test_openapi_docs.test.mjs` | Giải quyết sạch 6 tệp `UU`; đồng bộ tổng số migration `18` prod / `32` dev (`V1..V50`); xóa chuỗi sai `V30`; đồng bộ OpenAPI **`77` paths / `88` operations** (`+3/3` `public-jobs`) và spot-check 7 endpoint + 5 schema HS-05. |
| **`F-DB-01`, `F-DB-02`** | `V49__profile_visibility_hs05.sql`, `V50__dev_profile_visibility_seed.sql` | Bổ sung `idx_candidate_profiles_visibility_updated_at (visibility, updated_at)` idempotent cho `HS-06`; sửa comment `V26 -> V32` trong `V50`; thay guard toàn bảng `profile_reviews` thành per-row `WHERE NOT EXISTS` theo `(user_id, action, actor_id)`; `.sqlfluff` 0 lỗi. |
| **`F-BE-01..05`** | `CandidateProfile.java`, `CandidateProfileService.java`, `ProfileReviewController.java`, `ProfileVisibilityService.java`, `ProfileVisibilityIntegrationTest.java`, `ProfileVisibilityServiceTest.java` | Xóa dead method `CandidateProfileService.isProfilePublic`; bổ sung constructor `CandidateProfile(userId, now)` dùng `Clock` tiêm được; dùng `saveAndFlush` fail-fast trước `recordReview` để `@Version` rollback `profile_reviews` khi xung đột; bỏ FQN inline `ValidationException` và thêm `@ApiResponse(400)` cho `approve`; nâng cấp `ProfileVisibilityIntegrationTest` (`11/11`) dùng ID động qua `UserRepository`, reset sạch `candidate1/2/3`, kiểm tra đầy đủ ma trận HR `404`/`200`, `cv-snapshot` `200`, `0` PII và kịch bản nâng cấp `origin/develop -> V49/V50`. |
| **`F-IDE-01..03`** | `ProfileReviewRepository.java`, `ProfileReviewPagination.java`, `ProfileVisibilityService.java`, `ProfileReviewQueueService.java` | Gỡ `@Repository` khỏi `ProfileReviewRepository`; chuyển `Sort.by` sang type-safe `PropertyPath.of(...)` bằng explicit typed lambda để thỏa `@NullMarked` của JDT.LS; xác nhận **`0` diagnostics** trên cả `JDT.LS` và `SpringBoot.LS`. |
| **`F-FE-01..05` & `inFlightRef`** | `CandidateProfilePage.tsx`, `ProfileVisibilitySection.tsx`, `candidateProfilePortfolio.css`, `ProfileVisibilitySection.test.tsx`, `CandidateProfilePage.test.tsx` | Đồng bộ badge & dòng `"Hiển thị với HR"` 4 trạng thái + `"Đang kiểm tra..."` trung tính khi `visibilityState === null && profile.publicProfile === true`; tái cấu trúc sang `.rj-surface-card`, `<SectionTitle />`, `<ListSkeleton />`, `<ErrorState />`, `.rj-badge*`, `.rj-alert*`, `.hs-checkbox-row` (`>= 44px`); thêm `aria-describedby`, khôi phục focus về banner trạng thái (`tabIndex={-1}`), khóa đồng bộ **`inFlightRef`** chống double-click (+ 3 regression tests & probe `rolldown+jsdom` = `1` call), sửa async race trong `CandidateProfilePage.test.tsx`, `AbortController` + sequence guard, giữ màn hình sẵn sàng khi phân trang lỗi và nút `"Về trang 1"`; đạt `918/918 x3` (`0 act()`), CSS `31,413 B` gzip (`<= 31,744 B`), JS `89,532 B` gzip (`<= 105 kB`), tương phản `149/149`. |
| **`F-E2E-01` & `F-DOC-01`** | `e2e/tier1-features/test_profile_visibility.test.mjs`, `e2e/run-all.mjs`, `e2e/README.md`, `agent-config/rules/10-testing-strategy.md` (+ mirrors), `docs/01-architecture-overview.md`, `docs/hs05/*` | Tạo suite Tier-1 riêng (`TC-T1-HS05-01..04`) dùng `loginUser` bảo vệ SSO headroom và bảo toàn seed `V50`; cập nhật đồng bộ Rule 10 (`1633` BE / `128` classes, `918` FE / `73` files, `34` E2E / `379` cases / `2781` assertions), tài liệu kiến trúc song ngữ mục 4.6, và bộ tài liệu HS-05 (`README.md`, `PR_DESCRIPTION.md`, `VERIFICATION.md`, `ROUND_REPORT.md`). |

---

## 5. Bảng Kết quả Kiểm chứng Tổng thể (Raw Evidence)

| Cổng / Công cụ | Kết quả thực tế | Số liệu / Bằng chứng |
|---|---|---|
| **`.\check.ps1`** | **PASS (`26/26`)** | Exit `0` (`15m20s`) |
| **`./check.sh`** | **PASS (`26/26`)** | Exit `0` (`14m58s`) |
| **Backend (`.\mvnw.cmd clean test`)** | **PASS (`1,633/1,633`)** | `128` test classes, `0` failures/errors/skipped (`ProfileVisibilityIntegrationTest` `11/11`, `ProfileVisibilityServiceTest` `30/30`), Spotless `564` files clean, SpotBugs `0`, SQLFluff `0` |
| **Real Language Servers (`JDT.LS` & `SpringBoot.LS`)** | **PASS (`0` problems)** | `0` error/warning/info trên các tệp HS-05 |
| **Frontend (`lint`, `typecheck`, `Vitest x3`, `build`, `contrast`)** | **PASS** | Prettier `0` lỗi, ESLint/TSC `0`, Vitest `918/918` x3 (`73` files, `0 act()`), `rolldown+jsdom` `inFlightRef` = `1` call, CSS `31,413 B` gzip (`<= 31,744 B`), Entry JS `89,532 B` gzip (`<= 105 kB`), `compute-contrast.mjs` `149/149` |
| **Fresh Docker Stack E2E (`:00`)** | **PASS (`34/34`)** | `379` cases, `2,781` assertions trong **`53.13s`** (`< 55s`); Docker teardown `0/0/0` |
| **Sync & Doc Linters** | **PASS** | `sync-agent-config.mjs --check` (`175/175`), `validate-agent-config.mjs` (`10/10`), `check-gate-sync.mjs` (`29` defs), `check-version-drift.mjs` (`32/32`), `markdownlint-cli2` (`0` lỗi), `cspell` (`0` lỗi) |
| **Gate 2 (Cold-Start Reviewer & Empirical Challenger)** | **PASS** | Cold-Start Reviewer `PASS`; Challenger working tree `100% PASS` |
| **Antigravity Built-in `/browser` (Batch 1 + Batch 2)** | **ALL PASS** | `0 console.error`, `0 pageerror`, `0 HTTP 429`, `0 HTTP >= 500`; `candidate1` keyboard + double-click (`1` row) + focus banner + `7` widths `320..1920` + `200%` zoom Light/Dark; `candidate3` reject->resubmit; `candidate2` withdraw -> HR `404`; `hr2` `200`/`404`/`cv-snapshot` `200`/`DG-02` `403`; `staff1` `409`/`400`/`200`; `/candidate/skills` & `/candidate/portfolio` & `/api/docs` (`77/88`) sạch |
