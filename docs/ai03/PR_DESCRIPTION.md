# PR Description — `[AI-03]` T023DDB: Luyện phỏng vấn với AI theo JD

**Proposed PR Title (copy verbatim)**:

```text
[AI-03] T023DDB: add JD-based AI interview practice with question generation, scoring, and history
```

- **Task Code**: `T023DDB` (`AI-03` — Luyện phỏng vấn với AI theo JD)
- **Branch**: `feature/T023DDB-ai-interview-practice` -> `develop`
- **Migrations**: `V77__ai_interview_practice.sql` (prod DDL), `V78__dev_ai_interview_practice_seed.sql` (dev seed)
- **Detailed Guide**: [`docs/ai03/README.md`](README.md) | **Verification**: [`docs/ai03/VERIFICATION.md`](VERIFICATION.md)

---

## Part 1: English

### 1.1. Summary

Implements `AI-03` end-to-end across DB, Backend, Frontend, OpenAPI, tests, docs, and sample data:

- **DB (`ai`) — `V77` / `V78`**:
  - `interview_practices(id, user_id, job_id, status, overall_score, summary, created_at)` with CHECK `status IN ('IN_PROGRESS','DONE')`, `overall_score BETWEEN 0 AND 10`, indexes on `(user_id, created_at DESC)` and `job_id`.
  - `practice_questions(id, practice_id, q_order, question, type, answer, score, feedback, suggestion)` with intra-module FK `practice_id -> interview_practices(id) ON DELETE CASCADE`, CHECK `type IN ('TECH','BEHAVIOR')`, `q_order BETWEEN 1 AND 5`, score `0..10`, unique `(practice_id, q_order)`.
  - Zero cross-module physical FKs (`user_id`, `job_id` are scalar `BIGINT`, Rule 14). `V78` seeds 1 `DONE` practice (7.40) with 5 questions for `candidate1` on open JD `1`, plus `setval` for both sequences. Schema history is now **32 prod / 59 dev** migrations; related migration tests were updated accordingly.
- **Backend API (5 endpoints, `CANDIDATE`, owner-scoped `404` on foreign IDs)**:
  - `POST /api/v1/me/interview-practices {jobId}` → `201` practice with exactly 5 questions (3 `TECH` + 2 `BEHAVIOR`). Reads open JD via `JobQueryService#getOpenJob` and verified skills via `CandidatePublicService#getCandidateSkillSummaries`; prompt fenced with `<<< >>>`, no PII.
  - `POST /api/v1/me/interview-practices/{id}/questions/{qid}/answer {answer}` → `200` scored question. Blank answer returns `400 VALIDATION_ERROR` **before calling AI**. AI returns `correctness`, `completeness`, `clarity` (0–10) + `feedback` + `suggestion`; average stored as `score`, criteria breakdown prepended to `feedback`.
  - `POST /api/v1/me/interview-practices/{id}/finish` → `200` `DONE` practice with average of answered scores (at least one required, `400` otherwise) and deterministic strengths/weaknesses summary; idempotent when already `DONE`; no extra AI call.
  - `GET /api/v1/me/interview-practices?page=1&size=20` → 1-based paginated history (newest first, `size` 1..100) with `jobTitle`, `companyName`, `status`, `overallScore`, `summary`, `answeredCount`, `totalQuestions`.
  - `GET /api/v1/me/interview-practices/{id}` → full detail reopening all 5 questions with answer/score/feedback/suggestion.
- **Structured AI gateway & retry policy**:
  - Uses `AiService.generate(userId, AiFeature.PRACTICE, ...)` outside `@Transactional` (PII masking, quota `429 RATE_LIMITED`, kill switch `409 AI_DISABLED`, audit logs).
  - Strict JSON/schema validation (5 questions with 3 `TECH` + 2 `BEHAVIOR`; evaluation fields in `[0,10]` with non-blank feedback/suggestion); code fences tolerated. Invalid JSON/schema/empty fallback is retried **exactly once**; second failure → `502 AI_INVALID_RESPONSE` with friendly Vietnamese copy. `AI_DISABLED` is not retried.
  - `MockAiClient` recognizes `TASK:INTERVIEW_QUESTIONS` and `TASK:INTERVIEW_ANSWER` and returns deterministic valid JSON under `AI_PROVIDER=mock`.
- **Persistence / concurrency**: `InterviewPracticeService` orchestrates outside transactions; `InterviewPracticeTxService` persists create/answer/finish with `PESSIMISTIC_WRITE` locks on practice/question rows (`409 PRACTICE_ALREADY_DONE` on post-finish answers).
- **Frontend (`features/ai/interview`)**:
  - `/candidate/interview-practice`: open-JD picker, start practice, paginated history with status/score/progress and reopen links; full 4 async states (skeleton, error + retry, empty, data).
  - `/candidate/interview-practice/:practiceId`: sequential question cards, answer textarea, client non-empty validation, score/feedback/suggestion display, final result summary with average + strengths/weaknesses + full 5-question review; reopening `DONE` shows all Q/A/score/feedback/suggestion.
  - Adds candidate menu **Luyện phỏng vấn** and 2 route policies (`46` protected routes); keeps **Trợ lý AI** disabled for AI-04. Reuses `.rj-*` primitives (`+0 B` CSS), curated `<Icon />`, zero emoji, responsive WCAG 2.2 AA layout.
- **OpenAPI**: 4 new paths / 5 new operations with full annotations and bearerAuth; `/api/api-docs` (`dev`) = **132 paths / 152 operations** plus **4/4** `public-jobs`. `RoutePolicyRegistry` section 12b added for all 5 endpoints.
- **Docs**: `docs/ai03/README.md`, `VERIFICATION.md`, `PR_DESCRIPTION.md`, screenshots in `docs/images/ai03-*.png`; updated `docs/01-architecture-overview.md`, `docs/conventions.md`, `docs/nt02/permission-matrix.md`, `ai/package-info.java`.

### 1.2. How to Run Locally & Sample Data (`V78`)

```bash
docker compose --env-file .env.example up -d --build --wait
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for account credentials (no plaintext passwords here). Log in as `candidate1@rikkeijobs.test`:

1. Open **Luyện phỏng vấn** (`/candidate/interview-practice`) from candidate top navigation.
2. Choose an open JD and click **Bắt đầu luyện phỏng vấn** (`V78` also seeds one completed practice for `candidate1` on JD `1`).
3. Answer each question and view the score, 3-criteria feedback and suggested better answer.
4. Finish to view the average score, strengths/weaknesses summary and full 5-question review; reopen history at any time.
5. `AI_PROVIDER=mock` is the default dev provider and runs the full flow without an external LLM.

### 1.3. Screenshots

![AI-03 JD picker and practice history](../images/ai03-practice-overview.png)

![AI-03 answer scored with feedback and suggestion](../images/ai03-answer-scored.png)

![AI-03 final result summary](../images/ai03-result-summary.png)

### 1.4. LMS Acceptance Checklist

| Criterion | Verification |
|---|---|
| `AI_PROVIDER=mock` runs all 5 questions | `InterviewPracticeServiceTest` (6/6), `InterviewPracticeIntegrationTest` (4/4), E2E `test_ai_interview_practice.test.mjs` (5/5 cases), live `/browser` screenshots |
| Blank answer → `400`, no AI call | Unit `blankAnswerDoesNotCallAi`, integration asserts `ai_logs` + `ai_usage` unchanged, E2E `TC-T1-AI03-02`, FE client + server error tests |
| AI wrong JSON → retry once; still wrong → friendly error | Unit `createRetriesOnceAndSucceeds`, `createFailsAfterTwoInvalidReplies`, `answerEvaluationRetriesAndFailsAfterSecondInvalidReply`; `502 AI_INVALID_RESPONSE` mapping FE test |
| Reopen history shows all questions, answers, scores | Integration list/detail, FE `InterviewPracticeSessionPage.test.tsx`, E2E `TC-T1-AI03-03` |
| PR into develop with run steps, sample data, screenshots, OpenAPI | This PR body + `docs/ai03/README.md` + 3 screenshots + OpenAPI 132/152 (`OpenApiCoverageIntegrationTest`, `test_openapi_docs.test.mjs`) |

### 1.5. Verification Summary

See [`VERIFICATION.md`](VERIFICATION.md) for raw evidence. Highlights:

- **Backend**: `InterviewPracticeServiceTest` (6/6), `InterviewPracticeIntegrationTest` (4/4), `InterviewPracticeMigrationIntegrationTest` (3/3), `RoutePolicyRegistryTest` (18/18), `OpenApiCoverageIntegrationTest` (3/3), `AiGovernanceIntegrationTest` (17/17); full `./mvnw clean test` result recorded in `VERIFICATION.md`.
- **Frontend**: `npm run lint` 0, `npm run typecheck` 0, full Vitest **96 files / 1098 tests PASS**, `npm run build` PASS (CSS `gzip -9` budget unchanged, `+0 B` CSS).
- **E2E (fresh stack target)**: AI-03 `test_ai_interview_practice.test.mjs` **5/5 cases PASS**, `test_openapi_docs.test.mjs` **6/6 cases PASS** (132 paths / 152 operations). Full `node e2e/run-all.mjs` requires a fresh DB; local re-run against the previously mutated dev DB showed only pre-existing data-drift failures outside AI-03.
- **OpenAPI**: 132 paths / 152 operations + 4/4 public-jobs verified on `:8080` and `:3000`.
- **Migration/lint**: `V77`/`V78` SQLFluff clean; `validate-agent-config.mjs` and `sync-agent-config.mjs --check` PASS; markdownlint/cspell/diff checks listed in `VERIFICATION.md`.

---

## Part 2: Tiếng Việt

### 2.1. Tổng quan

Triển khai đầy đủ `AI-03` từ DB → Backend → Frontend → OpenAPI → test → tài liệu → dữ liệu mẫu:

- **DB (`ai`) — `V77` / `V78`**: tạo `interview_practices` và `practice_questions` với CHECK constraint/index đầy đủ; `user_id`, `job_id` là scalar `BIGINT` không FK chéo module (Rule 14); chỉ có FK nội bộ `practice_questions.practice_id -> interview_practices(id) ON DELETE CASCADE`. `V78` seed sẵn 1 bài `DONE` (7.40) + 5 câu cho `candidate1` trên JD `1`, có `setval` sequence. Lịch sử migration hiện là **32 prod / 59 dev**; các test migration liên quan đã cập nhật đồng bộ.
- **Backend API (5 endpoint, `CANDIDATE`, owner-scoped, ID người khác trả `404`)**:
  - `POST /api/v1/me/interview-practices {jobId}`: `201`, sinh đúng 5 câu (3 `TECH` + 2 `BEHAVIOR`) từ JD đang mở (`JobQueryService#getOpenJob`) và kỹ năng đã xác thực (`CandidatePublicService#getCandidateSkillSummaries`); prompt có rào `<<< >>>`, không PII.
  - `POST .../{id}/questions/{qid}/answer {answer}`: câu trả lời trống trả `400 VALIDATION_ERROR` **trước khi gọi AI**; AI chấm 0–10 theo 3 tiêu chí đúng/đủ/rõ ràng + `feedback` + `suggestion`; `score` là trung bình 3 tiêu chí, breakdown ghép vào đầu `feedback`.
  - `POST .../{id}/finish`: yêu cầu ít nhất 1 câu trả lời, tính điểm trung bình và tóm tắt điểm mạnh/yếu cố định (không gọi AI thêm); idempotent khi đã `DONE`.
  - `GET /api/v1/me/interview-practices?page=1&size=20`: lịch sử phân trang 1-based, mới nhất trước, kèm `jobTitle`, `companyName`, `status`, `overallScore`, `summary`, `answeredCount`, `totalQuestions`.
  - `GET /api/v1/me/interview-practices/{id}`: mở lại đủ 5 câu hỏi kèm câu trả lời/điểm/nhận xét/gợi ý.
- **AI gateway & retry**: gọi `AiService` (`AiFeature.PRACTICE`) ngoài `@Transactional` (PII masking, `429 RATE_LIMITED`, `409 AI_DISABLED`, audit logs). JSON/schema sai được thử lại **đúng 1 lần**; sai lần 2 trả `502 AI_INVALID_RESPONSE` thân thiện; không retry `AI_DISABLED`. `MockAiClient` nhận marker `TASK:INTERVIEW_QUESTIONS` / `TASK:INTERVIEW_ANSWER` trả JSON hợp lệ dưới `AI_PROVIDER=mock`.
- **Persistence/concurrency**: `InterviewPracticeService` orchestrate ngoài transaction; `InterviewPracticeTxService` ghi create/answer/finish với khóa `PESSIMISTIC_WRITE` (`409 PRACTICE_ALREADY_DONE` nếu trả lời sau khi kết thúc).
- **Frontend (`features/ai/interview`)**: `/candidate/interview-practice` (chọn JD, bắt đầu, lịch sử phân trang, đủ 4 async states) và `/candidate/interview-practice/:practiceId` (trả lời từng câu, hiển thị điểm/nhận xét/gợi ý, trang kết quả cuối, mở lại lịch sử đủ câu hỏi/câu trả lời/điểm). Thêm menu **Luyện phỏng vấn**, 2 route policies (`46` protected routes); giữ **Trợ lý AI** disabled cho AI-04. Tái sử dụng `.rj-*` (`+0 B` CSS), không emoji, `<Icon />`, responsive/WCAG 2.2 AA.
- **OpenAPI**: 4 path / 5 operation mới có đầy đủ annotation/bearerAuth; `/api/api-docs` (`dev`) = **132 path / 152 operation** + **4/4** `public-jobs`; `RoutePolicyRegistry` mục 12b.
- **Tài liệu**: `docs/ai03/README.md`, `VERIFICATION.md`, `PR_DESCRIPTION.md`, ảnh `docs/images/ai03-*.png`; cập nhật `docs/01-architecture-overview.md`, `docs/conventions.md`, `docs/nt02/permission-matrix.md`, `ai/package-info.java`.

### 2.2. Chạy Local & Dữ liệu mẫu (`V78`)

```bash
docker compose --env-file .env.example up -d --build --wait
```

Thông tin tài khoản mẫu xem tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (không ghi mật khẩu văn bản thuần trong tài liệu). Đăng nhập `candidate1@rikkeijobs.test`:

1. Mở **Luyện phỏng vấn** (`/candidate/interview-practice`) từ điều hướng ứng viên.
2. Chọn JD đang mở và bấm **Bắt đầu luyện phỏng vấn** (`V78` cũng seed sẵn 1 bài hoàn thành cho `candidate1` trên JD `1`).
3. Trả lời từng câu để xem điểm, nhận xét 3 tiêu chí và gợi ý câu trả lời tốt hơn.
4. Trả lời hết 5 câu → **Xem kết quả cuối** để xem điểm trung bình, tóm tắt điểm mạnh/yếu và toàn bộ câu hỏi; có thể mở lại lịch sử bất cứ lúc nào.
5. `AI_PROVIDER=mock` là mặc định ở dev, chạy trọn luồng không cần LLM thật.

### 2.3. Ảnh chụp màn hình

![AI-03 chọn JD và lịch sử luyện phỏng vấn](../images/ai03-practice-overview.png)

![AI-03 câu trả lời đã được chấm điểm và góp ý](../images/ai03-answer-scored.png)

![AI-03 trang kết quả cuối](../images/ai03-result-summary.png)

### 2.4. Đối chiếu tiêu chí nghiệm thu

| Tiêu chí | Minh chứng |
|---|---|
| `AI_PROVIDER=mock` chạy được đủ 5 câu | `InterviewPracticeServiceTest` (6/6), `InterviewPracticeIntegrationTest` (4/4), E2E `test_ai_interview_practice.test.mjs` (5/5 case), ảnh chụp `/browser` |
| Gửi câu trả lời trống → `400`, không gọi AI | Unit `blankAnswerDoesNotCallAi`; integration kiểm tra `ai_logs`/`ai_usage` không đổi; E2E `TC-T1-AI03-02`; test FE client/server |
| AI trả sai định dạng → thử lại; vẫn sai → báo lỗi thân thiện | Unit `createRetriesOnceAndSucceeds`, `createFailsAfterTwoInvalidReplies`, `answerEvaluationRetriesAndFailsAfterSecondInvalidReply`; FE map `502 AI_INVALID_RESPONSE` |
| Mở lại lịch sử xem được đủ câu hỏi, câu trả lời, điểm | Integration list/detail; FE `InterviewPracticeSessionPage.test.tsx`; E2E `TC-T1-AI03-03` |
| PR vào develop có: cách chạy, dữ liệu mẫu, ảnh, OpenAPI cập nhật | PR body này + `docs/ai03/README.md` + 3 ảnh + OpenAPI 132/152 (`OpenApiCoverageIntegrationTest`, `test_openapi_docs.test.mjs`) |

### 2.5. Tóm tắt kiểm chứng

Chi tiết trong [`VERIFICATION.md`](VERIFICATION.md). Điểm chính:

- **Backend**: `InterviewPracticeServiceTest` (6/6), `InterviewPracticeIntegrationTest` (4/4), `InterviewPracticeMigrationIntegrationTest` (3/3), `RoutePolicyRegistryTest` (18/18), `OpenApiCoverageIntegrationTest` (3/3), `AiGovernanceIntegrationTest` (17/17); kết quả full `./mvnw clean test` ghi tại `VERIFICATION.md`.
- **Frontend**: `npm run lint` 0, `npm run typecheck` 0, full Vitest **96 file / 1098 test PASS**, `npm run build` PASS (CSS `gzip -9` giữ nguyên budget, `+0 B` CSS).
- **E2E (fresh stack)**: AI-03 `test_ai_interview_practice.test.mjs` **5/5 case PASS**, `test_openapi_docs.test.mjs` **6/6 case PASS** (132 path / 152 operation). Full `node e2e/run-all.mjs` cần DB sạch; chạy lại trên DB dev đã bị mutate chỉ gặp lỗi lệch dữ liệu seed cũ ngoài phạm vi AI-03.
- **OpenAPI**: 132 path / 152 operation + 4/4 `public-jobs`, kiểm chứng trên `:8080` và `:3000`.
- **Migration/lint**: `V77`/`V78` sạch SQLFluff; `validate-agent-config.mjs` và `sync-agent-config.mjs --check` PASS; markdownlint/cspell/diff check ghi trong `VERIFICATION.md`.
