# Báo cáo Tổng kết Round DG-02 (`ROUND_REPORT.md`)

- **Nhiệm vụ**: Round DG-02 — Ứng viên tự đánh giá so với kết quả đo (Task `T022DB0`, nhánh `feature/t023bc4-self-assement`)
- **Trạng thái Git (READ-ONLY)**:
  - Lúc bắt đầu: nhánh `feature/t023bc4-self-assement`, `HEAD = aef3161`, `MERGE_HEAD = 7a5c9f6` (merge `origin/develop` đang mở, uncommitted), `git status --porcelain -uall` = **`346`** mục (**`10`** tệp `UU`).
  - Lúc kết thúc: nhánh `feature/t023bc4-self-assement`, `HEAD = aef3161`, `MERGE_HEAD = 7a5c9f6`, `git status --porcelain -uall` = **`398`**, toàn bộ thay đổi giữ **uncommitted**; `0` dấu xung đột (`<<<<<<<`/`>>>>>>>`) trên đĩa.
- **Kết luận cổng kiểm định**: **ALL PASS** (Gate 1 + Gate 2 Reviewer Shard 1 & Shard 2 + Gate 2 Empirical Challenger + Antigravity built-in `/browser` Round 1 & Quick Regression Recheck).

---

## 1. Bảng Đối chiếu Toàn bộ Phát hiện (`B1..B15`, `F1..F10`, `D1`)

| Mã | Trạng thái | Vị trí sửa (`file:line`) | Bằng chứng kiểm chứng |
|---|---|---|---|
| **B1** | FIXED | `SelfAssessmentServiceImpl.java:18, 53, 131-136`; `SelfAssessmentController.java:103-110` | Trả HTTP `409` (`SELF_ASSESSMENT_TOO_SOON`) kèm ngày `dd/MM/yyyy`; `SelfAssessmentServiceTest.sevenDayBoundaryExact`, `SelfAssessmentIntegrationTest`, `test_self_assessment.test.mjs`, Falsifiability #1. |
| **B2** | FIXED | `CandidatePublicService.java:65-70`; `CandidatePublicServiceImpl.java:359-407`; `SkillEvidenceRepository.java:33-40` | Ghi `SELF` `skill_evidences` (`title = "Tự đánh giá"`) dưới `CandidateSkillLockService` rồi gọi `SkillRecomputeService.recomputeSkills`; `SelfAssessmentIntegrationTest.fullFlowDurabilityAndHs01Compatibility`, Falsifiability #2. |
| **B3** | FIXED | `SelfAssessmentServiceImpl.java:1-38`; `CandidatePublicService.java:58-70`; `CandidateTargetRepository.java` | Module `assessment` có `0` import từ `candidate.model`/`repository`/`service.impl` (Gate 1 grep exit 1); giao tiếp hoàn toàn qua DTO bất biến `CandidateSelfVerifiedScoreDto`, `SelfSkillScoreCommand`. |
| **B4** | FIXED | `SelfAssessmentServiceImpl.java:120`; `V35__create_self_assessments.sql:16-30` | Khóa `candidatePublicService.acquireCandidateSkillLock(userId)` trước khi kiểm tra 7 ngày; bỏ `uq_self_assessments_user_submitted`; `SelfAssessmentIntegrationTest.concurrentDoublePostYieldsOneCreatedAndOneConflict` (`1x 201` + `1x 409` + `1` row). |
| **B5** | FIXED | `SelfAssessmentServiceImpl.java:24-25, 60, 77, 123`; `SelfAssessment.java:21-25`; `SelfAssessmentSubmissionResponse.java:5` | Tiêm `java.time.Clock`, dùng `OffsetDateTime` khớp cột `TIMESTAMPTZ`; `SelfAssessmentServiceTest` kiểm chứng biên `T+7d-1s` vs `T+7d`. |
| **B6** | FIXED | `SelfAssessmentServiceImpl.java:55, 221-279`; `EvaluationTemplateRepository.java:27-39` | Chuẩn hóa `normalizePosition` (NFKD + `đ/Đ` + lowercase + collapse spaces), khớp tiền tố ranh giới từ trên mẫu `INTERNSHIP` dài nhất rồi `id` nhỏ nhất, fallback `SELF_ASSESSMENT` `DEFAULT`, không có trả `409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED`; `SelfAssessmentServiceTest`, `SelfAssessmentIntegrationTest`. |
| **B7** | FIXED | `SelfAssessmentServiceImpl.java:140-142` | Server tự resolve mẫu rồi ép `request.templateId().equals(resolvedTemplate.getId())`, sai trả `400 VALIDATION_ERROR`; `SelfAssessmentServiceTest`, `SelfAssessmentIntegrationTest`, Falsifiability #4. |
| **B8** | FIXED | `MentorEvaluationServiceImpl.java:72-87, 101-104`; `EvaluationTemplateRepository.java:21`; `EvaluationTemplateServiceImpl.java:30-32`; `EvaluationServiceImpl.java:92-94` | Khôi phục `normalizedBatchId`, loại bỏ `SELF_ASSESSMENT` khỏi query & từ chối bằng `ValidationException` (bỏ `-> null`); `MentorEvaluationRegressionTest` (`4/4`), `EvaluationSecurityIntegrationTest.java:239` (`hasSize(2)`), `/browser` Batch D3. |
| **B9** | FIXED | `V7__evaluation.sql` (khôi phục nguyên bản `origin/develop`); `V35__create_self_assessments.sql:1-14` | `git diff origin/develop -- V7__evaluation.sql` rỗng; mở rộng constraint chuyển sang `V35`; `FlywayMigrationIntegrationTest`, `ProfileSeparationIntegrationTest`, `sqlfluff` exit 0. |
| **B10** | FIXED | `backend/src/main/resources/application.yml:13` | Khôi phục cổng `5433` khớp byte-for-byte `origin/develop`. |
| **B11** | FIXED | `GlobalExceptionHandler.java` (gỡ `@ExceptionHandler(ResponseStatusException.class)`) | `git diff origin/develop -- GlobalExceptionHandler.java` rỗng; `SelfAssessmentIntegrationTest.validationMatrix` xác nhận `code = VALIDATION_ERROR`. |
| **B12** | FIXED | `SelfAssessmentServiceImpl.java:203-219, 302-326`; `SkillComparisonResponse.java:5-14` | Thêm `skillCode`, tên `skill` không null, sắp xếp bằng `Collator("vi-VN")` khởi tạo theo lần gọi + `skillId`, `gap` `HALF_UP` 2 số lẻ, ngưỡng `+/-15.00`; `SelfAssessmentServiceTest`, Falsifiability #3. |
| **B13** | FIXED | `SelfAssessmentRequest.java:21`; `SelfAssessmentServiceImpl.java:281-290`; `SelfAssessmentScore.java:39`; `V35__create_self_assessments.sql:39-40` | `@Size(max = 500)`, DDL `CHECK (note IS NULL OR char_length(note) <= 500)`, trim & blank -> `null`; `SelfAssessmentServiceTest.validationAndNoteNormalization`, `SelfAssessmentIntegrationTest`. |
| **B14** | FIXED | `SelfAssessmentServiceTest.java`; `SelfAssessmentIntegrationTest.java`; `MentorEvaluationRegressionTest.java`; `Candidate*.test.tsx`; `test_self_assessment.test.mjs` | Nâng tổng lên `1582` BE tests (`123` lớp), `898` FE tests (`72` files), `33` E2E suites (`375` cases / `2680` assertions). |
| **B15** | FIXED | `e2e/tier1-features/test_openapi_docs.test.mjs`; `cspell.json`; `SkillProfilePage.tsx`; `V27UpgradeMigrationIntegrationTest.java:183` | Khôi phục từ `origin/develop`, chỉ giữ thay đổi DG-02 tối thiểu; `AiGovernanceIntegrationTest` (`17/17`), `OpenApiCoverageIntegrationTest` (`3/3`, `70/81`), `V27UpgradeMigrationIntegrationTest` (`2/2`), `test_openapi_docs.test.mjs` PASS. |
| **F1** | FIXED | `frontend/src/features/candidate/skillProfile.css:334-471` | Loại bỏ 100% token giả; 30 biến `--rj-*` đều có trong `design-tokens.css`; `compute-contrast.mjs` `149/149` PASS. |
| **F2** | FIXED | Đã xóa `candidateSkillAssessment.css`; dùng `.rj-*` + `skillProfile.css:334-471` | CSS `gzip -9`: BEFORE `31,012 B` -> AFTER `31,183 B` (`<= 31,744 B`, tăng `+171 B`); Entry JS `89,443 B` (`<= 107,520 B`). |
| **F3** | FIXED | `CandidateSelfAssessment.tsx:31-147, 524-536` | Thay `window.confirm` bằng portal `.rj-dialog` (`useScrollLock`, `handleDialogTabTrap`, `Escape`, `restoreDialogFocus`, chống double-submit); Vitest + `/browser` Batch D2 PASS. |
| **F4** | FIXED | `CandidateSelfAssessment.tsx:149-163, 420-463, 509-519` | Khởi tạo `null` (`"Chưa chấm"`, `aria-valuetext`), nút gửi khóa `"Còn N kỹ năng chưa chấm"`, bàn phím `Arrow*`/`Home`/`End`/`PageUp`/`PageDown`, thang `0/50/100`; Vitest + `/browser` Batch D2 PASS. |
| **F5** | FIXED | `CandidateSelfAssessment.tsx:279-370` (gồm Live Defect #1 & #2) | Đọc `canSubmit`/`nextAvailableAt`, hiển thị panel chặn `dd/MM/yyyy` ngay sau `201` (không cần reload) và sau `409` kèm chuyển focus vào panel chặn; Vitest + `/browser` Quick Recheck PASS. |
| **F6** | FIXED | `CandidateSkillComparison.tsx:24-50, 154-208` | Một nhãn cờ duy nhất khớp đề bài; `measured === null` chỉ hiện text `"Chưa có dữ liệu đo"` và không vẽ thanh/vạch; marker trong `.sp-cmp-marker-rail` giữ `0%`–`100%` không clip; Falsifiability #5, `/browser` Batch D1/D2. |
| **F7** | FIXED | `CandidateSkillAssessment.tsx:93-170` | Render cả 2 `tabpanel` với `id`/`aria-labelledby` cố định và `hidden`, roving `tabIndex`, `ArrowLeft`/`ArrowRight`/`Home`/`End`/`Enter`/`Space`, chuẩn `headingLevel`; Vitest PASS. |
| **F8** | FIXED | `CandidateSkillAssessment.tsx:29-46, 119-142`; `CandidateSkillComparison.tsx:93-95` | `headingRef` luôn mount kèm `useLayoutEffect` chuyển focus khi submit thành công, `aria-live="polite"` + banner `role="status"` giữ nguyên và xóa nháp form; Vitest + `/browser` Batch D2 PASS. |
| **F9** | FIXED | `api/selfAssessment.ts`; `CandidateSelfAssessment.tsx`; `CandidateSkillComparison.tsx`; `frontend/src/features/candidate/__tests__/*` | Map đủ `400`/`401`/`403`/`409`/`>=500`, `AbortController` + `requestIdRef` chống stale response, `72/72` files (`898` tests) Vitest 3 lần liên tiếp với `0` `act()`. |
| **F10** | FIXED | `SkillProfilePage.tsx:20, 342-345` | Khôi phục hoàn toàn từ `origin/develop`, chỉ thêm import và mount `CandidateSkillAssessment` khi xem hồ sơ của chính mình; `SkillProfilePage.test.tsx` PASS. |
| **D1** | FIXED | `docs/dg02/README.md`; `docs/dg02/screenshots/01..07*.png`; `cspell.json:308-309`; `agent-config/rules/10-testing-strategy.md:22, 64` | Tài liệu song ngữ Anh-Việt sạch `markdownlint` & `cspell`; `7/7` ảnh PR (`<= 300 kB`, `DARK_IS_LIGHT=0`); cập nhật OpenAPI (`70/81`) & E2E (`33/375/2680`). |

---

## 2. Bằng chứng TDD RED -> GREEN

### Backend TDD (tái hiện `B1..B8, B11..B13` trước khi sửa code)

- Lệnh RED: `.\mvnw.cmd test "-Dtest=EvaluationSecurityIntegrationTest,MentorEvaluationRegressionTest,SelfAssessmentIntegrationTest"` -> **Exit Code `1`** (`Tests run: 30, Failures: 9, Errors: 0, Skipped: 0`):
  - `MentorEvaluationRegressionTest.evaluationTemplatesExcludeAndRejectSelfAssessment:77`: `Expected: a collection with size <2> but: collection size was <3>`
  - `MentorEvaluationRegressionTest.mentorInternshipTasksNormalizeBatchId:117`: `JSON path "$.batchId" expected:<1> but was:<  1  >`
  - `MentorEvaluationRegressionTest.mentorTaskAndSummaryRejectSelfAssessment:95`: `Status expected:<400> but was:<200>`
  - `SelfAssessmentIntegrationTest.candidate2ComparisonAndTemplateState:172`: `No value at JSON path "$.canSubmit"`
  - `SelfAssessmentIntegrationTest.concurrentDoublePostYieldsOneCreatedAndOneConflict:502`: `expected: <1> but was: <0>`
  - `SelfAssessmentIntegrationTest.templateResolutionAndMismatchAndMissingTemplate409:411`: `JSON path "$.position" expected:<Java Backend> but was:<DEFAULT>`
  - `SelfAssessmentIntegrationTest.validationMatrix:573`: `JSON path "$.code" expected:<VALIDATION_ERROR> but was:<BAD_REQUEST>`
  - `EvaluationSecurityIntegrationTest.testMentorCanGetTemplates:239`: `Expected: a collection with size <2> but: collection size was <3>`
- GREEN sau khi sửa M2 (`.\mvnw.cmd spotless:check spotbugs:check clean test`): **Exit Code `0`**, `1582` tests (`123` lớp Surefire), `0` Failures, `0` Errors, `0` Skipped.

### Frontend TDD (`F1..F10` & Live Defects #1, #2)

- RED đợt 1 (3 file test DG-02 mới trước khi tái thiết kế): **Exit Code `1`**, `3 failed (13 failed | 1 passed / 14)` (thiếu `ListSkeleton`, thiếu panel 7 ngày `canSubmit: false`, khởi tạo `0` thay vì `"Chưa chấm"`, dùng `window.confirm`, trùng nhãn so sánh, thiếu `.sp-cmp-marker-rail`, thiếu panel ẩn `hidden` và roving `tabIndex`).
- RED đợt 2 (bổ sung test Live Defect #1 & #2 sau phản hồi `/browser`): **Exit Code `1`**, `2 failed | 7 passed (9)` (`Received element with focus: <body>` sau `409`, và tab `"Tự đánh giá"` vẫn hiện slider `"Chưa chấm"` sau `201` trước reload).
- GREEN cuối (`npm run test --prefix frontend -- --run` x3): **Exit Code `0`** cả 3 lần (`Test Files 72 passed (72)`, `Tests 898 passed (898)`), `0` cảnh báo `act()`.

---

## 3. Ngân sách CSS & Entry JS (`gzip -9`)

| Hạng mục | BEFORE (`origin/develop` không CSS DG-02) | AFTER (DG-02 hoàn thiện) | Trần cho phép | Kết quả |
|---|---|---|---|---|
| Tổng CSS `dist/assets/*.css` (`gzip -9`) | `31,012 B` (`204,854 B` raw) | **`31,183 B`** (`207,031 B` raw) | `<= 31,744 B` (`31.0 kB`) | **PASS** (`+171 B`, còn dư `561 B`) |
| Entry JS `dist/assets/index-*.js` (`gzip -9`) | `89,529 B` (`300,991 B` raw) | **`89,443 B`** (`300,991 B` raw) | `<= 107,520 B` (`105.0 kB`) | **PASS** |

---

## 4. Kết quả Xác minh Tổng thể (Section 6 Raw Evidence)

1. **Quét conflict markers (`grep -rn "^<<<<<<<\|^>>>>>>>" backend frontend e2e cspell.json docs scripts`)**: Exit `1` (`0` dòng trùng khớp).
2. **Backend (`.\mvnw.cmd spotless:check spotbugs:check clean test`)**: Exit `0` — Spotless `545` files clean, SpotBugs `0` bugs / `0` errors, `javac --release 25` (`-Xlint:all -Werror`, `419` main / `126` test) sạch, Surefire `123` lớp / **`1582` tests, `0` Failures, `0` Errors, `0` Skipped**; grep boundary `assessment` -> `candidate.(model|repository|service.impl)` trả về `0` kết quả.
3. **Quality Gates (`.\check.ps1` & `./check.sh` không đặt `MSYS_NO_PATHCONV`)**:
   - `powershell -File .\check.ps1`: Exit `0`, **`26/26` PASS** (`ALL QUALITY GATES PASSED!`).
   - `./check.sh` (Git Bash): Exit `0`, **`26/26` PASS**.
   - `node scripts/check-gate-sync.mjs`: Exit `0` (`29` definitions: `26` active + `3` fallbacks, `23` CI checks, `25` Docker gates).
   - `node scripts/check-version-drift.mjs`: Exit `0` (`32/32` tokens match `docs/03-version-table.md`).
   - `node scripts/sync-agent-config.mjs --check`: Exit `0` (`175` mirror files synchronized, `0` drift).
   - `node scripts/validate-agent-config.mjs`: Exit `0` (`10/10` checks PASS, `223` artifacts).
4. **Frontend (`lint`, `typecheck`, `Vitest x3`, `build`, `compute-contrast.mjs`)**:
   - `npm run lint --prefix frontend`: Exit `0`.
   - `npm run typecheck --prefix frontend`: Exit `0`.
   - `npm run test --prefix frontend -- --run` (3 lần liên tiếp): Exit `0`, `0`, `0` (`72` files / `898` tests mỗi lần, `0` `act()` warnings).
   - `node scripts/compute-contrast.mjs`: Exit `0` (`149/149` cặp màu PASS, `0` vi phạm).
5. **Fresh Docker E2E tại giây `:00` & Clean Teardown**:
   - `APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait` -> `5/5` services Healthy.
   - `node e2e/run-all.mjs` (bắt đầu sau `:00`): Exit `0`, **`33/33` suites PASS, `375` cases, `2680` assertions** (`test_self_assessment.test.mjs`: `4` tests, `88` assertions, `712ms`; `TC-T1-UT01-15` skip có chủ đích chờ HS-04).
   - `docker compose -p rikkei-jobs --env-file .env.example down -v`: Exit `0`; hậu kiểm `docker ps -a --filter "name=rikkei"`, `docker network ls --filter "name=rikkei"`, `docker volume ls --filter "name=rikkei"` đều còn **`0` items** (không chạm container không liên quan).
6. **5 Chứng minh Falsifiability Break-and-Restore (backup SHA-256 trong OS Temp, đã xóa backup)**:
   - **(1) Quy tắc 7 ngày 409** (`SelfAssessmentServiceImpl.java`, SHA-256 `071F6D754E99E930C9128870F6E8152646A7A8D82D921D0B9D7477FE485A1BB3`): phá `if (false && now.isBefore(nextWindow))` -> `SelfAssessmentServiceTest` Exit `1` (`sevenDayBoundaryExact` fail) -> khôi phục SHA-256 khớp tuyệt đối -> `4/4` PASS.
   - **(2) Độ bền `self_score` qua recompute** (`CandidatePublicServiceImpl.java`, SHA-256 `A99DF3AA06C3165515FBCC15E743F548E572D57CB2DB3179962D76FB9E667870`): bỏ lưu `SELF` evidence -> `SelfAssessmentIntegrationTest#fullFlowDurabilityAndHs01Compatibility` Exit `1` -> khôi phục SHA-256 khớp tuyệt đối -> `1/1` PASS.
   - **(3) Ngưỡng cờ `15.00`** (`SelfAssessmentServiceImpl.java`, SHA-256 `071F6D75...5A1BB3`): đổi `>` thành `>=` -> `SelfAssessmentServiceTest` Exit `1` (`expected: <MATCH> but was: <OVER>`) -> khôi phục SHA-256 khớp tuyệt đối -> `4/4` PASS.
   - **(4) Kiểm tra `templateId`** (`SelfAssessmentServiceImpl.java`, SHA-256 `071F6D75...5A1BB3`): bỏ check `templateId` -> `SelfAssessmentServiceTest` Exit `1` (`validationAndNoteNormalization` fail) -> khôi phục SHA-256 khớp tuyệt đối -> `4/4` PASS.
   - **(5) Vị trí vạch dọc FE** (`CandidateSkillComparison.tsx`, SHA-256 `9A1269F361DE5B47B0021B4DCE42ED168E6D836744A3C917C5C6C3BBA1712D69`): hardcode `left: '50%'` -> `CandidateSkillComparison.test.tsx` Exit `1` (`expected '50%' to be '0%'`) -> khôi phục SHA-256 khớp tuyệt đối -> `6/6` PASS.
7. **Kiểm thử trình duyệt thực tế (`Playwright` 9 độ rộng + Antigravity Built-in `/browser` Round 1 & Quick Regression Recheck)**:
   - **Playwright read-only trên `:3000`** (`candidate2`): `320, 375, 768, 1024, 1280, 1366, 1440, 1536, 1920` (Light & Dark), zoom `200%`, `prefers-reduced-motion: reduce` (`transitionDuration` chuyển `0.001ms` / `1e-06s`): `0` tràn ngang (`scrollWidth <= innerWidth`), min font `12px`, `0` lỗi console/HTTP.
   - **Antigravity Built-in `/browser` (ALL PASS)**:
     - Batch D1 (`candidate2`): đủ trạng thái `OVER`, `UNDER`, `MATCH` chênh đúng `15`, `measured === null` không vẽ thanh/vạch (`"Chưa có dữ liệu đo"`), `self === null` (`"Chưa có điểm tự đánh giá"`), legend không phụ thuộc màu, `Arrow*`/`Home`/`End` trên tabs, left/right click, scroll, 9 viewport + 200% zoom (`640x400`) Light/Dark `0` tràn ngang, `0` console error.
     - Batch D2 + Quick Regression Recheck (`candidate1`): `"Chưa chấm"`, kéo/click track, gõ ghi chú `"ĐỖ THỊ MỸ — Ể Ỗ Ễ Ặ Ự Ỵ"`, `Home`/`End`/`Arrow`/`PageUp`/`PageDown`/`Tab`/`Shift+Tab`, `.rj-dialog` (`Escape`/`Quay lại` giữ focus; `201` chuyển sang So sánh & focus heading; quay lại `"Tự đánh giá"` không cần reload hiện ngay panel chặn 7 ngày), vạch `0` (`x=58.10`) và `100` (`x=1170.90`) nằm trọn trong track (`[57.60, 1174.40]`), Tab 2 gửi đồng thời `409 SELF_ASSESSMENT_TOO_SOON` đóng dialog & giữ focus ngay trong panel chặn (`body:focus = 0`).
     - Batch D3 (SQL lùi 8 ngày trên `rikkei-postgres` + RBAC `hr2` & `mentor1`): mở khóa đúng mốc 7 ngày, HR/Mentor không rò rỉ `SELF_ASSESSMENT`, `/candidate/skills` chuyển hướng về `/login`.
     - **7/7 PR Screenshots** trong `docs/dg02/screenshots/`: `01-self-assessment-light.png` (`80,377 B`), `02-self-assessment-dark.png` (`77,955 B`), `03-comparison-light.png` (`77,853 B`), `04-comparison-dark.png` (`76,395 B`), `05-too-soon.png` (`101,954 B`), `06-confirm-dialog.png` (`85,170 B`), `07-mobile-375.png` (`80,556 B`) — đều `<= 300 kB`, `DARK_IS_LIGHT=0`, `LIGHT_IS_DARK=0`.
8. **Gate 2 Độc lập**:
   - `teamwork_reviewer` Shard 1 (Backend/DB/Security): **PASS** (`0` findings).
   - `teamwork_reviewer` Shard 2 (Frontend/E2E/Docs): **PASS** (`0` findings).
   - `teamwork_challenger` (6 empirical probes): **PASS** (`0` defects).

---

## 5. Danh mục `NOT VERIFIED` Trung thực

1. **Tác vụ `git add` / `git commit` thực tế của merge `origin/develop` và 4 commit đề xuất**: **NOT VERIFIED** trong kho gốc vì agent tuân thủ nghiêm ngặt chế độ Git READ-ONLY (chỉ mục Git vẫn còn 10 đường dẫn `UU` cho tới khi Team Lead `git add` & commit; trên đĩa `0` conflict marker và 4 commit đề xuất đã được kiểm chứng build độc lập trong thư mục tạm OS Temp).
2. **`scripts/run-ci-in-docker.ps1` / `.sh`**: **NOT VERIFIED** vì bị cấm chạy theo quy tắc `PROMPT_BASE_RULES_EN.txt` (R1) để tránh xóa stack cục bộ của lập trình viên; thay thế bằng `.\check.ps1`, `./check.sh` (`26/26` PASS) và Fresh Docker Compose E2E (`33/33` PASS).
3. **`TC-T1-UT01-15` trong `e2e/tier1-features/test_applications.test.mjs`**: **SKIPPED có chủ đích** (chờ HS-04 trên `develop`, không thuộc DG-02).
4. **Thực thi trên cụm Production thực tế**: **NOT VERIFIED** trực tiếp; đã kiểm chứng hành vi `prod` profile (`409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED` khi chưa seed mẫu, `Flyway` không nạp dev seed) thông qua Testcontainers `postgres:18.6-alpine`.

---

## 6. Đề xuất PR & Chuỗi Commit Độc lập (`T022DB0:`)

- **Tiêu đề PR đề xuất (vào `develop`)**: `[DG-02] Candidate self-assessment vs measured skill comparison`
- **4 Commit tự build độc lập** (đã kiểm chứng build từng bước trên bản giải nén sạch `origin/develop` trong OS Temp, xóa ngay sau kiểm thử):
  1. `T022DB0: merge(dg02): resolve develop conflicts, renumber V35/V36 migrations, and align baseline counts`
     - Bao gồm: giải quyết xung đột `UU` backend/test/`cspell.json` base/`test_openapi_docs.test.mjs`, khôi phục `V7__evaluation.sql` & `application.yml` & `V27UpgradeMigrationIntegrationTest`, đổi `V29->V35` & `V28->V36` kèm seed `V36` cho `candidate2`.
     - Kiểm chứng trong bản tách: `.\mvnw.cmd test-compile` + `FlywayMigrationIntegrationTest` (`4/4` PASS).
  2. `T022DB0: fix(assessment): enforce candidate module boundary, 7-day 409 lock, durable self_score, and mentor isolation`
     - Bao gồm: `CandidatePublicService` DTO/impl, `SkillEvidenceRepository`, `GlobalExceptionHandler`, `OpenApiConfig`, `SelfAssessment*`, `EvaluationTemplate*`, `MentorEvaluationServiceImpl`, `EvaluationServiceImpl`, `SelfAssessmentServiceTest`, `SelfAssessmentIntegrationTest`, `MentorEvaluationRegressionTest`, `EvaluationSecurityIntegrationTest`, `OpenApiCoverageIntegrationTest`.
     - Kiểm chứng trong bản tách: `.\mvnw.cmd spotless:check spotbugs:check test-compile` + `SelfAssessmentServiceTest` (`4/4` PASS).
  3. `T022DB0: feat(frontend): rebuild candidate self-assessment and skill comparison on Direction A tokens`
     - Bao gồm: xóa `candidateSkillAssessment.css`, cập nhật `skillProfile.css`, `types/`, `api/`, `SkillProfilePage.tsx`, `CandidateSkillAssessment.tsx`, `CandidateSelfAssessment.tsx`, `CandidateSkillComparison.tsx`, và 3 suite Vitest mới.
     - Kiểm chứng trong bản tách: `npm run lint`, `npm run typecheck`, `npm run test -- --run` (`72/72`, `898/898`), `npm run build` (`31,183 B` CSS gzip-9).
  4. `T022DB0: test(e2e): add DG-02 e2e suite, bilingual docs, PR screenshots, and rule sync`
     - Bao gồm: `e2e/tier1-features/test_self_assessment.test.mjs`, `e2e/run-all.mjs`, `agent-config/rules/10-testing-strategy.md` (+ `.claude`/`.gemini`), `cspell.json` (`nfkd`, `assement`), `docs/dg02/{PHASE0_ACK.md,README.md,ROUND_REPORT.md,screenshots/*}`.
     - Kiểm chứng trong bản tách: `node --check`, `validate-agent-config.mjs`, `check-gate-sync.mjs`, `markdownlint-cli2` (`0` issues).

*(Ghi chú R0: Thư mục điều phối tạm `.agents/teamwork/` được tạo bởi Antigravity host harness ngoài `rikkei-jobs`, không chứa sản phẩm giao nộp.)*
