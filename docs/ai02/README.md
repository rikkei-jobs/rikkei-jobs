# T023DBC — AI-02: AI viết CV từ dữ liệu đã xác thực

Task code: `T023DBC`. Branch proposal: `feature/T023DBC-ai-cv-verified-data`. PR target: `develop`.

## English

### Behaviour

AI writes two free-text CV sections — **SUMMARY** (Giới thiệu) and **PROJECT** (project
description) — using only facts that already exist in the candidate's own profile. The output is a
**proposal**: the CV is untouched until the candidate presses "Dùng bản này".

```text
ai_drafts(id, user_id, cv_id, section SUMMARY|PROJECT, project_id, target_job_id,
          input_snapshot JSONB, output, warnings JSONB, status DRAFT|ACCEPTED|DISCARDED,
          created_at)
```

Flow:

1. `POST /api/v1/cvs/{id}/ai-write {section, projectId?, jobId?}` — the ai module asks the
   candidate module (through `CandidateCvAiService`) for an immutable `CvAiSnapshot` (headline,
   current summary/project description, verified and self-declared skills with scores, educations,
   certificates, IOC internships, and the project being rewritten). If `jobId` is given, the JD's
   required skills are read through `JobQueryService.getOpenJob` (DRAFT/expired JDs → 404) and the
   prompt emphasizes the skills the JD requires. The prompt fences every value with `<<< >>>`,
   strips control characters, and forbids invented facts. The governed `AiService` gateway applies
   PII masking, quota (429 `RATE_LIMITED`), the admin kill switch (409 `AI_DISABLED`) and audit
   logging.
2. **Anti-fabrication post-validation** (`AiFabricationValidator`): every known technology token in
   the output must appear in the exact facts that were sent (skills, tech stacks, JD skills,
   educations, certificates, internships). A technology absent from the input becomes
   `{"kind":"UNSUPPORTED_CLAIM","value":"Kubernetes"}`; a quantified claim (%, years, people,
   months...) whose number is absent from the input becomes
   `{"kind":"NUMERIC_CLAIM","value":"30"}`.
3. `POST /api/v1/ai-drafts/{id}/accept` — the candidate module writes the text into
   `candidate_profiles.summary` (SUMMARY) or `portfolio_projects.description` (PROJECT, only the
   description column changes) and the draft becomes `ACCEPTED`. `POST .../discard` marks it
   `DISCARDED` and changes nothing. Both are single-use: a resolved draft returns
   `409 AI_DRAFT_ALREADY_RESOLVED`.
4. `GET /api/v1/cvs/{id}/ai-drafts?page=1&size=20` — full history, newest first, every status,
   including the `currentText` that was shown side by side when the draft was created.

Ownership: every route is owner-scoped; a foreign CV, project or draft id returns **404** (never
403), HR/MENTOR/STAFF/ADMIN are **403**, anonymous **401**.

Under `AI_PROVIDER=mock` the provider returns a canned Vietnamese text that deliberately contains
one fabricated technology (`Kubernetes`) and one unsourced number (`30%`), so the warnings path is
demonstrable without any real LLM. `ai.mock.cv-draft` in `application.yml` overrides the text.

### Module boundaries

- `ai_drafts` is owned by the **ai** module (Flyway `V39__ai_cv_drafts.sql`).
- The ai module reads candidate data and writes accepted CV text only through the candidate
  module's public interface `CandidateCvAiService` (Rule 14). No cross-module FK, JOIN or write.
- The JD lookup goes through the existing `JobQueryService` public contract of the company module.

### Run

Use the existing development setup in
[local development](../02-local-development-troubleshooting.md).

```bash
docker compose up -d --build
```

Flyway applies `V39__ai_cv_drafts.sql` (production DDL) and `V40__dev_ai_drafts_seed.sql` (dev
seed). Both are new, unmerged migrations. No new runtime dependencies.

### Sample data

`V40` seeds two historical drafts for `candidate1` (user 1) on the backend CV
(`hs04-dev-cand1-backend-token-01`):

| Draft | Section | Status | Warnings |
|---|---|---|---|
| Summary for Java Backend | SUMMARY (job 1) | ACCEPTED | `UNSUPPORTED_CLAIM` Kubernetes |
| Portfolio React description | PROJECT (job 4) | DISCARDED | `NUMERIC_CLAIM` 500 |

Log in as `candidate1@rikkeijobs.test` / `Test@123` (enterprise tab), open **CV của tôi**
(`/candidate/cvs`), then press **AI viết giúp** in the Giới thiệu card or on a project row.

If the AI provider is disabled in the admin config, the dialog shows the `AI_DISABLED` copy; if the
daily quota is used up it shows the `RATE_LIMITED` copy.

### API

| Endpoint | Role | Purpose |
|---|---|---|
| `POST /api/v1/cvs/{id}/ai-write` | CANDIDATE | Generate one draft for SUMMARY or PROJECT (optional `jobId`) |
| `GET /api/v1/cvs/{id}/ai-drafts` | CANDIDATE | Draft history of the CV (1-based pagination, max 100) |
| `POST /api/v1/ai-drafts/{id}/accept` | CANDIDATE | Apply the draft to the profile/project |
| `POST /api/v1/ai-drafts/{id}/discard` | CANDIDATE | Reject the draft; CV unchanged |

All four operations carry `@PreAuthorize("hasRole('CANDIDATE')")` and are registered in
`RoutePolicyRegistry` section 12. OpenAPI (`/api/docs` in dev) now documents 83 paths / 97
operations; the policy-coverage, OpenAPI-coverage and e2e OpenAPI contract tests enforce parity.

### UI (layout sketch)

The compare dialog, as rendered by `AiDraftDialog` (portal, `role="dialog"`, focus trap):

```text
+-----------------------------------------------------------------------+
| AI viết giúp mục Giới thiệu                                [x]        |
| AI chỉ dùng dữ liệu có trong hồ sơ của bạn. So sánh rồi chọn bản phù hợp. |
+-----------------------------------+-----------------------------------+
| HIỆN TẠI                          | AI ĐỀ XUẤT                        |
| Sinh viên kỹ sư phần mềm, tập     | Lập trình viên Backend với nền    |
| trung vào Java và Spring Boot.    | tảng Java, Spring Boot và SQL...  |
|                                   | ...triển khai [Kubernetes]...     |
|                                   | ...rút ngắn [30%] thời gian...    |
|                                   | +--------------------------------+|
|                                   | | ! Chi tiết cần kiểm chứng      ||
|                                   | | - Kubernetes — không có trong  ||
|                                   | |   hồ sơ của bạn                ||
|                                   | | - 30 — con số không có trong   ||
|                                   | |   hồ sơ của bạn                ||
|                                   | +--------------------------------+|
+-----------------------------------+-----------------------------------+
| Bản nháp AI gần đây: [Đã dùng] Giới thiệu 20/11 · [Đã bỏ] Mô tả dự án |
+-----------------------------------------------------------------------+
|                                [Dùng bản này]  [Bỏ]  [Viết lại]      |
+-----------------------------------------------------------------------+
```

`[Kubernetes]` and `[30%]` are `<mark class="hs04-ai-warn">` blocks using
`--rj-color-status-warning-bg/-text/-border`. The Giới thiệu card in the builder shows the same
trigger: `[sparkles] AI viết giúp`.

> Live screenshots from the docker compose stack with `AI_PROVIDER=mock`
> (`docker compose up -d --build`, log in as `candidate1@rikkeijobs.test`, open `/candidate/cvs`):
> [`ai02-ai-dialog.png`](../images/ai02-ai-dialog.png),
> [`ai02-cv-builder.png`](../images/ai02-cv-builder.png),
> [`ai02-after-accept.png`](../images/ai02-after-accept.png). The authoritative evidence for this
> change is the automated test suite in [VERIFICATION.md](VERIFICATION.md).

### Acceptance coverage

| Criterion | Evidence |
|---|---|
| `AI_PROVIDER=mock` works | `AiCvDraftIntegrationTest` runs with `ai.provider=mock` on Testcontainers PostgreSQL |
| Mock returns a skill absent from the profile → warning | Mock text contains `Kubernetes`; response `warnings[0] = {kind: UNSUPPORTED_CLAIM, value: Kubernetes}` |
| "Dùng bản này" changes the CV | Accept writes `candidate_profiles.summary` and the CV preview shows the new text |
| "Bỏ" leaves the CV unchanged | Discard keeps `summary` and project description identical |
| History stores every draft | `GET /cvs/{id}/ai-drafts` returns DRAFT + ACCEPTED + DISCARDED rows, paginated |
| OpenAPI updated | 83 paths / 97 operations; `OpenApiCoverageIntegrationTest`, `RbacEndpointPolicyCoverageIntegrationTest`, e2e `test_openapi_docs.test.mjs` |

Frontend: `AiDraftDialog` (portal dialog, focus trap, Escape, focus restore, two-column compare,
yellow `<mark>` highlights, warning list, Dùng bản này / Bỏ / Viết lại, recent history) with 6
Vitest cases, and the trigger wiring in `MyCvsPage` covered by an additional Vitest case.

See [verification evidence](VERIFICATION.md) for the commands and raw output.

## Tiếng Việt

### Hành vi

AI viết hai mục văn bản tự do của CV — **Giới thiệu** (SUMMARY) và **mô tả dự án** (PROJECT) — chỉ
từ dữ liệu đã có trong hồ sơ của chính ứng viên. Kết quả là **bản nháp**: CV không thay đổi cho
tới khi ứng viên bấm **"Dùng bản này"**.

1. `POST /api/v1/cvs/{id}/ai-write` — module ai lấy ảnh chụp bất biến `CvAiSnapshot` từ module
   candidate qua `CandidateCvAiService` (tiêu đề, nội dung hiện tại, kỹ năng đã xác thực và tự
   khai kèm điểm, học vấn, chứng chỉ, thực tập IOC, dự án đang viết). Nếu có `jobId`, kỹ năng JD
   được đọc qua `JobQueryService.getOpenJob` (JD nháp/hết hạn trả 404) và prompt nhấn mạnh các kỹ
   năng đó. Prompt bọc mọi giá trị trong `<<< >>>`, loại ký tự điều khiển và cấm bịa dữ liệu.
   Gateway `AiService` áp dụng che PII, hạn mức ngày (429 `RATE_LIMITED`), công tắc tắt AI của
   admin (409 `AI_DISABLED`) và ghi log kiểm toán.
2. **Kiểm chứng chống bịa đặt** (`AiFabricationValidator`): mọi tên công nghệ đã biết trong kết
   quả phải xuất hiện trong đúng dữ liệu đã gửi. Công nghệ không có trong hồ sơ →
   `{"kind":"UNSUPPORTED_CLAIM","value":"Kubernetes"}`. Con số định lượng (%, năm, người,
   tháng...) không có trong hồ sơ → `{"kind":"NUMERIC_CLAIM","value":"30"}`.
3. `accept` ghi văn bản vào `candidate_profiles.summary` (SUMMARY) hoặc
   `portfolio_projects.description` (PROJECT — chỉ cột mô tả thay đổi). `discard` đánh dấu
   `DISCARDED`, CV giữ nguyên. Mỗi bản nháp chỉ xử lý được một lần; đã dùng/đã bỏ trả
   `409 AI_DRAFT_ALREADY_RESOLVED`.
4. `GET /api/v1/cvs/{id}/ai-drafts` — toàn bộ lịch sử, mới nhất trước, mọi trạng thái, kèm
   `currentText` đã hiển thị đối chiếu lúc tạo bản nháp.

Mọi route giới hạn theo chủ sở hữu: CV/dự án/bản nháp của người khác trả **404**; HR/MENTOR/
STAFF/ADMIN trả **403**; chưa đăng nhập trả **401**.

Với `AI_PROVIDER=mock`, nhà cung cấp trả văn bản tiếng Việt mẫu chứa đúng một công nghệ bịa
(`Kubernetes`) và một con số không nguồn (`30%`) để minh chứng luồng cảnh báo mà không cần LLM
thật. Có thể đổi văn bản qua `ai.mock.cv-draft` trong `application.yml`.

### Giao diện so sánh

Nút **"AI viết giúp"** nằm trong thẻ Giới thiệu và trên từng dòng dự án. Hộp thoại hai cột
**Hiện tại | AI đề xuất**: chi tiết bị cảnh báo (kỹ năng hoặc con số không có trong hồ sơ) được tô
vàng kèm danh sách giải thích; ba nút **Dùng bản này**, **Bỏ**, **Viết lại**; phía dưới là lịch
sử bản nháp gần đây. Hộp thoại dùng `role="dialog"`, bẫy focus, đóng bằng Escape, khôi phục focus
về nút mở, hỗ trợ `prefers-reduced-motion`.

### Dữ liệu mẫu

`V40` tạo sẵn hai bản nháp lịch sử cho `candidate1` trên CV backend
(`hs04-dev-cand1-backend-token-01`): một bản Giới thiệu `ACCEPTED` (cảnh báo Kubernetes) và một
bản mô tả dự án `DISCARDED` (cảnh báo số 500). Đăng nhập `candidate1@rikkeijobs.test` /
`Test@123` (tab doanh nghiệp) → **CV của tôi** → **AI viết giúp**.
