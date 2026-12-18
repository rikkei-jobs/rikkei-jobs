# PR Description — `[AI-03]` T023DDB: Luyện phỏng vấn với AI theo JD

**Proposed PR Title (copy verbatim)**:

```text
[AI-03] T023DDB: add JD-based AI interview practice with question generation, scoring, and history
```

- **Task Code**: `T023DDB` (`AI-03` — Luyện phỏng vấn với AI theo JD)
- **Branch**: `feature/T023DDB-ai-interview-practice` -> `develop`
- **Migrations**: `V80__ai_interview_practice.sql` (prod DDL), `V81__dev_ai_interview_practice_seed.sql` (dev seed)
- **Detailed Guide**: [`docs/ai03/README.md`](README.md) | **Verification**: [`docs/ai03/VERIFICATION.md`](VERIFICATION.md)

---

## Part 1: English

### 1.1. Summary & Merge Alignment

Implements `AI-03` end-to-end across DB, Backend, Frontend, OpenAPI, tests, docs, and sample data, cleanly merged and hardened against `origin/develop`:

- **Repo & Flyway Cleanup (`V80` / `V81`, `34` prod / `61` dev)**:
  - Removed stray root file `=` and renumbered `V79`/`V80` to `V80__ai_interview_practice.sql` / `V81__dev_ai_interview_practice_seed.sql` (resolving collision with `DN-03` `V79`).
  - `interview_practices(id, user_id, job_id, status, overall_score, summary, created_at)` and `practice_questions(id, practice_id, q_order, question, type, answer, score, feedback, suggestion)` with zero cross-module FKs (Rule 14). `V81` seeds 1 `DONE` practice (7.40) + 5 questions for `candidate1` on JD `1` with `setval`.
- **Backend API & Hardening (5 endpoints, `CANDIDATE`, `404` anti-IDOR)**:
  - `POST /api/v1/me/interview-practices {jobId}` -> `201` (5 questions: 3 `TECH` + 2 `BEHAVIOR`). Validates open JD & non-locked company via **`JobQueryService#getOpenPublicJob`** (closing the `CompanyStatus.LOCKED` bypass) and reads verified skills via `CandidatePublicService#getCandidateSkillSummaries`.
  - `POST /api/v1/me/interview-practices/{id}/questions/{qid}/answer {answer}` -> `200` scored question. Blank answers and disallowed control/NUL chars (`@NoControlCharacters(allowNewlines = true)` on `SubmitPracticeAnswerRequest.answer`) return `400 VALIDATION_ERROR` **before calling AI**.
  - `POST /api/v1/me/interview-practices/{id}/finish` -> `200` `DONE` practice (idempotent, >= 1 answer required, deterministic Vietnamese summary without extra AI calls).
  - `GET /api/v1/me/interview-practices?page=1&size=20` & `GET /api/v1/me/interview-practices/{id}` -> 1-based history and full Q/A/score/feedback/suggestion detail.
  - `AiService.generate` outside `@Transactional` with 1 retry -> `502 AI_INVALID_RESPONSE`; `MockAiClient` matches `prompt.startsWith(...)` to prevent answer text marker collisions under `AI_PROVIDER=mock`; `InterviewPracticeTxService` uses `PESSIMISTIC_WRITE` (`409 PRACTICE_ALREADY_DONE`).
- **Frontend (`features/ai/interview`, `+0 B` CSS)**:
  - `/candidate/interview-practice` & `/candidate/interview-practice/:practiceId` aligned with `DN-03`: **`48` protected routes** (`CANDIDATE: 18`, `HR: 13`, `STAFF: 9`, `MENTOR: 4`, `ADMIN: 3`, `All 5: 1`), `14` candidate nav items (both `'Lời mời ứng tuyển'` and `'Luyện phỏng vấn'`), shared `.rj-*` primitives (`+0 B` CSS), WCAG 2.2 AA.
- **OpenAPI**: **`141` paths / `162` operations** on `/api/api-docs` plus **`4/4`** on `public-jobs`.
- **Docs**: updated `docs/ai03/{README.md,VERIFICATION.md,PR_DESCRIPTION.md}`, `docs/01-architecture-overview.md`, and `docs/nt02/permission-matrix.md`.

### 1.2. How to Run Locally & Sample Data (`V81`)

```bash
docker compose --env-file .env.example up -d --build --wait
```

Refer to [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) for account credentials (no plaintext passwords here). Use `candidate1@rikkeijobs.test` for `AI-03` (`V81` seeds completed practice `id = 1` on JD `1`), and `hr2@rikkeijobs.test` if testing HR flows alongside (keeping `hr1@rikkeijobs.test` untouched with `must_change_password = TRUE`). `AI_PROVIDER=mock` runs end-to-end without an external LLM key.

### 1.3. Screenshots

![AI-03 JD picker and practice history](../images/ai03-practice-overview.png)

![AI-03 answer scored with feedback and suggestion](../images/ai03-answer-scored.png)

![AI-03 final result summary](../images/ai03-result-summary.png)

### 1.4. Verification Summary & Status (`ALL GATES VERIFIED PASS`)

- [x] **Final Gate 1 (`.\check.ps1` `26/26 PASS` `32m35s`, `./check.sh` `26/26 PASS` `23m6s`)**: Maven **`2,065/2,065`** PASS (`SpotBugs 0/0`, Spotless `867` files clean), **`91/91`** Real LSP Java files (`0/0`, `0` Eclipse debris), **`0`** SQLFluff violations (`V80`/`V81`, `34` prod / `61` dev), OpenAPI **`141` paths / `162` operations** + **`4/4`** `public-jobs`.
- [x] **Frontend**: **`99/99`** Vitest files / **`1,114/1,114`** tests x3 (`0 act()`), CSS **`31,692 B` Node `zlib -9` / `31,557 B` GNU `gzip -9`** (`<= 31,744 B`, `+0 B`), Entry JS **`92,067 B` Node / `91,904 B` GNU** (`<= 105,000 B`), Contrast **`149/149`**.
- [x] **Fresh Docker Compose E2E (`51` suites + Repeat Run 2)**: Run 1 **`51/51` PASS** (`486` cases, `4,723` asserts, `120.36s`); Repeat Run 2 without DB reset (`test_ai_interview_practice` `6/78`, `test_ai_governance_admin` `5/57`, `test_openapi_docs` `6/243`, `test_dn03_hr_sourcing` `6/93`, `test_internship_placements` `7/108`) **PASS x2** (`PRACTICES=1:DONE`, `PRACTICE_LOGS=0`, `APPS=1..9` untouched); `mock/data.json` `0` diff; `docker compose down -v` clean `0/0/0`.
- [x] **Final Gate 2 (`Reviewer` `2c97d784` & `Challenger` `ca470c89`)**: **PASS — `0` defects**.
- [x] **Post-Merge Host `/browser` Verification (`Batch 1` `e2e02258` & `Batch 2` `44068815`)**: **PASS 100%** (`0` `console.error`/`pageerror`/`429`/`>=500`; `14` nav items kept; `candidate1` seed `id=1` read-only; `candidate2` isolated `201` -> `finish` `7.5/10` w/ multiline `\n` + blank guard; `16/16` Light/Dark responsive matrix `0` overflow/overlap; Swagger UI `5/5` `AI Interview Practice` + `4/4` `public-jobs`; pre-existing `320px` topnav wrap logged in `NT-11_BACKLOG.md`).
- [x] **Docs & Config Hygiene**: `markdownlint-cli2`, `cspell`, `validate-agent-config.mjs`, `sync-agent-config.mjs --check`, `check-version-drift.mjs`, `check-gate-sync.mjs`, `git diff --check` -> **`0`** errors.

---

## Part 2: Tiếng Việt

### 2.1. Tổng quan & Đồng bộ sau Merge

Triển khai trọn vẹn `AI-03` từ DB, Backend, Frontend, OpenAPI, test, tài liệu đến dữ liệu mẫu, đồng thời hoàn tất merge và gia cố trên `origin/develop`:

- **Dọn dẹp repo & đánh số lại Flyway (`V80` / `V81`, `34` prod / `61` dev)**:
  - Xóa file rác `=` ở thư mục gốc và chuyển `V79`/`V80` sang `V80__ai_interview_practice.sql` / `V81__dev_ai_interview_practice_seed.sql` (tránh xung đột với `V79` của `DN-03`).
  - Bảng `interview_practices` và `practice_questions` không có FK chéo module (Rule 14). `V81` nạp sẵn 1 bài `DONE` (7.40) + 5 câu hỏi cho `candidate1` trên JD `1`.
- **Backend API & Các bản vá bảo mật (5 endpoint, `CANDIDATE`, `404` anti-IDOR)**:
  - `POST /api/v1/me/interview-practices {jobId}` kiểm tra JD mở và công ty không bị khóa qua **`JobQueryService#getOpenPublicJob`** (chặn doanh nghiệp `LOCKED` trả `404`).
  - `POST .../{id}/questions/{qid}/answer`: chặn câu trả lời trống và ký tự điều khiển/NUL (`@NoControlCharacters(allowNewlines = true)` trên `SubmitPracticeAnswerRequest.answer`) bằng `400 VALIDATION_ERROR` trước khi chạm DB/AI.
  - `MockAiClient` dùng `prompt.startsWith(...)` tránh đụng độ nội dung câu trả lời; `AiService` retry đúng 1 lần (`502 AI_INVALID_RESPONSE`); `InterviewPracticeTxService` dùng khóa `PESSIMISTIC_WRITE` (`409 PRACTICE_ALREADY_DONE`).
- **Frontend (`features/ai/interview`, `+0 B` CSS)**:
  - Đồng bộ với `DN-03`: **`48` protected routes** (`CANDIDATE: 18`, `HR: 13`, `STAFF: 9`, `MENTOR: 4`, `ADMIN: 3`, `All 5: 1`), `14` mục menu ứng viên (giữ đủ `'Lời mời ứng tuyển'` và `'Luyện phỏng vấn'`), tái sử dụng `.rj-*` (`+0 B` CSS).
- **OpenAPI**: **`141` paths / `162` operations** trên `/api/api-docs` + **`4/4`** `public-jobs`.

### 2.2. Chạy Local & Dữ liệu mẫu (`V81`)

```bash
docker compose --env-file .env.example up -d --build --wait
```

Xem thông tin tài khoản tại [`README.md` — Default Sample Accounts (Dev Profile)](../../README.md#-default-sample-accounts-dev-profile) (không nhúng mật khẩu văn bản thuần). Dùng `candidate1@rikkeijobs.test` cho luồng `AI-03` (`V81` seed sẵn bài `id = 1` trên JD `1`), ưu tiên `hr2@rikkeijobs.test` nếu cần thao tác phía HR (giữ nguyên `hr1@rikkeijobs.test` ở trạng thái `must_change_password = TRUE`).

### 2.3. Ảnh chụp màn hình

![AI-03 chọn JD và lịch sử luyện phỏng vấn](../images/ai03-practice-overview.png)

![AI-03 câu trả lời đã được chấm điểm và góp ý](../images/ai03-answer-scored.png)

![AI-03 trang kết quả cuối](../images/ai03-result-summary.png)

### 2.4. Trạng thái kiểm chứng (**ALL GATES VERIFIED PASS**)

- [x] **Final Gate 1 (`.\check.ps1` `26/26 PASS` `32m35s`, `./check.sh` `26/26 PASS` `23m6s`)**: Maven **`2,065/2,065`** PASS (`SpotBugs 0/0`, Spotless `867` clean), **`91/91`** Real LSP (`0/0`, `0` rác Eclipse), **`0`** SQLFluff (`V80`/`V81`, `34` prod / `61` dev), OpenAPI **`141/162` + `4/4`**.
- [x] **Frontend**: **`99/99`** files / **`1,114/1,114`** Vitest x3 (`0 act()`), CSS **`31,692 B` Node / `31,557 B` GNU** (`<= 31,744 B`, `+0 B`), Entry JS **`92,067 B` Node / `91,904 B` GNU** (`<= 105,000 B`), Contrast **`149/149`**.
- [x] **Fresh Docker E2E (`51` suites + Run 2 lặp lại)**: Run 1 **`51/51` PASS** (`486` cases, `4,723` asserts, `120.36s`); Run 2 trên cùng stack (`test_ai_interview_practice` `6/78`, `test_ai_governance_admin` `5/57`, `test_openapi_docs` `6/243`, `test_dn03_hr_sourcing` `6/93`, `test_internship_placements` `7/108`) **PASS x2** (`PRACTICES=1:DONE`, `PRACTICE_LOGS=0`, `APPS=1..9` nguyên vẹn); `mock/data.json` `0` diff; `docker compose down -v` `0/0/0`.
- [x] **Final Gate 2 (`Reviewer` `2c97d784` & `Challenger` `ca470c89`)**: **PASS — `0 defects`**.
- [x] **Host `/browser` Verification (`Batch 1` `e2e02258` & `Batch 2` `44068815`)**: **PASS 100%** (`0` `console.error`/`pageerror`/`429`/`>=500`; redirect `/login`; giữ đủ `14` mục nav; `candidate1` seed `id=1` chỉ đọc `7.4/10`; `candidate2` cách ly & hoàn tất phiên `id=2` `7.5/10` có `\n` + chặn rỗng client; ma trận `16/16` Light/Dark `0` tràn ngang/chồng lấn; bàn phím & hồi quy `DN-06`, `DN-02`/`DN-03` PASS; Swagger UI `5/5` `AI Interview Practice` + `4/4` `public-jobs`; ghi chú pre-existing topnav `320px` vào `NT-11_BACKLOG.md`).
- [x] **Docs**: `markdownlint-cli2`, `cspell`, `validate-agent-config`, `sync-agent-config --check`, `check-version-drift`, `check-gate-sync`, `git diff --check` -> **`0`** lỗi.
