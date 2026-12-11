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

---

## Round DG-02-FIX: Xử lý phản biện DG-02, đổi số migration V47/V48, sửa rate-limit E2E, Prettier/PR, dọn IDE Problems và nâng cấp Spring Boot 4.2.0 (`T022DB0`)

### 1. Danh sách tài liệu, quy tắc và kỹ năng đã đọc trọn vẹn (Round DG-02-FIX)

Trước khi thực hiện bất kỳ chỉnh sửa nào trong Round DG-02-FIX trên nhánh `feature/t023bc4-self-assement` (`HEAD 796eb01`), toàn bộ tài liệu chỉ đạo, cấu hình gốc, 16 quy tắc cốt lõi và 14 kỹ năng áp dụng đã được đọc đầy đủ:

1. **Văn bản chỉ đạo**:
   - `D:\GitHub\Rikkei\.agents\PROMPT_DG02_FIX_EN.txt` (128 dòng): Đặc tả bắt buộc cho Round DG-02-FIX (ưu tiên cao nhất), gồm các phát hiện `F1..F5`, 9 nhận xét PR #28 và các nhóm việc Task A (đổi số migration `V47`/`V48`), Task B (sửa giới hạn tần suất E2E SSO), Task C (Prettier 5 tệp DG-02 + `docs/dg02/PR_DESCRIPTION.md`), Task D (dọn cảnh báo IDE Problems trong `backend/`), Task E (nâng cấp Spring Boot `4.1.2 -> 4.2.0`).
   - `D:\GitHub\Rikkei\.agents\PROMPT_BASE_RULES_EN.txt` (54 dòng): Quy tắc nền tảng `R0`, `R1`, `R2`, `R3` áp dụng nguyên văn cho mọi round.
   - `D:\GitHub\Rikkei\.agents\PROMPT_DG02_EN.txt` (194 dòng): Đặc tả round trước để đối chiếu ngữ cảnh nghiệp vụ và tiêu chí nghiệm thu DG-02.
   - `docs/dg02/PHASE0_ACK.md` (72 dòng) và đặc tả điều phối Milestone `M0..M5` (`SPEC.md`, 288 dòng).
2. **Cấu hình agent và dự án**:
   - `CLAUDE.md` (47 dòng), `AGENTS.md` (44 dòng), `GEMINI.md` (61 dòng).
3. **Trọn bộ 16 Quy tắc cốt lõi (`.claude/rules/`)**:
   - `01-project-context.md` (94 dòng)
   - `02-git-and-delivery.md` (90 dòng)
   - `03-safety-and-secrets.md` (70 dòng)
   - `04-honest-verification.md` (59 dòng)
   - `05-backend-java.md` (83 dòng)
   - `06-database-flyway.md` (73 dòng)
   - `07-security-rbac.md` (78 dòng)
   - `08-frontend-engineering.md` (82 dòng)
   - `09-frontend-design-bar.md` (63 dòng)
   - `10-testing-strategy.md` (66 dòng)
   - `11-docs-and-bilingual.md` (53 dòng)
   - `12-ci-and-quality-gates.md` (85 dòng)
   - `13-backend-data-access-performance.md` (79 dòng)
   - `14-backend-module-boundaries.md` (66 dòng)
   - `15-backend-observability-ops.md` (80 dòng)
   - `16-backend-integrations.md` (93 dòng)
4. **Các Kỹ năng áp dụng (`.claude/skills/<tên-kỹ-năng>/SKILL.md`) và lý do áp dụng trong Round DG-02-FIX**:
   - `using-rikkei-skills` (87 dòng): Bắt buộc luôn tải đầu tiên để áp dụng thứ tự ưu tiên Rules > Skills và đọc kỹ năng đúng từng pha (`M0..M5`).
   - `flyway-migration-authoring` (142 dòng): Áp dụng cho Task A để đổi số migration chưa merge `V35 -> V47` (prod, lẻ) và `V36 -> V48` (dev, chẵn), giữ `V7__evaluation.sql` nguyên vẹn byte-for-byte, giữ tính idempotent và chuẩn SQLFluff.
   - `systematic-debugging` (90 dòng): Áp dụng cho Task B (tái hiện lỗi `429` trên stack sạch lúc `:00` và cô lập ngân sách SSO), Task D (tái hiện cảnh báo ECJ trong Docker trước khi sửa) và Task E (chẩn đoán các thay đổi hành vi khi lên Spring Boot `4.2.0`).
   - `test-driven-development` (89 dòng): Áp dụng khi bổ sung kiểm thử tích hợp chứng minh dịch ngoại lệ `DataIntegrityViolationException` sau khi bỏ `@Repository`, kiểm thử sạch DB + idempotent cho `V47`/`V48`, và các bài kiểm chứng phản nghiệm (`falsifiability`).
   - `ci-local-and-debug` (178 dòng): Áp dụng để chạy đầy đủ 26 cổng kiểm tra cục bộ (`.\check.ps1`, `./check.sh`), SQLFluff, Hadolint, Yamllint, Actionlint, và tuyệt đối tránh `scripts/run-ci-in-docker.*`.
   - `docs-bilingual-update` (137 dòng): Áp dụng cho cập nhật `docs/dg02/README.md`, viết `docs/dg02/PR_DESCRIPTION.md` (Anh-Việt), cập nhật `docs/03-version-table.md` cả Part 1/Part 2 khi lên `4.2.0`, và giữ sạch `markdownlint-cli2`, `cspell`, `check-version-drift.mjs`.
   - `receiving-code-review` (129 dòng): Áp dụng để rà soát và chứng minh từng phát hiện `F1..F5` cùng 9 nhận xét của người đánh giá trên PR #28 bằng tệp, số dòng và đầu ra lệnh thực tế.
   - `requesting-code-review` (113 dòng): Áp dụng khi đóng gói mô tả PR (`docs/dg02/PR_DESCRIPTION.md`), danh sách ảnh chụp màn hình và báo cáo cuối round có đầy đủ bằng chứng cho Team Lead.
   - `backend-module-feature` (148 dòng): Áp dụng cho Task D (bỏ `@Repository` thừa trên 33 interface, bỏ `@Autowired` thừa trên 3 class 1 constructor, giữ nguyên 3 class nhiều constructor, thay tham chiếu phương thức không ràng buộc bị JDT cảnh báo) và Task E (tương thích Java 25 / Spring Boot `4.2.0`).
   - `backend-persistence-performance` (157 dòng): Áp dụng để kiểm chứng cơ chế dịch ngoại lệ bền vững của Spring Data JPA repository không có `@Repository`, kiểm tra không hồi quy Flyway/Hibernate `7.4.15.Final` và tính toán danh sách phiên bản từ `flyway_schema_history` thực tế.
   - `api-contract-and-errors` (157 dòng): Áp dụng để kiểm chứng hợp đồng lỗi (`409 SELF_ASSESSMENT_TOO_SOON`, `409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED`, `400 VALIDATION_ERROR`), loại bỏ hoàn toàn `ResponseStatusException` chung, và đối chiếu OpenAPI (`/api/api-docs`, `/api/docs`) trước và sau nâng cấp Spring Boot `4.2.0` (`springdoc` `3.2.0` hoặc `3.2.1` nếu cần).
   - `frontend-feature-slice` (152 dòng): Áp dụng cho Task C khi chạy `prettier --write` đúng 5 tệp DG-02 và kiểm chứng lại `lint`, `typecheck`, `Vitest` 3 lần liên tiếp (0 cảnh báo `act()`), `build` và ngân sách CSS/JS gzip.
   - `verification-before-completion` (125 dòng): Áp dụng trước khi kết thúc mọi milestone và toàn round để bảo đảm mọi trạng thái PASS đều đi kèm mã thoát 0 và đầu ra thô trên trạng thái mã nguồn cuối cùng.
   - `handoff-to-team-lead` (121 dòng): Áp dụng để giữ toàn bộ thay đổi ở trạng thái chưa commit, dọn sạch Docker và thư mục tạm, đồng thời đề xuất chuỗi commit tiếng Anh có tiền tố `T022DB0:` tách bạch 5 phần rõ ràng.

---

### 2. Ràng buộc cụ thể theo từng Quy tắc và Kỹ năng & Phương án kiểm chứng (Round DG-02-FIX)

| Quy tắc / Kỹ năng | Ràng buộc cụ thể cho Round DG-02-FIX | Phương án kiểm chứng độc lập |
|---|---|---|
| `R0` (State & Scope) | Giữ nguyên nhánh `feature/t023bc4-self-assement` từ `HEAD 796eb01`, để mọi thay đổi chưa commit; phạm vi chỉ gồm `backend/`, `frontend/`, `e2e/`, `docs/`, `cspell.json` và cho riêng Task E thêm `backend/pom.xml`, `backend/Dockerfile`, `.env.example`, `docs/03-version-table.md`, `scripts/check-version-drift.mjs`, `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, `agent-config/` cùng bản đồng bộ `.claude/`, `.gemini/`. | `git status --porcelain -uall` kiểm tra danh sách tệp trong phạm vi, `git rev-parse --short HEAD` bằng `796eb01`. |
| `R1` (Binding Rules & Re-read) | Đọc lại các quy tắc và kỹ năng liên quan trước mỗi nhóm thay đổi (`M1..M5`), ghi dòng `Re-read:` vào tệp này; giữ nguyên văn phương pháp làm việc bắt buộc; dùng `java.time.Clock` tiêm vào, chạy clean Maven build sau khi đổi tên tệp. | Kiểm tra đủ các dòng `Re-read:` trong `docs/dg02/PHASE0_ACK.md`, `.\mvnw.cmd clean test`, `node scripts/check-gate-sync.mjs`. |
| `R2` (Frontend & Browser Testing) | Mọi kiểm chứng màn hình DG-02 (sau Task C và sau Task E) thực hiện bằng trình duyệt tích hợp `/browser` trên `http://127.0.0.1:3000`: `candidate1`, `candidate2`, trạng thái so sánh (`OVER`/`UNDER`/`MATCH`/15 điểm/chưa đo/chưa tự chấm/`0`/`100`), bàn phím, `Escape` + khôi phục focus dialog, tab thứ hai `409`, các độ rộng `320..1920`, sáng/tối, zoom `200%`, 0 lỗi console/network, đặt lại viewport và đóng tab. | Nhật ký kiểm thử `/browser` có số đo thô từ trình duyệt tích hợp và kiểm tra lại 7 ảnh trong `docs/dg02/screenshots/` (`<= 300 kB`). |
| `R3` (Waiting for Team Lead) | Nếu gặp cổng dừng hoặc cần quyết định (ví dụ `springdoc 3.2.0` không tương thích và cần chuyển hướng hoặc dừng Task E), dừng toàn bộ tác vụ nền/subagent rồi gửi đúng một tin nhắn mở đầu `[CAN DUYET - DOI TEAM LEAD]` kèm bằng chứng và phương án khuyến nghị. | Kiểm tra định dạng tin nhắn điều phối và trạng thái không còn tiến trình treo khi chờ duyệt. |
| `01-project-context` | Giữ đúng 5 vai trò, 20 mã kỹ năng chuẩn và tiền tố commit `T022DB0:`; trong Task E chỉ nâng cấp Spring Boot `4.1.2 -> 4.2.0` (cùng Flyway `12.11.0` do BOM của `4.2.0` quản lý nếu dùng BOM) và đồng bộ mọi tài liệu/agent-config nêu phiên bản dự án. | `node scripts/check-version-drift.mjs` thoát mã `0` sau khi xóa `backend/target/bom-dependencies.txt`. |
| `02-git-and-delivery` | Tuyệt đối không chạy lệnh ghi Git (`add`, `commit`, `push`, `merge`, `rebase`, `reset`, `stash`, `tag`, `switch`, `restore`, `mv`, `rm`); mọi sao lưu cho kiểm chứng phản nghiệm đặt trong thư mục tạm OS (`$env:TEMP`) kèm đối chiếu SHA-256 rồi xóa ngay sau khi khôi phục. | `git rev-parse --short HEAD` không đổi (`796eb01`), kiểm tra SHA-256 khớp sau khôi phục và thư mục tạm sạch. |
| `03-safety-and-secrets` | Không mở/đọc/in `.env`, `*.pem`, `first-key.pem`; không sửa `Tai lieu du an`, `.agents`, `.vscode` (chỉ đề xuất cài đặt IDE trong báo cáo); không cài gói toàn cục trên máy chủ; không ghi mật khẩu thật vào `PR_DESCRIPTION.md`. | Kết quả cổng quét secret, đường dẫn máy cá nhân trong `.\check.ps1` và rà soát thủ công `PR_DESCRIPTION.md`. |
| `04-honest-verification` | Mọi phát hiện (`F1..F5`, `429` lúc `:00`, ECJ Problems) phải tái hiện trước khi sửa; mọi số liệu báo cáo lấy trực tiếp từ đầu ra thô; thực hiện kiểm chứng phản nghiệm (`409` E2E và kiểm thử ngoại lệ `@Repository`) kèm SHA-256. | Đầu ra thô trước/sau khi sửa và bằng chứng ĐỎ -> XANH trong `ROUND_REPORT.md`. |
| `05-backend-java` | Giữ Java 25, DTO `record` bất biến, `-Xlint:all -Werror`, Spotless AOSP, SpotBugs clean; thực hiện Task D (bỏ `@Repository` trên 33 interface, bỏ `@Autowired` trên 3 class 1 constructor, thay 99 tham chiếu phương thức bị ECJ cảnh báo) mà không đổi hành vi; thực hiện Task E với đầu ra `./mvnw -v` và `dependency:tree`. | `cd backend; .\mvnw.cmd spotless:check spotbugs:check clean test` thoát mã `0`. |
| `06-database-flyway` | Đổi tên `V35 -> V47` (`db/migration/`, lẻ) và `V36 -> V48` (`db/migration-dev/`, chẵn), giữ `V7__evaluation.sql` khớp SHA-256 `b79ae86e...` với `origin/develop`; tính lại danh sách/số lượng migration trong các bài kiểm thử từ `flyway_schema_history` thực tế; chứng minh DB sạch ở cả 2 profile `prod`/`dev` và tính idempotent khi chạy lại `V47`. | `sqlfluff`, `FlywayMigrationIntegrationTest`, `ProfileSeparationIntegrationTest`, `DefaultProfileIntegrationTest` và kiểm thử idempotent chạy trên Testcontainers `postgres:18.6-alpine`. |
| `07-security-rbac` | Giữ `RoutePolicyRegistry` chỉ cho `CANDIDATE` trên 3 route DG-02, ẩn danh `401`, các vai trò khác `403`, không lộ mẫu `SELF_ASSESSMENT` sang mentor, không thay đổi cấu hình rate-limit sản xuất, và sau Task E chứng minh `ProdEnvironmentValidator` vẫn fail-fast với biến mặc định không an toàn. | `SecurityHardeningIntegrationTest`, `SelfAssessmentIntegrationTest`, `MentorEvaluationRegressionTest` và kiểm thử khởi động `prod` fail-fast. |
| `08-frontend-engineering` | Chỉ chạy `npx prettier --write` trên đúng 5 tệp DG-02 (không chạm 35 tệp có sẵn trên `develop`); giữ TypeScript strict (0 `any`), dùng `httpClient.ts`, `AbortController`, giữ ngân sách CSS gzip `<= 31,744 B` và entry JS `<= 105 kB`. | `npx prettier --check` trên 5 tệp DG-02, `npm run lint/typecheck/build --prefix frontend` và đo gzip `-9`. |
| `09-frontend-design-bar` | Giữ nguyên hệ token `--rj-*` trong `design-tokens.css`, `<Icon />`, không emoji, đạt WCAG 2.2 AA và không cắt dấu tiếng Việt khi kiểm tra sau Prettier và sau nâng cấp `4.2.0`. | `node scripts/compute-contrast.mjs` PASS 100% và kiểm tra `/browser` qua đủ các độ rộng/sáng-tối/zoom 200%. |
| `10-testing-strategy` | Không `Thread.sleep`, không cổng cứng, Testcontainers `postgres:18.6-alpine`; sửa `test_self_assessment.test.mjs` dùng `loginUser` để giảm SSO xuống `0` lượt (`<= 60` toàn bộ suite), ghi chú yêu cầu stack sạch ở đầu tệp; cập nhật số liệu E2E/BE thực tế trong `agent-config/rules/10-testing-strategy.md`. | Vitest 3 lần liên tiếp (0 cảnh báo `act()`), full backend suite trước và sau Task E, 3 lần chạy `node e2e/run-all.mjs` trên stack mới tinh ở giây `:00`, `:30`, `:45` (`33/33`). |
| `11-docs-and-bilingual` | Cập nhật `docs/dg02/README.md` (`V47`/`V48` + lưu ý thứ tự merge), viết `docs/dg02/PR_DESCRIPTION.md` song ngữ Anh-Việt đủ dấu, không mật khẩu/secret/emoji/`@`-mention; cập nhật đồng thời Part 1 và Part 2 của `docs/03-version-table.md` khi lên Spring Boot `4.2.0`. | `npx markdownlint-cli2`, `npx cspell`, `node scripts/check-version-drift.mjs` thoát mã `0`. |
| `12-ci-and-quality-gates` | Không chạy `scripts/run-ci-in-docker.*`; giữ đồng bộ số lượng cổng trong `check.sh`, `check.ps1` và `.github/workflows/ci.yml`; đồng bộ `agent-config/` sang `.claude/`, `.gemini/` và tệp gốc mỗi khi sửa rule/skill/template. | `node scripts/check-gate-sync.mjs`, `node scripts/sync-agent-config.mjs --check`, `node scripts/validate-agent-config.mjs`, `.\check.ps1` và `./check.sh` 26/26 PASS. |
| `13-backend-data-access-performance` | Giữ `open-in-view: false`, `ddl-auto: none`, `@Transactional(rollbackFor = Exception.class)` + khóa `CandidateSkillLockService` trước check-then-insert và truy vấn thứ tự xác định; kiểm chứng sau khi bỏ `@Repository` rằng Spring Data repository vẫn dịch lỗi trùng khóa duy nhất sang `DataIntegrityViolationException`. | Kiểm thử tích hợp `saveAndFlush` ném `DataIntegrityViolationException` và kiểm thử song song 2 luồng `POST` (`201` + `409`). |
| `14-backend-module-boundaries` | Giữ ranh giới `assessment` chỉ giao tiếp `CandidatePublicService` qua DTO `record` bất biến, không import `candidate.model.*`/`repository.*`/`service.impl.*` và không dùng FK liên module trong `V47`. | Kiểm tra import trong `com.rikkei.jobs.assessment` và cấu trúc `V47__create_self_assessments.sql`. |
| `15-backend-observability-ops` | Giữ `logging.structured.format.console: ecs` ở `prod`, `show-details: never`, log SLF4J có tham số không lộ PII/secret, `java.time.Clock` tiêm vào; đối chiếu đầu ra `/actuator/health` và `/api/v1/health` trước và sau nâng cấp Spring Boot `4.2.0`. | `ActuatorHealthTest`, `HealthCheckIntegrationTest` và so sánh phản hồi HTTP trực tiếp trên Docker stack trước/sau `4.2.0`. |
| `16-backend-integrations` | Giữ `application.yml` cổng `5433` như `develop`; không thêm dependency tự ý (Task E chỉ nâng Spring Boot `4.2.0` theo phê duyệt tường minh của Owner; xác minh GA trên Maven Central và tương thích `springdoc` trên tài liệu chính thức trước khi sửa); chạy `spring-boot-properties-migrator` một lần trong Docker/tạm và không giữ trong `pom.xml`. | `OpenApiCoverageIntegrationTest`, `AiGovernanceIntegrationTest`, `test_openapi_docs.test.mjs`, so sánh `/api/api-docs` trước/sau `4.2.0`. |
| `using-rikkei-skills` | Tuân thủ thứ tự ưu tiên Rules > Skills và chỉ nạp đúng kỹ năng của từng milestone `M0..M5`. | Bảng kiểm tra và nhật ký `Re-read:` trong `docs/dg02/PHASE0_ACK.md`. |
| `flyway-migration-authoring` | Đổi tên `V35 -> V47` (prod, lẻ) và `V36 -> V48` (dev, chẵn), giữ `V7` nguyên bản, giữ `IF NOT EXISTS` / `DROP CONSTRAINT IF EXISTS`, `TIMESTAMPTZ`, không FK liên module, chuẩn `.sqlfluff`. | `sqlfluff` và kiểm thử Testcontainers trên cả 2 profile `prod`/`dev` cùng chạy lại `V47` trực tiếp qua JDBC. |
| `systematic-debugging` | Tái hiện lỗi `429` lúc `:00`, tổng hợp bảng lỗi ECJ 3.47.0 + Spring Boot LS trước khi sửa Task D, cô lập nguyên nhân gốc từng lỗi phát sinh khi lên `4.2.0` (không dùng try/catch che lỗi). | Bản ghi đầu ra thô lúc tái hiện lỗi và bảng so sánh trước/sau của Task B và Task D. |
| `test-driven-development` | Viết kiểm thử ĐỎ trước khi sửa/bổ sung cho dịch ngoại lệ `@Repository` và idempotent `V47`, chạy phản nghiệm ĐỎ -> XANH cho `409` E2E và ngoại lệ `@Repository`. | Đầu ra test ĐỎ trước sửa và XANH sau sửa cùng hash SHA-256 khôi phục. |
| `ci-local-and-debug` | Sử dụng công cụ đóng gói đúng phiên bản trong `scripts/tool-versions.env` (hoặc `npx` đúng phiên bản), tránh `scripts/run-ci-in-docker.*`, chạy `.\check.ps1` và `./check.sh` ở cuối round. | Đầu ra thô `.\check.ps1` và `./check.sh` 26/26 PASS. |
| `docs-bilingual-update` | Bảo đảm tài liệu song ngữ Anh-Việt đồng bộ (`docs/dg02/PR_DESCRIPTION.md`, `docs/03-version-table.md` Part 1 & Part 2, `docs/dg02/README.md`, `docs/dg02/ROUND_REPORT.md`), không thêm từ sai chính tả vào `cspell.json`. | `markdownlint-cli2`, `cspell`, `node scripts/check-version-drift.mjs`. |
| `receiving-code-review` | Lập bảng đối chiếu đủ `F1..F5` và 9 nhận xét PR #28 + Prettier với trạng thái, `file:line` và lệnh/test chứng minh thực tế (không suy đoán). | Bảng tổng hợp trong `docs/dg02/ROUND_REPORT.md` và báo cáo cuối round. |
| `requesting-code-review` | Chuẩn bị `docs/dg02/PR_DESCRIPTION.md` đầy đủ hướng dẫn chạy, dữ liệu mẫu, 7 ảnh chụp màn hình, cập nhật OpenAPI, ghi chú đánh số migration `V47`/`V48` và danh sách kiểm tra. | Kiểm tra sự tồn tại, kích thước `<= 300 kB` của 7 ảnh và linter trên `PR_DESCRIPTION.md`. |
| `backend-module-feature` | Gỡ đúng `@Repository` trên 33 interface và `@Autowired` trên 3 class 1 constructor, chuyển 99 tham chiếu phương thức bị ECJ báo sang lambda tương đương không đổi kiểu/hành vi. | `spotless:check`, `spotbugs:check`, `clean test` và quét lại ECJ trong Docker. |
| `backend-persistence-performance` | Chứng minh không thay đổi hành vi transaction, khóa và dịch ngoại lệ JPA sau khi gỡ `@Repository` trên interface và sau nâng cấp Hibernate/Spring Data trong `4.2.0`. | Kiểm thử tích hợp `DataIntegrityViolationException` và toàn bộ suite tích hợp Testcontainers. |
| `api-contract-and-errors` | Giữ nguyên cấu trúc `ErrorResponse`, mã `409 SELF_ASSESSMENT_TOO_SOON`, `409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED`, `400 VALIDATION_ERROR` và kiểm chứng OpenAPI `/api/api-docs` + chuyển hướng `/api/docs` dưới Tomcat `use-relative-redirects` của Boot `4.2.0`. | `OpenApiCoverageIntegrationTest`, `test_openapi_docs.test.mjs`, đối chiếu `/api/api-docs` trước/sau `4.2.0`. |
| `frontend-feature-slice` | Giữ nguyên 4 trạng thái async, `AbortController`, luồng `401/403/404/409` khi format lại 5 tệp DG-02 với Prettier và chỉ format 5 tệp đó. | `npx prettier --check`, `lint`, `typecheck`, `Vitest x3` (0 `act()` warning), `build` và đo gzip. |
| `verification-before-completion` | Chỉ báo cáo PASS cho lệnh vừa chạy trên trạng thái cuối cùng; liệt kê trung thực mục `NOT VERIFIED` nếu có; dọn sạch container/volume/network `rikkei` và tệp tạm OS. | Kiểm tra `docker ps -a`, `docker volume ls`, `docker network ls`, `git status` và `$env:TEMP`. |
| `handoff-to-team-lead` | Giữ 100% thay đổi chưa commit; đề xuất 5 commit tiếng Anh tiền tố `T022DB0:` tách biệt rõ ràng (V47/V48, E2E, Prettier+PR, IDE clean-up, Spring Boot 4.2.0); ghi rõ các điểm tham chiếu `4.1.2` ngoài phạm vi. | Báo cáo `docs/dg02/ROUND_REPORT.md` và `round_dg02_fix_final_report.md`. |

---

### 3. Phương pháp làm việc bắt buộc (Mandatory Working Method — Round DG-02-FIX)

> "Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi. Sau khi sửa xong đồng thời phải test luôn kết quả thực tế thô trung thực thay vì dựa vào lí thuyết. Nếu vẫn chưa đạt được thì quay lại workflow trên: Hãy check thật kỹ tìm hiểu và nghiên cứu thật kỹ chuyên sâu nhất từng bước rồi search, nghiên cứu kỹ google chuyên sâu nhất song song nhiều hướng cùng lúc kiểu như GitHub uy tín hoặc diễn đàn IT uy tín, bài báo nghiên cứu uy tín trước khi tìm giải pháp tốt nhất để hoàn thiện hoàn chỉnh và chỉn chu nhất giúp tôi."

---

### 4. Nhật ký Re-read trước mỗi nhóm thay đổi (Rule R1 — Round DG-02-FIX)

Quy ước bắt buộc: trước khi bắt đầu chỉnh sửa từng milestone `M1`, `M2`, `M3`, `M4`, `M5`, bổ sung đúng một dòng theo mẫu `Re-read: <rule numbers and skill names>, before <change group>` ngay bên dưới:

- M0 (Phase 0 ACK & Baseline Reproduction): Đã đọc trọn vẹn tất cả văn bản chỉ đạo, `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, 16 quy tắc và 14 kỹ năng áp dụng ở mục 1 trước mọi chỉnh sửa.
- Re-read: Rules 02, 04, 05, 06, 10, 11, 12 and skills using-rikkei-skills, flyway-migration-authoring, systematic-debugging, test-driven-development, ci-local-and-debug, docs-bilingual-update, before Change Group M1 (Task A — Migration renumber V35->V47, V36->V48, real DB counts, V47 idempotency in both profiles, and docs/dg02/README.md).
- Re-read: Rules 02, 03, 04, 08, 09, 10, 11 and skills using-rikkei-skills, ci-local-and-debug, docs-bilingual-update, receiving-code-review, frontend-feature-slice, before Change Group M2 (Task B — E2E loginUser switch; Task C — Prettier on 5 DG-02 files & docs/dg02/PR_DESCRIPTION.md).
- Re-read: Rules 02, 03, 04, 05, 10, 13, 14, 15 and skills using-rikkei-skills, systematic-debugging, test-driven-development, backend-module-feature, backend-persistence-performance, receiving-code-review, ci-local-and-debug, before Change Group M3 (Task D — IDE Problems cleanup: @Repository interfaces, single-constructor @Autowired, ECJ method-reference null analysis, real test leaks/unused items, and DataIntegrityViolationException proof).
- Re-read: Rules 01, 02, 03, 04, 05, 06, 07, 10, 11, 12, 15, 16 and skills using-rikkei-skills, systematic-debugging, ci-local-and-debug, docs-bilingual-update, api-contract-and-errors, verification-before-completion, before Change Group M4 (Task E — Spring Boot 4.1.2 -> 4.2.0 upgrade, version table/agent-config sync, properties-migrator check, prod fail-fast check, and ECJ/backend full verification).
- Re-read: Rules 01, 02, 03, 04, 10, 11, 12 and skills using-rikkei-skills, docs-bilingual-update, ci-local-and-debug, verification-before-completion, requesting-code-review, handoff-to-team-lead, before Change Group M5 (Task C PR_DESCRIPTION.md refresh, PHASE0_ACK.md CSpell fix, Gate 1/2 verification, and ROUND_REPORT.md).
