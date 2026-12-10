# Ghi nhận và Tuân thủ Quy tắc Phase 0 (Phase 0 ACK & Rule Audit)

## Round DG-02: Đánh giá bản thân của ứng viên so với kết quả đo (Task T022DB0, nhánh `feature/t023bc4-self-assement`)

---

### 1. Danh sách các tài liệu, quy tắc và kỹ năng đã đọc trọn vẹn

Trước khi thực hiện bất kỳ chỉnh sửa nào trên mã nguồn hoặc tài liệu, toàn bộ các tài liệu chỉ đạo, cấu hình dự án, 16 quy tắc cốt lõi và các kỹ năng áp dụng đã được đọc đầy đủ:

1. **Văn bản chỉ đạo**:
   - `D:\GitHub\Rikkei\.agents\PROMPT_DG02_EN.txt` (194 dòng): Đặc tả chi tiết cho Round DG-02, hiện trạng merge dở dang (`HEAD aef3161`, `MERGE_HEAD 7a5c9f6`, 346 mục `git status --porcelain -uall`, 10 tệp `UU`), danh sách phát hiện `B1..B15`, `F1..F10`, `D1`, yêu cầu BE/FE/E2E/Docs/Browser và verification.
   - `D:\GitHub\Rikkei\.agents\PROMPT_BASE_RULES_EN.txt` (54 dòng): Quy tắc nền tảng R0, R1, R2, R3.
2. **Cấu hình agent và dự án**:
   - `CLAUDE.md` (47 dòng), `GEMINI.md` (61 dòng), `AGENTS.md` (44 dòng).
3. **Trọn bộ 16 Quy tắc cốt lõi (`.claude/rules/`)**:
   - `01-project-context.md` through `16-backend-integrations.md`.
4. **Các Kỹ năng áp dụng (`.claude/skills/`) và lý do áp dụng**:
   - `using-rikkei-skills`: Bắt buộc luôn áp dụng để xác định thứ tự ưu tiên Rules > Skills và tải đúng quy trình từng pha.
   - `test-driven-development`: Bắt buộc cho Section 2 (B1..B14) và Section 3.6 (FE Vitest), tái hiện lỗi ĐỎ trước khi sửa XANH.
   - `systematic-debugging`: Tái hiện từng phát hiện `B1..B15`, `F1..F10`, `D1` và chẩn đoán nguyên nhân gốc rễ.
   - `flyway-migration-authoring`: Đổi tên `V29 -> V35` (prod) và `V28 -> V36` (dev), khôi phục `V7__evaluation.sql`, chuyển `ALTER CONSTRAINT` sang `V35`, format theo `.sqlfluff`.
   - `backend-module-boundaries`: Loại bỏ vi phạm ranh giới `assessment` -> `candidate` (B3), mở rộng `CandidatePublicService` với DTO record bất biến, không ghi thẳng `skill_scores`.
   - `backend-module-feature` & `backend-persistence-performance`: Triển khai `SelfAssessment` durable qua `SkillRecomputeService` + `CandidateSkillLockService`, dùng injected `Clock`, `OffsetDateTime`/`Instant`, `@Transactional(rollbackFor = Exception.class)`, thứ tự deterministic.
   - `spring-security-rbac-endpoint`: Giữ deny-by-default `RoutePolicyRegistry` chỉ cho `CANDIDATE` trên 3 route DG-02, 401 anonymous, 403 cho `HR`/`MENTOR`/`STAFF`/`ADMIN`.
   - `api-contract-and-errors`: Bỏ `@ExceptionHandler(ResponseStatusException.class)` chung (B11), chuẩn hóa `409 SELF_ASSESSMENT_TOO_SOON` & `SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED`, `400 VALIDATION_ERROR`, cập nhật OpenAPI.
   - `security-review-checklist`: Kiểm tra XSS, không echo raw IDs ở lỗi 400, không lộ dữ liệu người khác, không chứa secret.
   - `module-domain-knowledge`: Bảo toàn hợp đồng HS-01 (`SELF` skill_evidence) và DG-01 (`evaluation_templates` `INTERNSHIP` vs `SELF_ASSESSMENT`).
   - `receiving-code-review` & `requesting-code-review`: Xử lý triệt để toàn bộ review findings từ Team Lead và chuẩn bị bằng chứng cho review.
   - `frontend-feature-slice`: Tái cấu trúc slice tự đánh giá theo 4 trạng thái async, `AbortController`, xử lý 401/403/404/409.
   - `frontend-visual-design`, `frontend-iconography`, `frontend-motion-design`, `frontend-accessibility-audit`, `frontend-taste-anti-slop`: Tái thiết kế giao diện DG-02 trên Direction A, dùng token thật trong `design-tokens.css`, `<Icon />`, `.rj-tabs`, `.rj-dialog*`, tuân thủ ngân sách CSS `<= 31,744 B` gzip và JS `<= 105 kB` gzip, WCAG 2.2 AA, `prefers-reduced-motion`, không emoji, không màu cứng.
   - `docs-bilingual-update`, `ci-local-and-debug`, `verification-before-completion`, `handoff-to-team-lead`: Viết `docs/dg02/README.md`, `ROUND_REPORT.md`, chạy 26 gates (`.\check.ps1`, `./check.sh`), giữ working tree uncommitted, đề xuất commit `T022DB0:`.

---

### 2. Ràng buộc cụ thể theo từng Quy tắc và Kỹ năng & Phương án kiểm chứng

| Quy tắc / Kỹ năng | Ràng buộc cụ thể cho Round DG-02 | Phương án kiểm chứng độc lập |
|---|---|---|
| `01-project-context` | Giữ đúng 5 roles, 20 kỹ năng chuẩn, không đổi phiên bản công nghệ; tiền tố commit `T022DB0:`. | `node scripts/check-version-drift.mjs` exit 0. |
| `02-git-and-delivery` | Git tuyệt đối READ-ONLY (không `git add`, `commit`, `merge`, `reset`, `checkout`, `restore`, `mv`, `rm`, `stash`); giải quyết 10 xung đột `UU` bằng chỉnh sửa trực tiếp trên đĩa. | `git rev-parse HEAD` & `MERGE_HEAD` giữ nguyên, `grep -rn "^<<<<<<<\|^>>>>>>>"` rỗng. |
| `03-safety-and-secrets` | Không đọc/chạm `.env`, `*.pem`, `first-key.pem`, `Tai lieu du an`, `.agents`, `.vscode`; chỉ ghi trong `rikkei-jobs`; backup falsifiability để trong `$env:TEMP` và xóa sau khi khôi phục. | Quét secret sạch sẽ và xác minh `$env:TEMP` đã dọn backup. |
| `04-honest-verification` | Tái hiện lỗi trước khi sửa; mọi số liệu trong báo cáo lấy từ output chạy thực tế; 5 kiểm chứng falsifiability kèm SHA-256. | Raw stdout/stderr và đối chiếu SHA-256 trong `ROUND_REPORT.md`. |
| `05-backend-java` | Java 25, DTO record bất biến, không Lombok/MapStruct, `-Xlint:all -Werror`, Spotless AOSP, SpotBugs clean; chạy `clean` build sau khi đổi tên/xóa file. | `backend\.\mvnw.cmd spotless:check spotbugs:check clean test`. |
| `06-database-flyway` | Khôi phục `V7__evaluation.sql` từ `origin/develop`; đổi `V29 -> V35` (prod) và `V28 -> V36` (dev); không FK liên module (`user_id` là `BIGINT`), `TIMESTAMPTZ`, idempotent, `.sqlfluff` sạch. | `FlywayMigrationIntegrationTest`, `ProfileSeparationIntegrationTest`, `sqlfluff`. |
| `07-security-rbac` | 3 route DG-02 chỉ cho `CANDIDATE` trong `RoutePolicyRegistry`; anonymous -> 401; `HR/MENTOR/STAFF/ADMIN` -> 403; ngăn lộ mẫu `SELF_ASSESSMENT` sang mentor. | `SecurityHardeningIntegrationTest` + `SelfAssessmentIntegrationTest`. |
| `08-frontend-engineering` | TypeScript strict (0 `any`), dùng `httpClient.ts`, `AbortController`, xóa `candidateSkillAssessment.css`, ngân sách CSS `<= 31,744 B` gzip và entry JS `<= 105 kB`. | `npm run lint/typecheck/test/build --prefix frontend` + đo gzip BEFORE/AFTER. |
| `09-frontend-design-bar` | Direction A, không emoji, 100% token trong `design-tokens.css`, `<Icon />`, `.rj-tabs`, `.rj-dialog*`, WCAG AA, `prefers-reduced-motion`, không cắt dấu tiếng Việt. | `node scripts/compute-contrast.mjs` + Playwright + built-in `/browser`. |
| `10-testing-strategy` | TDD red-then-green; không `Thread.sleep` hay port cứng; Testcontainers `postgres:18.6-alpine`; nâng số lượng test BE/FE/E2E vượt baseline develop. | Full BE suite, Vitest x3 (0 `act()` warning), `node e2e/run-all.mjs`. |
| `11-docs-and-bilingual` | `docs/dg02/README.md` đầy đủ Anh-Việt (không ghi mật khẩu), `cspell.json` lấy gốc `origin/develop` và chỉ thêm từ mới hợp lệ của DG-02, markdownlint sạch. | `markdownlint-cli2`, `cspell`, `check-version-drift.mjs`. |
| `12-ci-and-quality-gates` | Đồng bộ 26 gates; tuyệt đối không chạy `scripts/run-ci-in-docker.*`; chạy `.\check.ps1` và `./check.sh` 26/26 PASS. | `node scripts/check-gate-sync.mjs`, `.\check.ps1`, `./check.sh`. |
| `13-backend-data-access-performance` | Dùng `CandidateSkillLockService` + transaction `@Transactional(rollbackFor = Exception.class)` khóa trước check-then-insert để chống race 7 ngày; query thứ tự xác định. | Test 2 luồng `POST` song song -> đúng 1x `201` + 1x `409`. |
| `14-backend-module-boundaries` | `assessment` không import `candidate.repository.*`, `candidate.model.*`, `candidate.service.*` impl; dùng `CandidatePublicService` + DTO record. | Kiểm tra import package `assessment` không có phụ thuộc nội bộ `candidate`. |
| `15-backend-observability-ops` | Dùng injected `java.time.Clock` (`OffsetDateTime`/`Instant`), log SLF4J có tham số không lộ PII/secret. | Unit test cố định `Clock` và `ActuatorHealthTest`. |
| `16-backend-integrations` | Giữ nguyên `application.yml` port 5433 từ `origin/develop`; OpenAPI mô tả 3 endpoints DG-02 (kể cả 409); không thêm dependency mới. | `test_openapi_docs.test.mjs`, `AiGovernanceIntegrationTest`, `check-version-drift.mjs`. |
| `Browser / R2 / R3` | Kiểm thử thực tế trên `http://127.0.0.1:3000` qua built-in `/browser` (qua bàn giao tới Parent), kiểm tra mọi trạng thái, 9 độ rộng, light/dark, 200% zoom, reduced motion, chụp 7 ảnh PR `<= 300 kB`. | Phản hồi `[BROWSER_VERIFICATION_RESULT]` từ Parent & ảnh trong `docs/dg02/screenshots/`. |

---

### 3. Phương pháp làm việc bắt buộc (Mandatory Working Method)

> "Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

---

### 4. Nhật ký Re-read trước mỗi nhóm thay đổi (Rule R1)

- Re-read: Rules 02, 04, 05, 06, 10, 11, 12, 16 and skills using-rikkei-skills, flyway-migration-authoring, systematic-debugging, ci-local-and-debug, docs-bilingual-update, before Change Group 1 (M1 — Merge conflict resolution, migration renumber V29->V35 / V28->V36, V7 & application.yml restoration, and baseline test counts).
- Re-read: Rules 04, 05, 07, 10, 13, 14, 15, 16 and skills using-rikkei-skills, test-driven-development, systematic-debugging, backend-module-feature, backend-module-boundaries, backend-persistence-performance, spring-security-rbac-endpoint, api-contract-and-errors, security-review-checklist, module-domain-knowledge, receiving-code-review, before Change Group 2 (M2 — Backend DG-02 fixes, module boundary, mentor isolation, OpenAPI, and unit/integration tests).
- Re-read: Rules 04, 08, 09, 10 and skills using-rikkei-skills, test-driven-development, frontend-feature-slice, frontend-visual-design, frontend-motion-design, frontend-iconography, frontend-accessibility-audit, frontend-taste-anti-slop, before Change Group 3 (M3 — Frontend Direction A rebuild, CSS budget verification, SkillProfilePage.tsx resolution, and Vitest suite).
- Re-read: Rules 01, 02, 03, 04, 07, 09, 10, 11, 12, 16 and skills using-rikkei-skills, docs-bilingual-update, ci-local-and-debug, verification-before-completion, requesting-code-review, handoff-to-team-lead, frontend-accessibility-audit, frontend-visual-design, before Change Group 4 (M4 — E2E suite, bilingual docs, cspell/rules sync, live Docker + Playwright + /browser verification, falsifiability proofs, and ROUND_REPORT.md).
- Re-read: Rules 04, 08, 09, 10 and skills using-rikkei-skills, test-driven-development, receiving-code-review, frontend-feature-slice, frontend-accessibility-audit, before Live Browser Feedback Fix (M3-fix — post-submit template blocked state, 409 focus restoration into blocked panel, and static tabpanel id/aria-labelledby).
