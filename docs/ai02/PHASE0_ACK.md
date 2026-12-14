# Ghi nhận và Tuân thủ Quy tắc Phase 0 (Phase 0 ACK & Rule Audit)

## Round AI-02: AI viết Giới thiệu và mô tả dự án từ dữ liệu hồ sơ đã xác thực (Task T023DBC, PR #37, nhánh `feature/T023DBC-ai-cv-verified-data` merge `origin/develop` `ae1fdd0`)

---

### 1. Danh sách các tài liệu, quy tắc và kỹ năng đã đọc trọn vẹn

Trước khi thực hiện bất kỳ chỉnh sửa nào trên mã nguồn hoặc tài liệu, toàn bộ các tài liệu chỉ đạo, cấu hình dự án, các quy tắc cốt lõi và các kỹ năng áp dụng đã được đọc đầy đủ:

1. **Văn bản chỉ đạo**:
   - `D:\GitHub\Rikkei\.agents\PROMPT_BASE_RULES_EN.txt` (54 dòng): Quy tắc nền tảng R0, R1, R2, R3.
   - `SPEC.md` (214 dòng): Đặc tả Stage 1 cho PR `#37` (`[AI-02] T023DBC`), hiện trạng merge `origin/develop` (`MERGE_HEAD = ae1fdd0`, `10` tệp `UU`), kế hoạch đánh số lại Flyway `V39/V40 -> V55/V56` (`21` prod / `38` dev), sửa lỗi nghiệp vụ/đồng thời/OpenAPI (§4: Verified Skills Only, bỏ `jobSkills()` khỏi allowlist `AiFabricationValidator` + thêm `"React"`, khoá bi quan `findByIdAndUserIdForUpdate` + gỡ `@Repository`, `CandidateProfile.updateSummary`, sửa OpenAPI `history()`), giải quyết `7` tệp `UU` backend và cập nhật/mở rộng bộ test.
   - `AI-02_T023DBC.md` (47 dòng): Đặc tả LMS chính thức cho task `T023DBC` (`[AI Career Assistant · AI-02] AI góp ý và viết CV từ dữ liệu đã xác thực`) và tiêu chí nghiệm thu.
2. **Cấu hình agent và dự án**:
   - `CLAUDE.md` (47 dòng), `GEMINI.md` (61 dòng), `AGENTS.md` (44 dòng), `docs/hs06/PHASE0_ACK.md` (81 dòng).
3. **Các Quy tắc cốt lõi đã đọc (`.claude/rules/`)**:
   - `01-project-context.md`, `02-git-and-delivery.md`, `03-safety-and-secrets.md`, `04-honest-verification.md`, `05-backend-java.md`, `06-database-flyway.md`, `07-security-rbac.md`, `10-testing-strategy.md`, `12-ci-and-quality-gates.md`, `13-backend-data-access-performance.md`, `14-backend-module-boundaries.md`, `15-backend-observability-ops.md`, `16-backend-integrations.md`.
4. **Các Kỹ năng áp dụng (`.claude/skills/`) và lý do áp dụng**:
   - `using-rikkei-skills`: Xác định thứ tự ưu tiên Rules > Skills và tải đúng quy trình cho Milestone M1.
   - `backend-module-feature`: Gỡ `@Repository` trên `AiDraftRepository`, bổ sung `CandidateProfile.updateSummary`, lọc chỉ kỹ năng đã xác thực (`verifiedScore != null`), giữ DTO record bất biến, tiêm `Clock`, sửa `AiCvDraftController.history()` OpenAPI annotation.
   - `flyway-migration-authoring`: Xoá `V39__ai_cv_drafts.sql` & `V40__dev_ai_drafts_seed.sql`; tạo `V55__ai_cv_drafts.sql` (`21` prod) và `V56__dev_ai_drafts_seed.sql` (`38` dev, bổ sung `SELECT setval(...)`, không sửa `candidate_profiles` hay `portfolio_projects`), sạch SQLFluff 4.5.0.
   - `spring-security-rbac-endpoint`: Bảo toàn `RoutePolicyRegistry` với 4 route `AI-02` (`CANDIDATE`, `methodScoped=true`, `devOnly=false`), kiểm chứng RBAC `401`/`403`/`403 MUST_CHANGE_PASSWORD`/`404`, kiểm tra `PiiMasker` và prompt fencing `<<< >>>`.
   - `test-driven-development`: Áp dụng RED -> GREEN khi cập nhật `AiFabricationValidatorTest`, `AiCvDraftIntegrationTest` (concurrent accept, self-skill exclusion, AI disabled 409, quota 429, `hr1` `MUST_CHANGE_PASSWORD`), `AiCvDraftMigrationIntegrationTest`, `OpenApiCoverageIntegrationTest`, `RoutePolicyRegistryTest`, `7` tệp `UU` backend và `3` tệp migration test (`Cv`, `SelfAssessment`, `StaffProfileReview`).
   - `backend-module-boundaries`: Bảo toàn ranh giới module `ai` và `candidate`: `ai_drafts` thuộc sở hữu `ai`, không FK vật lý liên module, giao tiếp `candidate` qua `CandidateCvAiService` và `company` qua `JobQueryService.getOpenJob`.
   - `backend-persistence-performance`: Bổ sung `LockModeType.PESSIMISTIC_WRITE` (`findByIdAndUserIdForUpdate`) chống race condition single-use trên `accept`/`discard`, duy trì index `idx_ai_drafts_cv_id_status_created_at`, `idx_ai_drafts_user_id` và `open-in-view: false`.
   - `api-contract-and-errors`: Bỏ `@Content(schema = @Schema(implementation = AiDraftResponse.class))` khỏi `@ApiResponse(200)` trên `AiCvDraftController.history()` để sinh đúng `PageResponseAiDraftResponse`, cập nhật `OpenApiCoverageIntegrationTest` (`89` paths / `103` ops + `4/4` `public-jobs`).
   - `security-review-checklist`: Xác minh `CvAiSnapshot` không chứa PII, `AiFabricationValidator` không đưa `jobSkills()` vào allowlist chống bịa, kiểm chứng `401`/`403`/`404` trên đủ 4 endpoint `AI-02`.
   - `systematic-debugging`: Giải quyết dứt điểm `7` tệp `UU` backend trên nền `origin/develop`, tìm đúng gốc rễ các test cần nâng số lượng migration (`20 -> 21`, `36 -> 38`) và lỗi logic anti-fabrication/concurrency.
   - `receiving-code-review`: Triển khai đầy đủ toàn bộ các điểm gia cố tại `SPEC.md` §2.2, §3 và §4.
   - `ci-local-and-debug` & `verification-before-completion`: Chạy thực tế `node scripts/check-version-drift.mjs`, SQLFluff Docker (`sqlfluff/sqlfluff:4.5.0`), `.\mvnw.cmd spotless:check`, `.\mvnw.cmd spotbugs:check`, `.\mvnw.cmd clean test`, và Real Language Servers (`JDT.LS` + `SpringBoot.LS`) với `0` errors / `0` warnings.

---

### 2. Ràng buộc cụ thể theo từng Quy tắc và Kỹ năng & Phương án kiểm chứng

| Quy tắc / Kỹ năng | Ràng buộc cụ thể cho Round AI-02 (M1) | Phương án kiểm chứng độc lập |
|---|---|---|
| `R0` | Giữ nguyên nhánh `feature/T023DBC-ai-cv-verified-data`, giữ toàn bộ thay đổi UNCOMMITTED; chỉ sửa `backend/**` (và khởi tạo `docs/ai02/PHASE0_ACK.md`), tuyệt đối không chạm `frontend/**`, `e2e/**`, `docs/**` khác, `agent-config/**`. | `git status` xác nhận đúng phạm vi sở hữu M1. |
| `R1` | Đọc trọn vẹn văn bản chỉ đạo, rules và skills áp dụng; tạo `docs/ai02/PHASE0_ACK.md` trước khi sửa mã và nối dòng `Re-read:`; Git tuyệt đối READ-ONLY. | `git rev-parse HEAD` & `MERGE_HEAD` giữ nguyên; mục 4 của `docs/ai02/PHASE0_ACK.md` có dòng `Re-read:`. |
| `R2` | Kiểm chứng giao diện trình duyệt thuộc vòng M2/M4 qua `/browser` (ngoài phạm vi code M1). | Bàn giao đầy đủ kết quả kiểm chứng backend/LSP cho orchestrator. |
| `R3` | Dùng tiền tố `[DANG CHAY]` hoặc `[CAN DUYET - DOI TEAM LEAD]` nếu gặp điểm cần Team Lead quyết định. | Kiểm tra cấu trúc báo cáo gửi orchestrator. |
| `01-project-context` | Giữ nguyên Java 25, Spring Boot 4.2.0, Flyway 12.11.0, Testcontainers 2.0.5, 5 roles và 20 skills chuẩn. | `node scripts/check-version-drift.mjs` exit 0. |
| `02-git-and-delivery` | Tuyệt đối không chạy `git commit/push/add/reset/stash/restore/switch`; giải quyết `7` tệp `UU` backend sạch conflict markers. | `git diff --check` và kiểm tra không còn `<<<<<<<` / `>>>>>>>`. |
| `03-safety-and-secrets` | Không đọc/chạm `.env`, `*.pem`, `Tai lieu du an`, `.agents`, `.vscode`; thư mục tạm LSP chỉ đặt trong `$env:TEMP` và xoá sạch sau khi chạy. | Kiểm tra `$env:TEMP` sạch sau khi chạy LSP và không có secret trong mã nguồn/test. |
| `04-honest-verification` | Mọi khẳng định PASS kèm raw output thật từ lần chạy sau cùng; tuyệt đối không chạy `scripts/run-ci-in-docker.*`. | Ghi đầy đủ raw outputs vào báo cáo gửi orchestrator. |
| `05-backend-java` | Java 25 (`-Xlint:all -Werror`), DTO record bất biến, Spotless AOSP, SpotBugs `Max`/`Medium`, `clean` compile sạch sau khi sửa. | `.\mvnw.cmd spotless:check`, `.\mvnw.cmd spotbugs:check`, `.\mvnw.cmd clean test`. |
| `06-database-flyway` | Xoá `V39` & `V40`; tạo `V55__ai_cv_drafts.sql` (`21` prod) & `V56__dev_ai_drafts_seed.sql` (`38` dev, có `setval`, không đụng `candidate_profiles` / `portfolio_projects`). | SQLFluff Docker (`sqlfluff/sqlfluff:4.5.0`) exit 0 + `AiCvDraftMigrationIntegrationTest` + các test migration khác. |
| `07-security-rbac` | 4 endpoint `AI-02` bảo vệ bởi `ROLE_CANDIDATE` (`RoutePolicyRegistry` + `@PreAuthorize`), `hr1` trả `403 MUST_CHANGE_PASSWORD`, anonymous `401`, foreign candidate `404`, zero PII trong `CvAiSnapshot`. | `RoutePolicyRegistryTest`, `AiCvDraftIntegrationTest`, `SecurityHardeningIntegrationTest`. |
| `10-testing-strategy` | TDD RED -> GREEN; dùng `Clock` tiêm được; không `Thread.sleep`; Testcontainers `postgres:18.6-alpine`; giải quyết 7 `UU` backend, cập nhật `Cv`, `SelfAssessment`, `StaffProfileReview`, `OpenApiCoverage`, `RoutePolicyRegistry`, tạo `AiCvDraftMigrationIntegrationTest`, mở rộng `AiFabricationValidatorTest` & `AiCvDraftIntegrationTest`. | `.\mvnw.cmd clean test` (0 failures, 0 errors, 0 skipped). |
| `12-ci-and-quality-gates` | Không chạy `scripts/run-ci-in-docker.*`; chạy đủ `check-version-drift.mjs`, SQLFluff, Spotless, SpotBugs, Maven clean test. | Raw output exit 0 cho từng lệnh. |
| `13-backend-data-access-performance` | Khoá bi quan `PESSIMISTIC_WRITE` (`findByIdAndUserIdForUpdate`) chống race condition single-use trên `AiDraft`; mutator hẹp `CandidateProfile.updateSummary`; giữ `open-in-view: false` và index `ai_drafts`. | `AiCvDraftIntegrationTest` (test 2 luồng song song `accept`: 1 trả `200`, 1 trả `409 AI_DRAFT_ALREADY_RESOLVED`). |
| `14-backend-module-boundaries` | `ai_drafts` do module `ai` sở hữu, không FK liên module, giao tiếp `candidate` qua `CandidateCvAiService`, `company` qua `JobQueryService.getOpenJob`. | `AiCvDraftMigrationIntegrationTest` kiểm tra 0 cross-module FK và ranh giới package. |
| `15-backend-observability-ops` | Dùng `Clock` tiêm được, SLF4J có tham số, không log PII. | Kiểm tra mã nguồn các service `ai` & `candidate`. |
| `16-backend-integrations` | Bỏ `content` override sai trên `AiCvDraftController.history()` để OpenAPI sinh `PageResponseAiDraftResponse`; cập nhật `OpenApiCoverageIntegrationTest` (`89` paths / `103` ops + spot-check `AI-02`). | `OpenApiCoverageIntegrationTest` & `AiGovernanceIntegrationTest` PASS. |
| `using-rikkei-skills` | Tuân thủ Rules > Skills xuyên suốt M1. | Đối chiếu checklist trước khi báo cáo. |
| `backend-module-feature` | Gỡ `@Repository` trên `AiDraftRepository`; chỉ lấy kỹ năng `verifiedScore != null`; bỏ `jobSkills()` khỏi `AiFabricationValidator.haystack()` + thêm `React`; `CandidateProfile.updateSummary`. | `AiFabricationValidatorTest`, `AiCvDraftIntegrationTest`, Spotless, SpotBugs, JDT.LS/SpringBoot.LS. |
| `flyway-migration-authoring` | `V55` DDL chuẩn PostgreSQL 18.6 (`BIGSERIAL`, `TIMESTAMPTZ DEFAULT NOW()`, CHECK constraints, 2 indexes, không FK liên module); `V56` DML idempotent + `setval`. | SQLFluff Docker + `AiCvDraftMigrationIntegrationTest`. |
| `spring-security-rbac-endpoint` | Giữ `RoutePolicyRegistry` chuẩn với 4 route `AI-02` (`CANDIDATE`, `methodScoped=true`, `devOnly=false`). | `RoutePolicyRegistryTest` & `AiCvDraftIntegrationTest`. |
| `test-driven-development` | Chạy test tái hiện lỗi / đặc tả mới (RED) trước khi hoàn thiện logic (GREEN), không `Thread.sleep`, kiểm tra Real LSP `0` errors / `0` warnings. | Raw log RED -> GREEN và output JDT.LS + SpringBoot.LS. |

---

### 3. Phương pháp làm việc bắt buộc (Mandatory Working Method)

> "Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

---

### 4. Nhật ký Re-read trước mỗi nhóm thay đổi (Rule R1)

- Re-read: Rules 05, 06, 07, 10, 12, 13, 14 and skills using-rikkei-skills, backend-module-feature, flyway-migration-authoring, spring-security-rbac-endpoint, test-driven-development, before Change Group M1 (Flyway V55/V56 renumbering from V39/V40, verified-skills-only & candidate-only anti-fabrication validator fixes, PESSIMISTIC_WRITE concurrency lock on AiDraft, CandidateProfile.updateSummary narrow mutator, OpenAPI history schema fix, resolution of 7 backend UU conflicts against origin/develop, and full Testcontainers/SQLFluff/Spotless/SpotBugs/LSP verification).
- Re-read: Rules 04, 08, 09, 10 and skills using-rikkei-skills, test-driven-development, frontend-feature-slice, frontend-visual-design, frontend-accessibility-audit, frontend-taste-anti-slop, before Change Group M2 (resolve UU conflicts in cvApi.ts and MyCvsPage.tsx, refactor AiDraftDialog.tsx to Direction A shared .rj-* primitives, slim cv.css within <= 31,744 B gzip-9 budget, extend TDD Vitest tests, and verify lint/typecheck/Vitest x3/build/contrast/agent-config).
- Re-read: Rules 01, 10, 11 and skills using-rikkei-skills, docker-e2e-verification, test-driven-development before Change Group M3-E2E (resolve UU conflict in test_openapi_docs.test.mjs to 89/103 + 4/4, create test_ai_cv_drafts.test.mjs covering RBAC/IDOR/closed JD/anti-fabrication/accept/discard/pagination with after() state restoration, register 37 suites in e2e/run-all.mjs and e2e/README.md, and run fresh Docker E2E at :00 with clean teardown).
- Re-read: Rules 01, 03, 06, 10, 11, 12, 16 and skills using-rikkei-skills before Change Group M3-Docs (update docs/01-architecture-overview.md EN/VI section 4.9 AI-02, update agent-config/rules/10-testing-strategy.md and sync .claude/.gemini mirrors, rewrite docs/ai02/{README,VERIFICATION,PR_DESCRIPTION,ROUND_REPORT}.md aligned with docs/hs06 standard and `PENDING HOST /browser` status, update cspell.json if needed, and verify all sync/lint/drift/diff checks).
- Re-read: Rules 05, 10 and skills test-driven-development before Change Group M1-Repair (AiFabricationValidator numeric boundary and .NET normalization).
- Re-read: Rules 04, 08, 09, 10, 11, 16 and skills using-rikkei-skills before Change Group M2-Repair and M3-Docs-Sync (sync updated 1712 BE and 964 FE counts and Challenger defect resolution).
- Re-read: Rules 04, 10, 11, 12 and skills using-rikkei-skills, docs-bilingual-update, verification-before-completion before Change Group M3-Docs-FinalBrowser (record Final Gate 1, Gate 2 Reviewer/Challenger PASS, check.ps1/check.sh 26/26 PASS, and HOST-VERIFIED PASS across 2 /browser batches 535ae13b and 984cff6a in docs/ai02/{README,VERIFICATION,PR_DESCRIPTION,ROUND_REPORT}.md).
