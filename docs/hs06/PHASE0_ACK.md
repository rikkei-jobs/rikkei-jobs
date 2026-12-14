# Ghi nhận và Tuân thủ Quy tắc Phase 0 (Phase 0 ACK & Rule Audit)

## Round HS-06: Giao diện cán bộ duyệt hồ sơ (Task T022EFA, PR #41, nhánh `feature/T022EFA-staff-profile-review` merge `origin/develop` `ef5729d`)

---

### 1. Danh sách các tài liệu, quy tắc và kỹ năng đã đọc trọn vẹn

Trước khi thực hiện bất kỳ chỉnh sửa nào trên mã nguồn hoặc tài liệu, toàn bộ các tài liệu chỉ đạo, cấu hình dự án, các quy tắc cốt lõi và các kỹ năng áp dụng đã được đọc đầy đủ:

1. **Văn bản chỉ đạo**:
   - `D:\GitHub\Rikkei\.agents\PROMPT_BASE_RULES_EN.txt` (54 dòng): Quy tắc nền tảng R0, R1, R2, R3.
   - `SPEC.md` (291 dòng): Đặc tả chi tiết cho Round HS-06 (PR `#41`), hiện trạng merge dở dang (`HEAD = 81d6d4b`, `MERGE_HEAD = ef5729d` từ `origin/develop`, `38` tệp `UU`), danh sách loại bỏ sạch `DT-02` (`a220ecf`), đánh số lại Flyway `V43/V44 -> V53/V54`, yêu cầu gia cố backend (`@Repository`, lọc `q`/`classCode`/`courseName` server-side, `UT-03` zero PII, fallback `"Ứng viên #" + userId`, `acquireUserLock`, `.setScale(2, RoundingMode.HALF_UP)`, `HEADLINE <= 200`, `saveAndFlush`, `Clock`), OpenAPI `85` paths / `99` ops + `4/4` `public-jobs`, phân công M1/M2/M3.
   - `HS-06_T022EFA.md` (49 dòng): Đặc tả LMS chính thức cho task `T022EFA` (`[Hồ sơ năng lực · HS-06] Giao diện cán bộ duyệt hồ sơ`), tiêu chí nghiệm thu và lịch sử PR `#41`.
2. **Cấu hình agent và dự án**:
   - `CLAUDE.md` (47 dòng), `GEMINI.md` (61 dòng), `AGENTS.md` (44 dòng), `docs/hs04/PHASE0_ACK.md` (91 dòng), `docs/hs05/PHASE0_ACK.md` (87 dòng).
3. **Các Quy tắc cốt lõi đã đọc (`.claude/rules/`)**:
   - `01-project-context.md`, `02-git-and-delivery.md`, `03-safety-and-secrets.md`, `04-honest-verification.md`, `05-backend-java.md`, `06-database-flyway.md`, `07-security-rbac.md`, `10-testing-strategy.md`, `11-docs-and-bilingual.md`, `12-ci-and-quality-gates.md`, `13-backend-data-access-performance.md`, `14-backend-module-boundaries.md`, `15-backend-observability-ops.md`, `16-backend-integrations.md`.
4. **Các Kỹ năng áp dụng (`.claude/skills/`) và lý do áp dụng**:
   - `using-rikkei-skills`: Xác định thứ tự ưu tiên Rules > Skills và tải đúng quy trình cho từng pha M1.
   - `backend-module-feature`: Gỡ `@Repository` trên các JPA repository interface (`ProfileEditRepository`, `CandidateProfileRepository`, `ProfileReviewRepository`, `SkillEvidenceRepository`), giữ DTO record bất biến, `@Transactional`, `Clock` tiêm được, và `SkillProfileService.toItem(...)` package-private.
   - `flyway-migration-authoring`: Xoá `V35`, `V36`, `V41`, `V42`, `V43`, `V44`; tạo `V53__staff_profile_edits_hs06.sql` (`20` prod) và `V54__dev_staff_profile_review_seed.sql` (`36` dev) tuân thủ DDL/DML tách biệt, không FK liên module, không thêm user, không đổi `visibility` `V50`, có `setval`, và sạch SQLFluff.
   - `spring-security-rbac-endpoint`: Bảo toàn `RoutePolicyRegistry` của `origin/develop` (`public-jobs`, `DG-02`, `HS-04`), loại bỏ route `DT-02`, chỉ thêm 2 route `HS-06` (`ROLE_STAFF`), và bảo đảm `UT-03` không lộ `email`/`phone`/`address` trên queue & preview.
   - `test-driven-development`: Áp dụng RED -> GREEN khi viết/cập nhật test `StaffProfileReviewIntegrationTest`, test migration `V51/V52 -> V53/V54` (`outOfOrder=false`), cập nhật 9 tệp test migration/AI/security, `OpenApiCoverageIntegrationTest`, và `RoutePolicyRegistryTest`.
   - `backend-module-boundaries`: Bảo toàn ranh giới module `candidate`, không cross-module SQL join hay FK vật lý sang `users`, giữ nguyên bản `origin/develop` cho `CandidatePublicService`, `GapAnalysisService`, `learning/package-info.java`.
   - `backend-persistence-performance`: Sử dụng `JpaSpecificationExecutor<CandidateProfile>` (tránh truyền untyped `null` vào PostgreSQL query), `candidateSkillLockService.acquireUserLock(userId)` cho `SELF_SKILL`, `saveAndFlush` cho `@Version` khi sửa `HEADLINE`/`SUMMARY`, và index `idx_profile_edits_user_id_created_at`, `idx_candidate_profiles_class_code`, `idx_candidate_profiles_course_name`.
   - `api-contract-and-errors`: Giữ `@ApiResponse(400)` trên `approve` của `origin/develop`, cập nhật OpenAPI `85` paths / `99` operations + `4/4` `public-jobs` và spot-check HS-06 trong `OpenApiCoverageIntegrationTest`.
   - `security-review-checklist`: Xác minh lọc `q` chỉ tìm trên `fullName` (escape `!`, `%`, `_`, không oracle `email`/`phone`), fallback `"Ứng viên #" + userId`, và RBAC 401/403.
   - `systematic-debugging`: Tách sạch hoàn toàn 20 tệp backend của `DT-02` và bản cũ `HS-05`, giải quyết chính xác các xung đột `UU` backend trên nền `origin/develop`.
   - `receiving-code-review`: Xử lý toàn bộ ràng buộc gia cố của `SPEC.md` Mục 2.2, 3.2 và 4.
   - `ci-local-and-debug`: Chạy thực tế `node scripts/check-version-drift.mjs`, SQLFluff Docker container (`sqlfluff/sqlfluff:4.5.0`), `.\mvnw.cmd spotless:check`, `.\mvnw.cmd spotbugs:check`, `.\mvnw.cmd clean test`, và Real Language Servers (`JDT.LS` + `SpringBoot.LS`) với `0` errors / `0` warnings.

---

### 2. Ràng buộc cụ thể theo từng Quy tắc và Kỹ năng & Phương án kiểm chứng

| Quy tắc / Kỹ năng | Ràng buộc cụ thể cho Round HS-06 (M1) | Phương án kiểm chứng độc lập |
|---|---|---|
| `R0` | Giữ nguyên nhánh `feature/T022EFA-staff-profile-review`, mọi thay đổi giữ ở trạng thái UNCOMMITTED; không chạm `frontend/**`, `e2e/**`, `docs/**` (trừ `docs/hs06/PHASE0_ACK.md`), `agent-config/**`. | `git status` xác nhận chỉ `backend/**` và `docs/hs06/PHASE0_ACK.md` thay đổi. |
| `R1` | Đọc trọn vẹn văn bản chỉ đạo, rules và skills áp dụng; tạo `docs/hs06/PHASE0_ACK.md` trước khi sửa mã và thêm dòng `Re-read:`; Git tuyệt đối READ-ONLY. | `git rev-parse HEAD` & `MERGE_HEAD` giữ nguyên; mục 4 của `docs/hs06/PHASE0_ACK.md` có dòng `Re-read:`. |
| `R2` | Kiểm chứng giao diện trình duyệt do vòng tổng hợp/M4 thực hiện qua `/browser` (ngoài phạm vi code M1). | Bàn giao kết quả backend và Testcontainers/LSP cho orchestrator. |
| `R3` | Dùng tiền tố `[DANG CHAY]` hoặc `[CAN DUYET - DOI TEAM LEAD]` nếu gặp điểm cần phê duyệt từ Team Lead. | Kiểm tra cấu trúc tin nhắn gửi orchestrator. |
| `01-project-context` | Giữ nguyên Java 25, Spring Boot 4.2.0, Flyway 12.11.0, Testcontainers 2.0.5, 5 roles và 20 skills chuẩn. | `node scripts/check-version-drift.mjs` exit 0. |
| `02-git-and-delivery` | Tuyệt đối không chạy `git commit/push/add/reset/stash/restore/switch`; giải quyết `UU` trực tiếp trên đĩa không để sót conflict markers. | `git diff --check` và kiểm tra không còn marker `<<<<<<<` / `>>>>>>>`. |
| `03-safety-and-secrets` | Không đọc/chạm `.env`, `*.pem`, `Tai lieu du an`, `.agents`, `.vscode`; script LSP tạm chỉ đặt tại `$env:TEMP` và xoá sạch sau khi chạy. | Kiểm tra `$env:TEMP` sạch sau khi chạy LSP và không có secret trong code/test. |
| `04-honest-verification` | Mọi khẳng định PASS kèm raw output thật và số liệu chính xác từ lần chạy trong phiên này; tuyệt đối không chạy `scripts/run-ci-in-docker.*`. | Lưu và báo cáo đầy đủ raw output từ drift check, SQLFluff, Maven, LSP. |
| `05-backend-java` | Java 25 (`-Xlint:all -Werror`), DTO record bất biến, Spotless AOSP, SpotBugs `Max`/`Medium`, `clean` compile sạch sau khi xoá tệp `DT-02`. | `.\mvnw.cmd spotless:check`, `.\mvnw.cmd spotbugs:check`, `.\mvnw.cmd clean test`. |
| `06-database-flyway` | Xoá `V35/V36/V41/V42/V43/V44`; tạo `V53__staff_profile_edits_hs06.sql` (`20` prod) & `V54__dev_staff_profile_review_seed.sql` (`36` dev); `V54` không thêm user và không đổi `visibility` `V50`. | SQLFluff Docker (`sqlfluff/sqlfluff:4.5.0`) exit 0 + 9 bài test migration + migration test HS-06 (`outOfOrder(false)`). |
| `07-security-rbac` | 5 endpoint `/api/v1/staff/**` có `@PreAuthorize("hasRole('STAFF')")` và khai báo trong `RoutePolicyRegistry`; `UT-03` không lộ `email`/`phone`/`address`; lọc `q` chỉ trên `fullName`. | `StaffProfileReviewIntegrationTest`, `RoutePolicyRegistryTest`, `RbacPermissionMatrixIntegrationTest`, `SecurityHardeningIntegrationTest`. |
| `10-testing-strategy` | TDD RED -> GREEN; dùng `Clock` tiêm được; không `Thread.sleep`; Testcontainers `postgres:18.6-alpine`; cập nhật đủ 9 tệp test migration/AI/security + `OpenApiCoverageIntegrationTest`. | `.\mvnw.cmd clean test` (0 failures, 0 errors, 0 skipped). |
| `11-docs-and-bilingual` | `docs/hs06/PHASE0_ACK.md` dùng tiếng Việt đầy đủ dấu, không emoji; bình luận Java tiếng Anh giải thích lý do. | Rà soát file tạo/sửa không có emoji và đúng quy ước ngôn ngữ. |
| `12-ci-and-quality-gates` | Không chạy `scripts/run-ci-in-docker.*`; chạy đầy đủ `check-version-drift.mjs`, SQLFluff, Spotless, SpotBugs, Maven clean test. | Raw output exit 0 của từng lệnh kiểm chứng. |
| `13-backend-data-access-performance` | Dùng `JpaSpecificationExecutor<CandidateProfile>` cho queue `PENDING` (tránh untyped `null` PostgreSQL), `acquireUserLock` cho `SELF_SKILL`, `saveAndFlush` cho `@Version` khi sửa `HEADLINE`/`SUMMARY`. | `StaffProfileReviewIntegrationTest` & kiểm tra mã nguồn `ProfileReviewQueueService`, `StaffProfileReviewService`. |
| `14-backend-module-boundaries` | Không có cross-module FK hay SQL join; `staff_id`/`user_id` là scalar `BIGINT`; bỏ `DT-02` và khôi phục `CandidatePublicService`, `GapAnalysisService`, `learning/package-info.java` đúng `origin/develop`. | `git status` không còn module `learning/**` của `DT-02`; test boundary & migration PASS. |
| `15-backend-observability-ops` | Dùng `Clock` tiêm được (`OffsetDateTime.now(clock)`), SLF4J có tham số, không log PII/email/phone. | Kiểm tra `StaffProfileReviewService`, `ProfileReviewQueueService`, `CandidateProfile`. |
| `16-backend-integrations` | Giữ `@ApiResponse(400)` trên `approve`; cập nhật `OpenApiCoverageIntegrationTest` (`85` paths / `99` ops + `4/4` `public-jobs`, spot-check HS-06). | `OpenApiCoverageIntegrationTest` & `AiGovernanceIntegrationTest` PASS. |
| `using-rikkei-skills` | Tuân thủ Rules > Skills trong toàn bộ M1. | Đối chiếu checklist trước khi báo cáo orchestrator. |
| `backend-module-feature` | Bỏ `@Repository` trên JPA repo interfaces, giữ `SkillProfileService.toItem(...)` package-private, validate `HEADLINE <= 200`, `SUMMARY <= 2000`, `reason <= 500`, `SELF_SKILL` `[0,100]` `.setScale(2, HALF_UP)`. | `StaffProfileReviewIntegrationTest`, `spotless:check`, `spotbugs:check`. |
| `flyway-migration-authoring` | `V53` DDL (`IF NOT EXISTS`, check constraints, 3 indexes), `V54` DML idempotent (`WHERE NOT EXISTS` + `setval`), không FK sang `users`. | SQLFluff Docker + migration upgrade test `V51/V52 -> V53/V54` (`outOfOrder=false`). |
| `spring-security-rbac-endpoint` | `RoutePolicyRegistry` chỉ giữ `origin/develop` + 2 route HS-06 (`ROLE_STAFF`), loại bỏ 4 route `DT-02`. | `RoutePolicyRegistryTest`, `RbacPermissionMatrixIntegrationTest`. |
| `test-driven-development` | Viết/cập nhật test cho hành vi mới/sửa trước (RED), sau đó triển khai/hợp nhất code (GREEN) và kiểm chứng Real LSP (`0` errors, `0` warnings). | Log chạy test RED -> GREEN và kết quả `JDT.LS` + `SpringBoot.LS`. |

---

### 3. Phương pháp làm việc bắt buộc (Mandatory Working Method)

> "Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

---

### 4. Nhật ký Re-read trước mỗi nhóm thay đổi (Rule R1)

- Re-read: Rules 05, 06, 07, 10, 12, 13, 14 and skills using-rikkei-skills, backend-module-feature, flyway-migration-authoring, spring-security-rbac-endpoint, test-driven-development, before Change Group M1 (Clean removal of DT-02 and legacy HS-05 backend files, Flyway V53/V54 migrations, resolution of backend UU conflicts against origin/develop, HS-06 backend security/concurrency/spec hardening, and TDD/SQLFluff/Spotless/SpotBugs/Maven/LSP verification).
- Re-read: Rules 04, 08, 09, 10 and skills using-rikkei-skills, test-driven-development, frontend-feature-slice, frontend-visual-design, frontend-accessibility-audit, frontend-taste-anti-slop, before Change Group M2 (Clean removal of DT-02 and legacy HS-05 frontend files, resolution of frontend UU conflicts against origin/develop, Direction A redesign of StaffProfileReviewPage using 100% .rj-* primitives with 0 B added CSS <= 31,744 B gzip, portaled a11y dialog, stale selection/pagination/double-click fixes, and TDD verification).
- Re-read: Rules 10 and skills using-rikkei-skills, test-driven-development, verification-before-completion, before Change Group M3-E2E (Clean removal of DT-02 E2E test_learning_enrollment and RBAC probes, resolution of UU in test_openapi_docs.test.mjs to 85 paths / 99 operations plus 4/4 public-jobs and e2e/README.md, update of test_profile_visibility.test.mjs:427 for masked PendingProfileReviewResponse, creation of test_staff_profile_review.test.mjs with full seed restoration in after(), and fresh Docker stack E2E verification passing 36/36 in < 55s).
- Re-read: Rules 11 and skills using-rikkei-skills, docs-bilingual-update, verification-before-completion, before Change Group M3-Docs (Clean removal of DT-02 docs and screenshots, restoration of docs/01-architecture-overview.md from origin/develop plus bilingual section 4.8 for HS-06, update of agent-config/rules/10-testing-strategy.md and mirror sync, bilingual update of docs/hs06/{README,VERIFICATION,PR_DESCRIPTION,ROUND_REPORT}.md with zero plaintext passwords and `[PENDING HOST /browser]` status, cspell.json updates, and full doc/config gate verification).
- Re-read: Rules 04, 08, 09, 10 and skills test-driven-development, frontend-accessibility-audit, before Change Group M2-ChallengerAndHeaderCheck (Fix 3 Gate 2 Challenger findings in StaffProfileReviewPage.tsx with TDD regression tests and verify Candidate header bounding rect at 320px/375px on live Docker stack).
- Re-read: Rules 11 and skills using-rikkei-skills, docs-bilingual-update, before Change Group M3-Docs-Sync947 (Update agent-config/rules/10-testing-strategy.md and mirrors, docs/hs06/VERIFICATION.md, docs/hs06/ROUND_REPORT.md, docs/hs06/PR_DESCRIPTION.md, and docs/hs06/README.md with 947 FE tests, StaffProfileReviewPage.test.tsx 11 tests, 3 Challenger fixes, and 320/375 header 0-overlap measurements while keeping `[PENDING HOST /browser]`).
- Re-read: Rules 04, 10 and skills test-driven-development, before Change Group M2-FlakeFix (Fix existing race flake in ApplicationDetailPage.test.tsx:243 by awaiting enabled download button state before clicking second time).
- Re-read: Rules 04, 10 and skills test-driven-development, before Change Group M2-FlakeFix2 (Wrap passive useEffect assertions in await waitFor in ProfileVisibilitySection.test.tsx:315-317 and StaffProfileReviewPage.test.tsx:174,207,432,475 to eliminate React 19 multi-worker timing flakes).
- Re-read: Rules 11 and skills using-rikkei-skills, docs-bilingual-update, before Change Group M3-Docs-FinalBrowser (Update docs/hs06/{VERIFICATION,ROUND_REPORT,PR_DESCRIPTION,README}.md replacing `[PENDING HOST /browser]` with PASS (HOST-VERIFIED, 3 BATCHES) including exact Batch 1/2/3 live `/browser` evidence, and re-run sync/validate/gate-sync/version-drift/markdownlint/cspell).
