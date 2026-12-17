# T023DDB — AI-03: Luyện phỏng vấn với AI theo JD / JD-Based AI Interview Practice

- **Task / Target PR**: `T023DDB` (`AI-03`, `[AI-03] T023DDB: add JD-based AI interview practice with question generation, scoring, and history`)
- **Branch**: `feature/T023DDB-ai-interview-practice`
- **Target Branch**: `develop`
- **Migrations**: `V80__ai_interview_practice.sql` (prod DDL), `V81__dev_ai_interview_practice_seed.sql` (dev seed; schema totals: **`34` prod / `61` dev**)
- **Screenshots**: [`ai03-practice-overview.png`](../images/ai03-practice-overview.png), [`ai03-answer-scored.png`](../images/ai03-answer-scored.png), [`ai03-result-summary.png`](../images/ai03-result-summary.png)

---

## Part 1: English

### 1.1. Behavior & Data Boundaries

Candidates can practice a JD-based AI interview end-to-end:

1. **Start practice (`POST /api/v1/me/interview-practices {jobId}`)**:
   - The `ai` module validates the JD is open and its owning company is not locked via `JobQueryService#getOpenPublicJob` (`DRAFT`/expired/locked-company/unknown JDs return `404 NOT_FOUND`) and reads verified candidate skills via `CandidatePublicService#getCandidateSkillSummaries`.
   - `InterviewPracticePromptBuilder` builds a fenced prompt (no PII) and asks the governed `AiService` gateway (`AiFeature.PRACTICE`) for exactly **5 questions**: 3 `TECH` based on JD/candidate skills and 2 `BEHAVIOR`.
   - AI must return strict JSON. Invalid JSON/schema (or empty/failed provider fallback) is retried **exactly once**; a second invalid reply throws `502 AI_INVALID_RESPONSE` with friendly Vietnamese copy. `409 AI_DISABLED` is returned without retry.
   - The session is stored in `interview_practices` (`IN_PROGRESS`) and 5 rows in `practice_questions` (ordered `q_order` 1–5).
2. **Answer a question (`POST /api/v1/me/interview-practices/{id}/questions/{qid}/answer {answer}`)**:
   - Blank answers or answers containing disallowed control/NUL characters (`@NoControlCharacters(allowNewlines = true)`) are rejected with `400 VALIDATION_ERROR` **before any AI call** (verified with `ai_logs` and `ai_usage` unchanged; normal multiline Vietnamese text remains accepted).
   - AI scores each answer 0–10 on 3 criteria (`correctness`, `completeness`, `clarity`) and returns `feedback` + `suggestion`. The average is stored in `score`; the 3-criteria breakdown is prepended to `feedback` (e.g., `Đúng: 8/10 · Đủ: 7/10 · Rõ ràng: 9/10. ...`).
   - Same one-retry structured JSON policy applies; answering after `DONE` returns `409 PRACTICE_ALREADY_DONE`.
3. **Finish (`POST /api/v1/me/interview-practices/{id}/finish`)**:
   - Requires at least one answered question (`400 VALIDATION_ERROR` otherwise); computes the average of answered scores (2 decimals, `HALF_UP`) and a deterministic strengths/weaknesses summary in Vietnamese (no extra AI call).
   - Idempotent when already `DONE`.
4. **History (`GET /api/v1/me/interview-practices?page=1&size=20`, `GET /api/v1/me/interview-practices/{id}`)**:
   - 1-based paginated history, newest first (`size` 1..100), with `jobTitle`, `companyName`, `status`, `overallScore`, `summary`, `answeredCount`, `totalQuestions`.
   - Detail reopens all 5 questions with `answer`, `score`, `feedback`, `suggestion`; foreign/unknown IDs return `404 NOT_FOUND`.
5. **Mock provider (`AI_PROVIDER=mock`)**:
   - `MockAiClient` matches `prompt.startsWith("TASK:INTERVIEW_QUESTIONS")` and `prompt.startsWith("TASK:INTERVIEW_ANSWER")` (preventing answer text from colliding with task markers) and returns deterministic valid JSON so the full flow runs without a real LLM.

### 1.2. Schema, Module Ownership & Retry/Persistence Split

- **Module ownership (`ai`)**: `V80__ai_interview_practice.sql` creates `interview_practices(id, user_id, job_id, status, overall_score, summary, created_at)` and `practice_questions(id, practice_id, q_order, question, type, answer, score, feedback, suggestion)` with CHECK constraints (`IN_PROGRESS|DONE`, `TECH|BEHAVIOR`, score `[0,10]`, non-blank question) and indexes (bringing schema totals to **`34` prod / `61` dev**). `user_id` and `job_id` are scalar `BIGINT` references with zero cross-module FKs (Rule 14); only `practice_questions.practice_id -> interview_practices(id) ON DELETE CASCADE` is an intra-module FK.
- **Seed (`V81`)**: seeds 1 `DONE` practice (overall 7.40) + 5 questions for `candidate1` on open JD `1`, plus `setval` for both sequences. Loaded only in the dev profile.
- **Persistence split (Rule 13)**: `InterviewPracticeService` orchestrates reads + `AiService` calls outside `@Transactional`; `InterviewPracticeTxService` writes create/answer/finish in short transactions with `PESSIMISTIC_WRITE` locks (`findByIdAndUserIdForUpdate`, `findByIdAndPracticeIdForUpdate`).
- **OpenAPI**: 4 paths / 5 operations under `/api/v1/me/interview-practices` with full `@Tag`, `@Operation`, `@ApiResponse`, bearerAuth and `CANDIDATE` role restrictions; `/api/api-docs` (`dev`) now exposes **`141` paths / `162` operations** plus **`4/4`** `public-jobs`.

### 1.3. Frontend (Basic AI-03 Screen)

- Feature slice `frontend/src/features/ai/interview/`:
  - `InterviewPracticePage.tsx` (`/candidate/interview-practice`): choose an open JD (via public jobs API, supports `?jobId=`), start practice, view paginated history with status/score/progress and reopen links. All 4 async states are implemented (skeleton, `ErrorState` + retry, `EmptyState`, data).
  - `InterviewPracticeSessionPage.tsx` (`/candidate/interview-practice/:practiceId`): sequential question cards with active answer form, client non-empty validation, score/feedback/suggestion cards, final result summary (overall score + strengths/weaknesses + full 5-question review). Reopening a `DONE` practice shows every question, answer, score, feedback and suggestion.
- Routes/menu: adds `candidateInterviewPractice` and `candidateInterviewPracticeDetail` (**`48` protected routes**: `CANDIDATE: 18`, `HR: 13`, `STAFF: 9`, `MENTOR: 4`, `ADMIN: 3`, `All 5: 1`) and candidate menu item **Luyện phỏng vấn** (`/candidate/interview-practice`) alongside **Lời mời ứng tuyển** (`/candidate/invitations`); the disabled **Trợ lý AI** item remains reserved for the future full AI-04 chat UX. UI reuses shared `.rj-*` primitives (`+0 B` added CSS), zero emoji, `<Icon />` system, WCAG 2.2 AA layout and responsive behavior.
- Full conversational chat UI remains out of scope for AI-04.

### 1.4. Run Locally & Sample Data (`V81`)

Start the stack (use `--env-file .env.example` for E2E rate-limit headroom):

```bash
docker compose --env-file .env.example up -d --build --wait
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for account credentials (no plaintext passwords in this document). Log in as `candidate1@rikkeijobs.test` (and use `hr2@rikkeijobs.test` for HR checks, preserving `hr1@rikkeijobs.test` with `must_change_password = TRUE`):

1. Open **Luyện phỏng vấn** (`/candidate/interview-practice`) from the candidate top navigation or navigate directly.
2. The JD picker lists open JDs; choose a JD and click **Bắt đầu luyện phỏng vấn** (creates a new practice with 5 questions).
3. Answer each question in order and click **Gửi câu trả lời** to view the score, 3-criteria feedback and suggested better answer.
4. When all questions are answered, click **Xem kết quả cuối** to finish and view the average score, strengths/weaknesses summary and full review.
5. Open **Lịch sử luyện phỏng vấn** to reopen any previous practice; `V81` seeds one completed practice for `candidate1` on JD `1`.

### 1.5. Screenshots

![AI-03 JD picker and practice history](../images/ai03-practice-overview.png)

![AI-03 answer scored with feedback and suggestion](../images/ai03-answer-scored.png)

![AI-03 final result summary](../images/ai03-result-summary.png)

### 1.6. API Contract Summary

| Endpoint | Role | Result |
|---|---|---|
| `POST /api/v1/me/interview-practices` | `CANDIDATE` | `201` practice with 5 questions; `400`, `404` (JD closed/missing), `409 AI_DISABLED`, `429 RATE_LIMITED`, `502 AI_INVALID_RESPONSE` |
| `POST /api/v1/me/interview-practices/{id}/questions/{qid}/answer` | `CANDIDATE` | `200` scored question; `400` blank/validation (no AI call), `404`, `409 PRACTICE_ALREADY_DONE`/`AI_DISABLED`, `429`, `502` |
| `POST /api/v1/me/interview-practices/{id}/finish` | `CANDIDATE` | `200` `DONE` practice + average + summary (idempotent); `400` when no answers, `404` |
| `GET /api/v1/me/interview-practices` | `CANDIDATE` | `200` 1-based paginated history (`page >= 1`, `1 <= size <= 100`); `400` |
| `GET /api/v1/me/interview-practices/{id}` | `CANDIDATE` | `200` detail with full Q/A/score/feedback/suggestion; `404` on foreign/missing |

### 1.7. Acceptance Criteria Coverage

| Criterion | Evidence |
|---|---|
| `AI_PROVIDER=mock` runs all 5 questions | `InterviewPracticeIntegrationTest` + `InterviewPracticeServiceTest`; E2E `TC-T1-AI03-01/03`; screenshots |
| Blank answer → 400 without calling AI | Unit test (`blankAnswerDoesNotCallAi`), integration (`ai_logs`/`ai_usage` unchanged), E2E `TC-T1-AI03-02`, frontend client + server error tests |
| AI wrong JSON → retry once; still wrong → friendly error | Unit tests (`createRetriesOnceAndSucceeds`, `createFailsAfterTwoInvalidReplies`, `answerEvaluationRetriesAndFailsAfterSecondInvalidReply`); `502 AI_INVALID_RESPONSE` mapping in FE tests |
| History reopens all questions, answers, scores | Integration GET detail/list, frontend `InterviewPracticeSessionPage.test.tsx`, E2E `TC-T1-AI03-03` |
| PR into develop: run steps, sample data, screenshots, OpenAPI updated | This guide + `PR_DESCRIPTION.md` + 3 screenshots + OpenAPI **141/162** (`+ 4/4 public-jobs`) verified by `OpenApiCoverageIntegrationTest` & `test_openapi_docs.test.mjs` |

---

## Part 2: Tiếng Việt

### 2.1. Hành vi & Ranh giới Dữ liệu

Ứng viên luyện phỏng vấn theo JD với AI:

1. **Bắt đầu (`POST /api/v1/me/interview-practices {jobId}`)**: `ai` kiểm tra JD đang mở và công ty không bị khóa qua `JobQueryService#getOpenPublicJob` (`404` với nháp/hết hạn/công ty `LOCKED`/không tồn tại), lấy kỹ năng đã xác thực qua `CandidatePublicService#getCandidateSkillSummaries`, dựng prompt có rào dữ liệu và gọi cổng `AiService` (`AiFeature.PRACTICE`) để sinh đúng **5 câu** (3 `TECH` + 2 `BEHAVIOR`). AI phải trả JSON đúng schema; sai thì thử lại **đúng 1 lần**, lần 2 vẫn sai trả `502 AI_INVALID_RESPONSE` thân thiện; `409 AI_DISABLED` không retry. Lưu bài `IN_PROGRESS` + 5 câu vào `practice_questions`.
2. **Trả lời (`POST /api/v1/me/interview-practices/{id}/questions/{qid}/answer {answer}`)**: câu trả lời trống hoặc chứa ký tự điều khiển/NUL không hợp lệ (`@NoControlCharacters(allowNewlines = true)`) bị chặn `400 VALIDATION_ERROR` **trước khi gọi AI** (chứng minh `ai_logs`/`ai_usage` không đổi). AI chấm 0–10 theo 3 tiêu chí đúng/đủ/rõ ràng, trả `feedback` + `suggestion`; điểm lưu vào `score` là trung bình 3 tiêu chí, breakdown được ghép vào đầu `feedback`. Trả lời sau `DONE` → `409 PRACTICE_ALREADY_DONE`.
3. **Kết thúc (`POST .../finish`)**: cần ít nhất 1 câu đã trả lời (`400` nếu chưa có), tính điểm trung bình (2 chữ số thập phân) và tóm tắt điểm mạnh/yếu tiếng Việt cố định (không gọi AI thêm); gọi lại khi đã `DONE` là idempotent.
4. **Lịch sử (`GET ...?page=1&size=20`, `GET .../{id}`)**: phân trang 1-based, mới nhất trước (`page >= 1`, `1 <= size <= 100`), kèm `jobTitle`, `companyName`, `status`, `overallScore`, `summary`, `answeredCount`, `totalQuestions`. Chi tiết mở lại đủ 5 câu hỏi với câu trả lời/điểm/nhận xét/gợi ý; ID người khác trả `404`.
5. **`AI_PROVIDER=mock`**: `MockAiClient` khớp tiền tố `prompt.startsWith("TASK:INTERVIEW_QUESTIONS")` / `prompt.startsWith("TASK:INTERVIEW_ANSWER")` để tránh đụng độ nội dung câu trả lời, trả JSON hợp lệ cố định để chạy trọn luồng không cần LLM thật.

### 2.2. Schema, Ranh giới Module & Tách Transaction

- **Sở hữu bảng (`ai`)**: `V80__ai_interview_practice.sql` tạo `interview_practices(id, user_id, job_id, status, overall_score, summary, created_at)` và `practice_questions(id, practice_id, q_order, question, type, answer, score, feedback, suggestion)` kèm CHECK constraint và index (tổng lịch sử schema: **`34` prod / `61` dev**). `user_id`, `job_id` là tham chiếu vô hướng `BIGINT`, không FK chéo module (Rule 14); chỉ `practice_questions.practice_id -> interview_practices(id) ON DELETE CASCADE` là FK nội bộ module.
- **Seed (`V81`)**: nạp sẵn 1 bài `DONE` (điểm 7.40) + 5 câu cho `candidate1` trên JD đang mở `1`, đồng bộ sequence bằng `setval`; chỉ chạy ở profile `dev`.
- **Tách transaction (Rule 13)**: `InterviewPracticeService` orchestrate đọc dữ liệu + gọi `AiService` ngoài `@Transactional`; `InterviewPracticeTxService` ghi create/answer/finish trong transaction ngắn với khóa `PESSIMISTIC_WRITE`.
- **OpenAPI**: 4 path / 5 operation dưới `/api/v1/me/interview-practices`, đủ `@Tag`, `@Operation`, `@ApiResponse`, bearerAuth và phân quyền `CANDIDATE`; `/api/api-docs` (`dev`) hiện có **`141` path / `162` operation** cùng **`4/4`** `public-jobs`.

### 2.3. Frontend (Màn AI-03 bản cơ bản)

- Slice `frontend/src/features/ai/interview/`:
  - `InterviewPracticePage.tsx` (`/candidate/interview-practice`): chọn JD đang mở (hỗ trợ `?jobId=`), bắt đầu luyện, xem lịch sử phân trang kèm trạng thái/điểm/progress và mở lại; đủ 4 trạng thái async (skeleton, `ErrorState` + retry, `EmptyState`, data).
  - `InterviewPracticeSessionPage.tsx` (`/candidate/interview-practice/:practiceId`): từng câu hỏi kèm form trả lời, validate trống phía client, hiển thị điểm/nhận xét/gợi ý, trang kết quả cuối (điểm trung bình + tóm tắt + xem lại đủ 5 câu). Mở lại lịch sử `DONE` hiển thị đủ câu hỏi, câu trả lời, điểm, nhận xét, gợi ý.
- Route/menu: thêm `candidateInterviewPractice`, `candidateInterviewPracticeDetail` (**`48` protected routes**: `CANDIDATE: 18`, `HR: 13`, `STAFF: 9`, `MENTOR: 4`, `ADMIN: 3`, `All 5: 1`) và menu **Luyện phỏng vấn** cạnh **Lời mời ứng tuyển**; mục **Trợ lý AI** vẫn để `Sắp ra mắt` cho AI-04. UI tái sử dụng `.rj-*`, `+0 B` CSS, không emoji, icon `<Icon />`, đáp ứng WCAG 2.2 AA và responsive.
- Giao diện trò chuyện hoàn chỉnh thuộc phạm vi AI-04.

### 2.4. Chạy Local & Dữ liệu mẫu (`V81`)

Chạy stack (dùng `--env-file .env.example` để có headroom rate-limit cho E2E):

```bash
docker compose --env-file .env.example up -d --build --wait
```

Thông tin tài khoản mẫu xem tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (không ghi mật khẩu văn bản thuần trong tài liệu). Đăng nhập `candidate1@rikkeijobs.test` (ưu tiên dùng `hr2@rikkeijobs.test` cho luồng HR nếu kiểm thử kèm JD, giữ nguyên `hr1@rikkeijobs.test` với `must_change_password = TRUE`):

1. Mở **Luyện phỏng vấn** (`/candidate/interview-practice`) từ thanh điều hướng ứng viên.
2. Chọn JD đang mở rồi bấm **Bắt đầu luyện phỏng vấn** để sinh 5 câu hỏi.
3. Trả lời lần lượt từng câu và bấm **Gửi câu trả lời** để xem điểm, nhận xét 3 tiêu chí và gợi ý câu trả lời tốt hơn.
4. Trả lời hết 5 câu → bấm **Xem kết quả cuối** để xem điểm trung bình, tóm tắt điểm mạnh/yếu và toàn bộ câu hỏi.
5. Mở **Lịch sử luyện phỏng vấn** để xem lại bài cũ; `V81` đã seed sẵn 1 bài hoàn thành cho `candidate1` trên JD `1`.

### 2.5. Ảnh chụp màn hình

![AI-03 chọn JD và lịch sử luyện phỏng vấn](../images/ai03-practice-overview.png)

![AI-03 câu trả lời đã được chấm điểm và góp ý](../images/ai03-answer-scored.png)

![AI-03 trang kết quả cuối](../images/ai03-result-summary.png)

### 2.6. Các điểm cần lưu ý

- Không thay đổi API/hợp đồng của các module khác; `ai` chỉ đọc dữ liệu qua `JobQueryService` và `CandidatePublicService`.
- Retry đúng 1 lần khi JSON/schema sai; lỗi thân thiện `502 AI_INVALID_RESPONSE`; không retry `AI_DISABLED`.
- Câu trả lời trống trả `400` trước khi gọi AI; không tiêu tốn quota và không ghi log AI.
- `finish` idempotent, không gọi AI thêm; tóm tắt điểm mạnh/yếu được tạo cố định từ điểm các câu.
- Full E2E suite cần DB sạch (CI smoke dùng stack mới); chạy lại trên DB dev đã bị mutate có thể lệch dữ liệu seed.
