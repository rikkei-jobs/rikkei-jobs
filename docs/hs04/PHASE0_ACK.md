# Ghi nhận và Tuân thủ Quy tắc Phase 0 (Phase 0 ACK & Rule Audit)

## Round HS-04: CV của tôi — dựng CV từ hồ sơ theo mẫu Rikkei, xuất PDF có mã QR (Task T022FD8, PR #36, nhánh `feature/T022FD8-cv-builder-pdf-qr` merge `develop` `d333f0c`)

---

### 1. Danh sách các tài liệu, quy tắc và kỹ năng đã đọc trọn vẹn

Trước khi thực hiện bất kỳ chỉnh sửa nào trên mã nguồn hoặc tài liệu, toàn bộ các tài liệu chỉ đạo, cấu hình dự án, 16 quy tắc cốt lõi và các kỹ năng áp dụng đã được đọc đầy đủ:

1. **Văn bản chỉ đạo**:
   - `D:\GitHub\Rikkei\.agents\PROMPT_BASE_RULES_EN.txt` (54 dòng): Quy tắc nền tảng R0, R1, R2, R3.
   - `SPEC.md` (242 dòng): Đặc tả chi tiết cho Round HS-04 (PR `#36`), hiện trạng merge dở dang với `origin/develop` (`d333f0c`), danh sách 7 xung đột `UU`, đánh số lại Flyway `V37/V38` -> `V51/V52`, các yêu cầu cứng về đồng thời, bảo mật, PDF, OpenAPI, IDE/LSP, ranh giới `UT-01` (`CvPort`) và phân công M1/M2/M3.
   - `HS-04_T022FD8.md` (51 dòng): Đặc tả LMS chính thức cho task `T022FD8` (`[Hồ sơ năng lực · HS-04] CV: dựng từ hồ sơ theo mẫu Rikkei, xuất PDF có QR`), tiêu chí nghiệm thu và lịch sử PR `#36`.
2. **Cấu hình agent và dự án**:
   - `CLAUDE.md` (47 dòng), `GEMINI.md` (61 dòng), `AGENTS.md` (44 dòng), `docs/hs05/PHASE0_ACK.md` (87 dòng).
3. **Trọn bộ 16 Quy tắc cốt lõi (`.claude/rules/`)**:
   - `01-project-context.md` through `16-backend-integrations.md`.
4. **Các Kỹ năng áp dụng (`.claude/skills/`) và lý do áp dụng**:
   - `using-rikkei-skills`: Bắt buộc luôn áp dụng để xác định thứ tự ưu tiên Rules > Skills và tải đúng quy trình từng pha.
   - `flyway-migration-authoring`: Đánh số lại `V37__candidate_cv_hs04.sql` -> `V51__candidate_cv_hs04.sql` và `V38__dev_candidate_cv_seed.sql` -> `V52__dev_candidate_cv_seed.sql`, chuẩn hóa `.sqlfluff`, guard idempotent theo từng `public_token`, giữ ranh giới module (không FK sang `users`).
   - `backend-module-feature`: Bổ sung `CandidateCvLockService`, gỡ `@Repository` khỏi `CvRepository`, tối ưu `PublicProfileService` và `CvContentAssembler`, hoàn thiện `CvPdfRenderer` (phân biệt rõ `"Đã xác thực"` và `"Tự khai"`, an toàn `fullName == null`), kiểm tra `Clock` và `package-info.java`.
   - `backend-module-boundaries`: Bảo toàn ranh giới module `candidate`, không tạo FK liên module, tuyệt đối không triển khai `CvPort` hay chạm `recruitment/*` (`UT-01`).
   - `backend-persistence-performance`: Bổ sung `pg_advisory_xact_lock` chống race condition giới hạn 5 CV, projection nhẹ cho `PublicProfileService.byToken`, tránh query trùng `CandidateProfile` trong `CvContentAssembler`, giữ `@EntityGraph(attributePaths = "sections")` cho danh sách CV.
   - `spring-security-rbac-endpoint`: Giữ chặt Two-Key Door (`is_public = true AND visibility = 'PUBLIC'`) trên `/api/v1/public/profiles/{publicToken}`, kiểm chứng `RoutePolicyRegistryTest` và owner-only `404` trên `/api/v1/cvs/**`.
   - `api-contract-and-errors`: Bổ sung `@ApiResponse(429)` trên `PublicProfileController`, cập nhật `OpenApiCoverageIntegrationTest` (`83` paths / `97` ops default + `4` paths / `4` ops `public-jobs`), giữ đúng `ErrorResponse` và `409 CV_LIMIT_REACHED`.
   - `security-review-checklist`: Xác nhận không rò rỉ dữ liệu hồ sơ `PRIVATE`/`PENDING`/`REJECTED`, không lộ PII (`email`/`phone`/địa chỉ) trên endpoint công khai, không chứa secret hay mật khẩu thô.
   - `test-driven-development`: Áp dụng RED -> GREEN cho test đồng thời 6 luồng tạo CV (`CountDownLatch`), `CvMigrationIntegrationTest`, `CvPdfRenderer` (`"Đã xác thực"` / `"Tự khai"`, `fullName == null`, ligatures), `PublicProfileServiceTest`, `RoutePolicyRegistryTest`.
   - `systematic-debugging`: Xử lý triệt để 7 xung đột `UU` và cập nhật chính xác số đếm migration (`19` prod / `34` dev) và OpenAPI (`83/97` + `4/4`).
   - `receiving-code-review`: Xử lý toàn bộ nhận xét review PR `#36` và các chuẩn IDE/LSP từ `develop` (`@Repository`, `Clock`, null-safety, OpenAPI).
   - `ci-local-and-debug`: Kiểm chứng thực tế bằng `spotless:apply/check`, `spotbugs:check`, `clean test`, SQLFluff Docker container và Real Language Servers (`JDT.LS` + `SpringBoot.LS`).

---

### 2. Ràng buộc cụ thể theo từng Quy tắc và Kỹ năng & Phương án kiểm chứng

| Quy tắc / Kỹ năng | Ràng buộc cụ thể cho Round HS-04 | Phương án kiểm chứng độc lập |
|---|---|---|
| `R0` | Giữ nguyên nhánh `feature/T022FD8-cv-builder-pdf-qr`, để toàn bộ thay đổi ở trạng thái UNCOMMITTED; không chạm `recruitment/*` hay `CvPort`. | `git status` và `git diff --name-only` xác nhận phạm vi file được giao. |
| `R1` | Đọc trọn vẹn 16 rules và skills áp dụng; mỗi milestone M1/M2/M3 ghi dòng `Re-read:` vào `docs/hs04/PHASE0_ACK.md` trước khi sửa mã; Git chỉ đọc. | `git rev-parse HEAD` & `MERGE_HEAD` không đổi; kiểm tra mục 4 trong `docs/hs04/PHASE0_ACK.md`. |
| `R2` | Kiểm thử giao diện thực tế bằng `/browser` tại `http://127.0.0.1:3000` ở bước tổng hợp sau khi Docker stack chạy ổn định. | Giao kết quả kiểm chứng trình duyệt ở bước cổng `/browser` sau M1-M3. |
| `R3` | Dùng tiền tố `[DANG CHAY]` khi đang thực hiện hoặc `[CAN DUYET - DOI TEAM LEAD]` khi gặp stop-gate cần phê duyệt. | Kiểm tra định dạng thông điệp gửi caller/Team Lead. |
| `01-project-context` | Giữ đúng 5 vai trò, 20 kỹ năng chuẩn và các phiên bản công nghệ cố định (Java 25, Spring Boot 4.2.0, Flyway 12.11.0, PDFBox 3.0.8, ZXing 3.5.4). | `node scripts/check-version-drift.mjs` exit 0. |
| `02-git-and-delivery` | Git tuyệt đối READ-ONLY; xử lý `UU` trực tiếp trên đĩa không để sót marker xung đột. | `git diff --check` và tìm kiếm marker `<<<<<<<` / `>>>>>>>` rỗng. |
| `03-safety-and-secrets` | Không đọc/sửa `.env`, `*.pem`, `first-key.pem`, `Tai lieu du an`, `.agents`, `.vscode`; script LSP tạm chỉ đặt trong `$env:TEMP` và xóa ngay sau khi chạy. | Không còn file tạm trong `$env:TEMP` và không có secret trong mã/tài liệu. |
| `04-honest-verification` | Mọi kết luận PASS phải kèm raw stdout/stderr và số đếm test thực tế từ phiên chạy hiện tại. | Raw output của `spotless:check`, `spotbugs:check`, `clean test`, SQLFluff, LSP. |
| `05-backend-java` | Java 25 (`-Xlint:all -Werror`), DTO record bất biến, Spotless AOSP, SpotBugs `Max`/`Medium`, `clean` compile sạch. | `.\mvnw.cmd spotless:check; .\mvnw.cmd spotbugs:check; .\mvnw.cmd clean test`. |
| `06-database-flyway` | Đánh số `V51__candidate_cv_hs04.sql` (`19` prod) và `V52__dev_candidate_cv_seed.sql` (`34` dev); xóa `V37`/`V38`; không FK sang `users`; `.sqlfluff` sạch. | SQLFluff Docker exit 0 + `CvMigrationIntegrationTest` và toàn bộ migration tests PASS. |
| `07-security-rbac` | `/api/v1/cvs/**` chỉ cho `CANDIDATE` (owner-only `404`); `/api/v1/public/profiles/**` `PUBLIC` tuân thủ Two-Key Door (`is_public = true AND visibility = 'PUBLIC'`). | `CvControllerIntegrationTest`, `ProfileVisibilityIntegrationTest`, `RoutePolicyRegistryTest`, `SecurityHardeningIntegrationTest`. |
| `08-frontend-engineering` | Không sửa file FE trong phạm vi M1; giữ tương thích hợp đồng API cho M2 (`MyCvsPage`, `PublicProfilePage`). | `git diff --name-only` xác nhận M1 chỉ chạm đúng danh sách file được giao. |
| `09-frontend-design-bar` | Không emoji trong toàn bộ mã nguồn, bình luận, test, tài liệu. | Kiểm tra không chứa emoji trong các file M1 tạo/sửa. |
| `10-testing-strategy` | TDD RED -> GREEN; tiêm `Clock` thay cho `now()` trực tiếp; không `Thread.sleep`; Testcontainers `postgres:18.6-alpine`; query `userId` động trong test. | `.\mvnw.cmd clean test` (100% PASS, 0 failures/errors/skipped). |
| `11-docs-and-bilingual` | `docs/hs04/PHASE0_ACK.md` dùng tiếng Việt đầy đủ dấu, plain text, không secret/emoji; bình luận Java giải thích lý do bằng tiếng Anh. | Kiểm tra chính tả và quy tắc ngôn ngữ trên các file M1. |
| `12-ci-and-quality-gates` | Tuyệt đối không chạy `scripts/run-ci-in-docker.*`; đảm bảo Spotless, SpotBugs, Maven và SQLFluff vượt qua sạch. | Raw output từ Maven và SQLFluff Docker. |
| `13-backend-data-access-performance` | Advisory transaction lock `CandidateCvLockService` trước `countByUserId`; projection nhẹ trong `PublicProfileService.byToken`; tái sử dụng `CandidateProfile` trong `CvContentAssembler`. | Kiểm tra code và test đồng thời 6 luồng (`<= 5` CVs, `409 CV_LIMIT_REACHED`). |
| `14-backend-module-boundaries` | Khai báo sở hữu `cvs`, `cv_sections` trong `candidate/package-info.java`; tuyệt đối không triển khai `CvPort` hay chạm `recruitment/*` (`UT-01`). | `CvMigrationIntegrationTest` kiểm tra không FK liên module; không có thay đổi trong `recruitment/*`. |
| `15-backend-observability-ops` | Dùng `Clock` tiêm được trong `Cv`, `CvService`, `CandidateProfile`; log SLF4J có tham số, không lộ PII. | Kiểm tra nguồn `Cv.java`, `CvService.java`, `CandidateProfile.java`. |
| `16-backend-integrations` | `OpenApiCoverageIntegrationTest` & `AiGovernanceIntegrationTest` khớp `83` paths / `97` ops + `4` paths / `4` ops `public-jobs`; `@ApiResponse(429)` trên `PublicProfileController`. | `OpenApiCoverageIntegrationTest` và `AiGovernanceIntegrationTest` PASS. |
| `using-rikkei-skills` | Tuân thủ thứ tự ưu tiên Rules > Skills trong suốt M1. | Đối chiếu checklist từng skill trước khi bàn giao. |
| `flyway-migration-authoring` | `V51` DDL (`cvs`, `cv_sections`), `V52` per-`public_token` guard + `setval`, `.sqlfluff` sạch. | SQLFluff Docker lint + `CvMigrationIntegrationTest`. |
| `backend-module-feature` | Gỡ `@Repository` trên `CvRepository`, giữ `@Transactional(readOnly = true)`, `Clock` tiêm được, PDFBox/ZXing an toàn null. | `spotless:check`, `spotbugs:check`, `CvServiceTest`, `CvControllerIntegrationTest`. |
| `backend-module-boundaries` | Giữ ranh giới `candidate`, không chạm `recruitment/*` / `CvPort`. | Kiểm tra phạm vi diff và test ranh giới bảng. |
| `backend-persistence-performance` | `pg_advisory_xact_lock`, query nhẹ lấy `userId` theo `publicToken`, bỏ query trùng `CandidateProfile`. | `CvControllerIntegrationTest`, `PublicProfileServiceTest`. |
| `spring-security-rbac-endpoint` | Giữ Two-Key Door, `404` IDOR, `429` OpenAPI trên public profile, `RoutePolicyRegistryTest`. | `CvControllerIntegrationTest`, `RoutePolicyRegistryTest`, `SecurityHardeningIntegrationTest`. |
| `api-contract-and-errors` | OpenAPI `83/97` + `4/4`, `@ApiResponse(429)` trên `PublicProfileController`, giữ nguyên `409 CV_LIMIT_REACHED`. | `OpenApiCoverageIntegrationTest`. |
| `security-review-checklist` | Không lộ dữ liệu khi `PRIVATE`/`PENDING`/`REJECTED`, không lộ PII, không secret. | `PublicProfileServiceTest`, `ProfileVisibilityIntegrationTest`, `CvControllerIntegrationTest`. |
| `test-driven-development` | RED -> GREEN cho test đồng thời 6 luồng, `CvMigrationIntegrationTest`, kiểm tra `"Đã xác thực"` / `"Tự khai"` trên PDF. | Nhật ký chạy test RED -> GREEN. |
| `systematic-debugging` | Xử lý triệt để xung đột `UU` và đồng bộ đếm migration (`19` prod / `34` dev) + OpenAPI (`83/97`, `4/4`). | Toàn bộ test migration, security, AI governance PASS. |
| `receiving-code-review` | Giải quyết đầy đủ review PR `#36` (`fullName == null`, N+1, PDF ligature/label) và chuẩn IDE/LSP (`develop`). | Real LSP (`JDT.LS` & `SpringBoot.LS`) `0` diagnostics. |
| `ci-local-and-debug` | Chạy `spotless:apply/check`, `spotbugs:check`, `clean test`, SQLFluff, Real Language Servers qua `$env:TEMP`. | Raw output đầy đủ của tất cả công cụ kiểm tra. |

---

### 3. Phương pháp làm việc bắt buộc (Mandatory Working Method)

> "Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

---

### 4. Nhật ký Re-read trước mỗi nhóm thay đổi (Rule R1)

- Re-read: Rules 01, 02, 03, 04, 05, 06, 07, 10, 11, 12, 13, 14, 15, 16 and skills using-rikkei-skills, flyway-migration-authoring, backend-module-feature, backend-module-boundaries, backend-persistence-performance, spring-security-rbac-endpoint, api-contract-and-errors, security-review-checklist, test-driven-development, systematic-debugging, receiving-code-review, ci-local-and-debug, before Change Group M1 (Resolve UU conflicts, renumber Flyway V37/V38 -> V51/V52, update migration/OpenAPI tests, and implement backend concurrency, query, PDF, Clock, and IDE/LSP hardenings).
- Re-read: Rules 04, 08, 09, 10 and skills using-rikkei-skills, test-driven-development, frontend-feature-slice, frontend-visual-design, frontend-accessibility-audit, frontend-taste-anti-slop, before Change Group M2 (HS-04 frontend CSS budget/main.tsx consolidation, Direction A/a11y/inFlightRef/toggleItem/updateCv/rj-dialog fixes, Prettier, and Vitest suite).
- Re-read: Rules 10 and skills using-rikkei-skills, test-driven-development, verification-before-completion, before Change Group M3-E2E (Resolve UU conflict in e2e/tier1-features/test_openapi_docs.test.mjs, add e2e/tier1-features/test_cv_builder.test.mjs, register suite in e2e/run-all.mjs, update e2e/README.md, and verify full E2E suite on fresh Docker stack).
- Re-read: Rules 11 and skills using-rikkei-skills, docs-bilingual-update, verification-before-completion, before Change Group M3-Docs (Update docs/01-architecture-overview.md, agent-config/rules/10-testing-strategy.md and synced mirrors, docs/hs04/README.md, docs/hs04/VERIFICATION.md, docs/hs04/PR_DESCRIPTION.md, docs/hs04/ROUND_REPORT.md, and cspell.json).
- Re-read: Rules 11 and skills using-rikkei-skills, docs-bilingual-update, before Change Group M3-Docs-Sync936 (Update FE Vitest 934 -> 936, CSS gzip 31,682 B -> 31,673 B, MyCvsPage.test.tsx 11 -> 13, and M2 Gate 2 fixes across agent-config/rules/10-testing-strategy.md and docs/hs04/*).
- Re-read: Rules 11 and skills using-rikkei-skills, docs-bilingual-update, before Change Group M3-Docs-Defect1 (Update BE tests 1666 -> 1668, E2E 2890 -> 2892 assertions / 17284 -> 17285 lines, DEFECT #1 UpdateProfileRequest.publicProfile Jackson 3 fix, and `[PENDING HOST /browser RE-TEST DEFECT #1]` across agent-config/rules/10-testing-strategy.md and docs/hs04/*).
- Re-read: Rules 11 and skills using-rikkei-skills, docs-bilingual-update, before Change Group M3-Docs-FinalBrowser (Update CvControllerIntegrationTest 11 -> 12, add CandidateProfileHs02Test 13, and replace pending browser markers with HOST-VERIFIED PASS across docs/hs04/*).
- Re-read: Rules 04, 08, 09, 10 and skills test-driven-development, frontend-accessibility-audit, before Change Group M2-Gate2-Fix (Fix desktop 1.75rem touch targets >= 24px under 87.5% root, catalog loading/error state & clear stale error on CV switch, item.id === null checked state matching section.included, and trimmed catalog.fullName in preview).
- Re-read: Rules 05, 07, 10 and skills test-driven-development, api-contract-and-errors, before Change Group M1-BrowserDefect1 (Fix PUT /api/v1/profiles/me HTTP 400 when legacy deprecated publicProfile is omitted in JSON by changing UpdateProfileRequest.publicProfile to Boolean and adding TDD RED -> GREEN integration test verifying live headline update reflects in CV PDF).
- Re-read: Rules 10 and skills using-rikkei-skills, test-driven-development, verification-before-completion, before Change Group M3-E2E-Defect1 (Update e2e/tier1-features/test_cv_builder.test.mjs to verify PUT /api/v1/profiles/me without deprecated publicProfile field, live PDF export, and profile restoration, then recount E2E stats and update e2e/README.md if needed).
