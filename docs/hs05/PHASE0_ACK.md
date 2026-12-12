# Ghi nhận và Tuân thủ Quy tắc Phase 0 (Phase 0 ACK & Rule Audit)

## Round HS-05: Công khai hồ sơ có đồng ý, cán bộ duyệt hồ sơ (Task T022E95, PR #32, nhánh `feature/t022e95-profile-visibility` merge `develop` `965efed`)

---

### 1. Danh sách các tài liệu, quy tắc và kỹ năng đã đọc trọn vẹn

Trước khi thực hiện bất kỳ chỉnh sửa nào trên mã nguồn hoặc tài liệu, toàn bộ các tài liệu chỉ đạo, cấu hình dự án, 16 quy tắc cốt lõi và các kỹ năng áp dụng đã được đọc đầy đủ:

1. **Văn bản chỉ đạo**:
   - `D:\GitHub\Rikkei\.agents\PROMPT_BASE_RULES_EN.txt` (54 dòng): Quy tắc nền tảng R0, R1, R2, R3.
   - `SPEC.md` (243 dòng) và `ORIGINAL_REQUEST.md` (104 dòng) trong thư mục teamwork state: Đặc tả chi tiết cho Round HS-05, hiện trạng merge dở dang (`HEAD 1e1ab28`, `MERGE_HEAD 965efed`), danh sách phát hiện `F-MERGE-*`, `F-MIG-COUNT-07`, `F-DB-*`, `F-BE-*`, `F-IDE-*`, `F-FE-*`, `F-E2E-01`, `F-DOC-01`, hợp đồng phụ thuộc với `HS-01`, `HS-02`, `HS-03`, `DG-02`, `DG-04`, `TT-01`, `UT-01/02/03`, `DN-03/06`, `HS-06`.
2. **Cấu hình agent và dự án**:
   - `CLAUDE.md` (47 dòng), `GEMINI.md` (61 dòng), `AGENTS.md` (44 dòng).
3. **Trọn bộ 16 Quy tắc cốt lõi (`.claude/rules/`)**:
   - `01-project-context.md` through `16-backend-integrations.md`.
4. **Các Kỹ năng áp dụng (`.claude/skills/`) và lý do áp dụng**:
   - `using-rikkei-skills`: Bắt buộc luôn áp dụng để xác định thứ tự ưu tiên Rules > Skills và tải đúng quy trình từng pha.
   - `flyway-migration-authoring`: Giữ nguyên số phiên bản `V35__profile_visibility_hs05.sql` và `V36__dev_profile_visibility_seed.sql`, bổ sung index `idx_candidate_profiles_visibility_updated_at` cho `HS-06`, sửa comment `V26 -> V32` và idempotent per-row guard cho `V36`, đảm bảo `.sqlfluff` sạch.
   - `backend-module-feature`: Tinh chỉnh `CandidateProfile` (overload `Clock`/`OffsetDateTime`), xóa dead method `CandidateProfileService.isProfilePublic`, `saveAndFlush` trong `ProfileVisibilityService`, import sạch + `@ApiResponse(400)` trên `ProfileReviewController`, giữ nguyên 7 endpoint tương thích ngược `HS-06`.
   - `backend-module-boundaries`: Bảo toàn ranh giới module `candidate`, không tạo FK liên module, dùng duy nhất `CandidatePublicService#isProfilePublic` cho mọi module khác (`internship`, `assessment`).
   - `backend-persistence-performance`: Bổ sung index `(visibility, updated_at)`, dùng `PropertyPath.of(...)` với explicit typed lambda cho `Sort.by` trong `ProfileReviewPagination`, `saveAndFlush` fail-fast cho `@Version` optimistic locking.
   - `spring-security-rbac-endpoint`: Giữ chặt Two-Key Door (`is_public = true AND visibility = 'PUBLIC'`) trên `/skills`, `/evaluations`, `/portfolio`, `/internships`, `/files/{id}`, bảo toàn `cv-snapshot` (`UT-01/02`) và không lộ `email`/`phone` (`UT-03`).
   - `api-contract-and-errors`: Cập nhật `OpenApiCoverageIntegrationTest` (`77` paths / `88` operations + spot-check 7 endpoint & 5 schema HS-05) và `@ApiResponse(400)` trên `ProfileReviewController#approve`.
   - `security-review-checklist`: Xác nhận không rò rỉ dữ liệu hồ sơ `PRIVATE`/`PENDING`/`REJECTED`, không lộ PII `email`/`phone` qua endpoint HR, không chứa secret.
   - `test-driven-development`: Áp dụng RED -> GREEN khi bổ sung test trong `ProfileVisibilityIntegrationTest` (dynamic user resolution, reset đầy đủ `candidate1/2/3`, ma trận endpoint HR 404/200, `cv-snapshot`, zero PII) và `ProfileVisibilityServiceTest`.
   - `systematic-debugging`: Xác định và xử lý nguyên nhân gốc rễ các xung đột `UU` sau merge `develop` (`965efed`) và các sai lệch số đếm migration/OpenAPI.
   - `receiving-code-review`: Xử lý triệt để toàn bộ review findings từ PR #32 (`PRR_kwDOVo8hAc8AAAABb4ShSQ`) và các điểm IDE/LSP (`@Repository`, `PropertyPath`, null-safety).
   - `ci-local-and-debug`: Kiểm chứng bằng `spotless:check`, `spotbugs:check`, `clean test`, SQLFluff Docker container và Real Language Servers (`JDT.LS` + `SpringBoot.LS`).

---

### 2. Ràng buộc cụ thể theo từng Quy tắc và Kỹ năng & Phương án kiểm chứng

| Quy tắc / Kỹ năng | Ràng buộc cụ thể cho Round HS-05 | Phương án kiểm chứng độc lập |
|---|---|---|
| `R0` | Giữ nguyên nhánh `feature/t022e95-profile-visibility`, mọi chỉnh sửa giữ trạng thái UNCOMMITTED; không sửa tên/số phiên bản `V35`/`V36`. | `git status` và kiểm tra danh sách file `V35`, `V36` còn nguyên vẹn. |
| `R1` | Đọc toàn văn 16 rules và skills áp dụng; ghi `Re-read:` vào `docs/hs05/PHASE0_ACK.md` trước mỗi nhóm thay đổi; Git chỉ đọc. | `git rev-parse HEAD` & `MERGE_HEAD` không đổi; nội dung `docs/hs05/PHASE0_ACK.md`. |
| `R2` | Mọi kiểm tra giao diện / trình duyệt thực tế được điều phối qua Host/Parent `/browser` ở M4 sau khi stack Docker khỏe mạnh. | Bàn giao kiểm thử trình duyệt ở giai đoạn M4 (ngoài phạm vi code M1). |
| `R3` | Sử dụng tiền tố `[DANG CHAY]` hoặc `[CAN DUYET - DOI TEAM LEAD]` khi cần quyết định từ Team Lead. | Kiểm tra định dạng báo cáo gửi caller/Team Lead. |
| `01-project-context` | Giữ đúng 5 roles, 20 kỹ năng chuẩn, các phiên bản công nghệ cố định (Java 25, Spring Boot 4.2.0, Flyway 12.11.0). | `node scripts/check-version-drift.mjs` exit 0. |
| `02-git-and-delivery` | Git tuyệt đối READ-ONLY (không `add`, `commit`, `push`, `reset`, `stash`, `rebase`, `switch`, `restore`); giải quyết `UU` trực tiếp trên đĩa. | `git diff --check` và tìm kiếm marker `<<<<<<<` / `>>>>>>>` rỗng. |
| `03-safety-and-secrets` | Không đọc/chạm `.env`, `*.pem`, `first-key.pem`, `Tai lieu du an`, `.agents`, `.vscode`; script LSP tạm chỉ đặt ở `$env:TEMP` và xóa ngay sau khi chạy. | Kiểm tra không còn file tạm trong `$env:TEMP` và không có secret trong mã nguồn. |
| `04-honest-verification` | Mọi báo cáo PASS phải kèm stdout/stderr thực tế và số lượng test chính xác từ lần chạy trong phiên này. | Raw output của `spotless:check`, `spotbugs:check`, `clean test`, SQLFluff, LSP. |
| `05-backend-java` | Java 25 (`-Xlint:all -Werror`), DTO record bất biến, Spotless AOSP, SpotBugs `Max`/`Medium`, `clean` compile sạch. | `.\mvnw.cmd spotless:check; .\mvnw.cmd spotbugs:check; .\mvnw.cmd clean test`. |
| `06-database-flyway` | Giữ nguyên `V35` (18 prod) và `V36` (32 dev); index `idx_candidate_profiles_visibility_updated_at` idempotent; `V36` idempotent từng dòng; `.sqlfluff` sạch. | `sqlfluff` container exit 0 + `FlywayMigrationIntegrationTest`, `ProfileSeparationIntegrationTest`. |
| `07-security-rbac` | Two-Key Door (`is_public=true AND visibility='PUBLIC'`) bảo vệ toàn bộ endpoint hồ sơ HR; bảo toàn `cv-snapshot` (`UT-01/02`) và zero PII (`UT-03`). | `ProfileVisibilityIntegrationTest`, `SecurityHardeningIntegrationTest`. |
| `08-frontend-engineering` | Không sửa file FE trong phạm vi M1; giữ nguyên API contract 7 endpoint HS-05 cho M2/FE sử dụng. | `git diff --name-only` xác nhận M1 chỉ chạm đúng danh sách file được giao. |
| `09-frontend-design-bar` | Không emoji trong toàn bộ file tài liệu/code/test; không chạm UI ngoài phạm vi M1. | Kiểm tra không chứa ký tự emoji trong các file M1 tạo/sửa. |
| `10-testing-strategy` | TDD RED -> GREEN; `Clock` tiêm được thay cho `OffsetDateTime.now()` trực tiếp; không `Thread.sleep`; Testcontainers `postgres:18.6-alpine`; reset đầy đủ state V36. | `.\mvnw.cmd clean test` (0 failures, 0 errors, 0 skipped). |
| `11-docs-and-bilingual` | `docs/hs05/PHASE0_ACK.md` viết bằng tiếng Việt đầy đủ dấu, plain text, không mật khẩu, không emoji; comment code bằng tiếng Anh giải thích lý do. | Kiểm tra chính tả và quy tắc dấu tiếng Việt / tiếng Anh. |
| `12-ci-and-quality-gates` | Tuyệt đối không chạy `scripts/run-ci-in-docker.*`; đảm bảo các cổng Maven và SQLFluff vượt qua sạch. | Raw output từ Maven và Docker SQLFluff. |
| `13-backend-data-access-performance` | Bổ sung `idx_candidate_profiles_visibility_updated_at`; dùng `saveAndFlush` fail-fast cho `@Version`; `PropertyPath.of(...)` type-safe sorting. | Kiểm tra `V35`, `ProfileReviewPagination.java`, `ProfileVisibilityService.java`. |
| `14-backend-module-boundaries` | Xóa dead method `CandidateProfileService.isProfilePublic`, giữ duy nhất `CandidatePublicService#isProfilePublic` cho giao tiếp liên module. | Kiểm tra không có truy vấn chéo module hay FK vật lý sang `users`. |
| `15-backend-observability-ops` | Dùng injected `Clock` khi tạo `CandidateProfile(userId, now)`; log SLF4J có tham số, không lộ PII. | Kiểm tra `CandidateProfile.java`, `CandidateProfileService.java`, `ProfileVisibilityService.java`. |
| `16-backend-integrations` | `OpenApiCoverageIntegrationTest` & `AiGovernanceIntegrationTest` khớp `77` paths / `88` operations; `@ApiResponse(400)` đầy đủ trên `ProfileReviewController#approve`. | Chạy `OpenApiCoverageIntegrationTest` và `AiGovernanceIntegrationTest` PASS. |
| `using-rikkei-skills` | Tuân thủ thứ tự ưu tiên Rules > Skills trong suốt M1. | Đối chiếu checklist từng skill trước khi báo cáo. |
| `flyway-migration-authoring` | Giữ `V35`/`V36`, dùng `IF NOT EXISTS`, per-row `NOT EXISTS`, `.sqlfluff` sạch. | SQLFluff Docker lint + migration integration tests. |
| `backend-module-feature` | Tuân thủ kiến trúc phân tầng, DTO record, `@Transactional`, Spotless/SpotBugs sạch. | `spotless:check`, `spotbugs:check`, `ProfileVisibilityServiceTest`. |
| `backend-module-boundaries` | Duy trì `CandidatePublicService` làm cổng giao tiếp duy nhất cho cờ công khai. | Rà soát import và caller trong `candidate` và các module khác. |
| `backend-persistence-performance` | Index mới phục vụ HS-06, `saveAndFlush` trước audit log, `PropertyPath.of` với explicit typed lambda. | Real LSP (`JDT.LS` & `SpringBoot.LS`) 0 cảnh báo. |
| `spring-security-rbac-endpoint` | Kiểm chứng mọi đường đọc HR trả 404 khi chưa `PUBLIC` và 200 khi `PUBLIC`, trừ `cv-snapshot`. | `ProfileVisibilityIntegrationTest` + `SecurityHardeningIntegrationTest`. |
| `api-contract-and-errors` | OpenAPI `77/88`, đầy đủ `@ApiResponse(400)` trên `approve`, không thay đổi chữ ký 7 endpoint HS-05. | `OpenApiCoverageIntegrationTest`. |
| `security-review-checklist` | Không lộ `email`/`phone` trên API HR, không secret, không FK liên module. | Assertions PII trong `ProfileVisibilityIntegrationTest`. |
| `test-driven-development` | Viết/chạy test mô tả hành vi thiếu trước (RED) rồi mới hoàn thiện fix (GREEN). | Log chạy test RED -> GREEN cho `ProfileVisibilityIntegrationTest` & `ProfileVisibilityServiceTest`. |
| `systematic-debugging` | Giải quyết triệt để xung đột merge `UU` và đếm migration theo hiện trạng thật (`18` prod / `32` dev). | Tất cả migration test và `AiGovernanceIntegrationTest` PASS. |
| `receiving-code-review` | Xử lý 100% nhận xét review PR #32 và các vấn đề IDE/LSP. | Đối chiếu từng mục trong `SPEC.md` mục 1.2 và 2.1-2.3. |
| `ci-local-and-debug` | Chạy `spotless:apply/check`, `spotbugs:check`, `clean test`, SQLFluff, và Real Language Servers qua `$env:TEMP`. | Raw output đầy đủ của tất cả các lệnh xác minh. |

---

### 3. Phương pháp làm việc bắt buộc (Mandatory Working Method)

> "Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

---

### 4. Nhật ký Re-read trước mỗi nhóm thay đổi (Rule R1)

- Re-read: Rules 02, 04, 05, 06, 07, 10, 13, 14, 15, 16 and skills using-rikkei-skills, flyway-migration-authoring, backend-module-feature, backend-module-boundaries, backend-persistence-performance, spring-security-rbac-endpoint, api-contract-and-errors, security-review-checklist, test-driven-development, systematic-debugging, receiving-code-review, ci-local-and-debug, before Change Group M1 (Phase 0 ACK, DB V35/V36, merge conflict resolution, and backend/IDE fixes).
- Re-read: Rules 04, 08, 09, 10 and skills using-rikkei-skills, test-driven-development, frontend-feature-slice, frontend-visual-design, frontend-accessibility-audit, frontend-taste-anti-slop, before Change Group M2 (Frontend visibility status sync, Direction A tokens/primitives, CSS budget, a11y/focus/pagination fixes, Prettier, and Vitest suite).
- Re-read: Rules 02, 04, 07, 10, 12, 16 and skills using-rikkei-skills, test-driven-development, api-contract-and-errors, ci-local-and-debug, before Change Group M3-E2E (Resolve test_openapi_docs.test.mjs UU conflict, author Tier-1 E2E test_profile_visibility.test.mjs, register in e2e/run-all.mjs, and verify fresh-stack E2E at :00).
- Re-read: Rules 04, 10, 11, 12 and skills using-rikkei-skills, docs-bilingual-update, requesting-code-review, before Change Group M3-Docs (Update agent-config/rules/10-testing-strategy.md + mirrors, bilingual docs/01-architecture-overview.md, docs/hs05/*, and cspell.json).
- Re-read: Rules 04, 08, 09, 10 and skills using-rikkei-skills, test-driven-development, frontend-feature-slice, receiving-code-review, before Change Group M2-Fix (Add synchronous inFlightRef double-click guard in ProfileVisibilitySection.tsx + 3 regression tests, and fix CandidateProfilePage.test.tsx async race -> 918/918 x3).
- Re-read: Rules 02, 04, 06, 10, 11, 12 and skills using-rikkei-skills, flyway-migration-authoring, docs-bilingual-update, requesting-code-review, ci-local-and-debug, before Change Group M3-V49-Sync (Renumber HS-05 Flyway migrations V35/V36 -> V49/V50 after empirical FlywayValidateException on origin/develop V47/V48 -> 1633/1633 BE tests, 0 LSP, and synchronize E2E, agent-config, architecture overview, and docs/hs05/*).
- Re-read: Rules 04, 10, 11, 12 and skills using-rikkei-skills, docs-bilingual-update, requesting-code-review, verification-before-completion, handoff-to-team-lead, before Change Group M4-Final-Docs (Update e2e/README.md V50 seed note, finalize docs/hs05/VERIFICATION.md & docs/hs05/PR_DESCRIPTION.md with Gate 1/Gate 2/Browser results, and author docs/hs05/ROUND_REPORT.md).
