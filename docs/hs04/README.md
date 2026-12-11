# T022FD8 — HS-04: CV của tôi — dựng CV từ hồ sơ, xuất PDF có mã QR

Branch: `feature/T022FD8-cv-builder-pdf-qr` (cut from `feature/t022e95-profile-visibility`, the
latest HS-05). PR target: `develop`.

## English

### Behaviour

A CV row stores only **what the candidate picked**, never a copy of the data:

```text
cvs(id, user_id, name, target_position, template, public_token, created_at, updated_at)
cv_sections(cv_id, section, item_ids JSONB, sort_order, included)
```

`sections` is one of `SUMMARY | SKILLS | EDUCATION | PROJECTS | CERTIFICATES | INTERNSHIP`.
`item_ids` selects individual profile rows (skill id, education id, certificate id, portfolio id);
an **empty array means "every item of the section"**, so a freshly created CV renders the whole
profile without copying anything. `included = false` hides the section; `sort_order` decides the
order in both the preview and the PDF.

The content is assembled from the live tables at read time
(`CvContentAssembler` reads `candidate_profiles`, `skill_scores`, `educations`, `certificates`,
`portfolio_projects`, and the IOC internship through `CandidateInternshipProvider`). Editing the
profile therefore changes the **next** preview/PDF download with no CV write — covered by
`CvControllerIntegrationTest.pdfReflectsLiveProfileEdits`.

Rules:

- At most **5 CVs per candidate**; creating the sixth returns
  `409 {"code":"CV_LIMIT_REACHED"}` (`CvServiceTest`, `CvService.MAX_CVS_PER_CANDIDATE`).
- A new CV starts with all six sections included.
- Every CV gets a URL-safe `public_token` (24 random bytes → 32 chars,
  `^[A-Za-z0-9_-]{20,64}$`, unique index) used by the QR page.
- All CV endpoints are owner-scoped: a foreign or unknown id is `404`, never `403`, so ids cannot
  be enumerated (`CvServiceTest.foreign...returns404`).
- An unknown section name, a duplicated section or a non-positive item id is `400`, not `500`.

### PDF template

`CvPdfRenderer` draws the Rikkei template with Apache PDFBox: cobalt header with the brand mark,
full name, target position, contact line, a QR code to the public profile page, then the selected
sections (skills show `score · band`; only self-declared skills carry the `"Tự khai"` marker).
Text is drawn with the embedded **Be Vietnam Pro** family (Regular/SemiBold/Bold TTF under
`backend/src/main/resources/fonts/`, same family the frontend self-hosts) so Vietnamese diacritics
render correctly and stay extractable (`pdftotext` confirms `Nguyễn Văn An`, `Hà Nội`, `Thành
thạo`). Every page carries a footer with the public URL and `Trang x/y`.

The QR encodes `${app.frontend-url}/p/{public_token}` (default `http://localhost:3000`), generated
with ZXing `QRCodeWriter` and embedded losslessly. `zbarimg` on the exported files decodes exactly
that URL.

### Public profile page (the QR target)

`GET /api/v1/public/profiles/{publicToken}` is the only unauthenticated profile route. It shows
**verified data only**: verified skill scores and synced IOC internships. The page is gated by the
HS-05 rule (both `is_public` and `visibility = PUBLIC`):

- Profile public → `publicVisible: true` with full name, headline, summary, verified skills and
  internships.
- Profile not public → `200 {publicVisible: false}` and every data field is absent; the page says
  **"Hồ sơ không công khai"**.
- Unknown token → `404`.

### Dependency-inversion seam

The candidate module must list internship rows owned by the internship module, but importing
`internship` from `candidate` would invert the module dependency. `CandidateInternshipProvider`
is declared in `candidate/service` and implemented in
`internship/service/impl/CandidateInternshipProviderImpl`, returning an immutable
`CandidateInternshipView` record — the same pattern as `EvaluationPublicService`.

### Run

Use the existing development setup in
[local development](../02-local-development-troubleshooting.md).

```bash
docker compose up -d --build
```

Flyway applies `V37__candidate_cv_hs04.sql` (production DDL) and
`V38__dev_candidate_cv_seed.sql` (dev seed). Both are new, unmerged migrations.

New runtime dependencies (`backend/pom.xml`, pinned in `<properties>`):
`org.apache.pdfbox:pdfbox 3.0.8` and `com.google.zxing:core 3.5.4`. Both are Apache-2.0.

### Sample data

| CV | Owner | Token | Selection |
|---|---|---|---|
| CV Java Backend | candidate1 (PRIVATE) | `hs04-dev-cand1-backend-token-01` | 6 backend skills, all educations/projects/certificates/internship |
| CV Frontend ReactJS | candidate1 (PRIVATE) | `hs04-dev-cand1-frontend-token-02` | HTML_CSS + JAVASCRIPT, latest education, personal projects, no certificates/internship |
| CV ReactJS công khai | candidate2 (PUBLIC) | `hs04-dev-cand2-react-token-03` | all six sections; QR page shows verified data |

Log in as `candidate1@rikkeijobs.test` / `Test@123` (enterprise tab) and open **CV của tôi** in the
sidebar (`/candidate/cvs`).

### API

| Endpoint | Role | Purpose |
|---|---|---|
| `GET /api/v1/cvs` | CANDIDATE | Own CVs with section selections |
| `POST /api/v1/cvs` | CANDIDATE | Create (`name`, `targetPosition`); sixth → 409 |
| `GET /api/v1/cvs/{id}` | CANDIDATE | One CV |
| `PUT /api/v1/cvs/{id}` | CANDIDATE | Rename / change target position |
| `DELETE /api/v1/cvs/{id}` | CANDIDATE | Delete |
| `PUT /api/v1/cvs/{id}/sections` | CANDIDATE | Replace the section selection |
| `GET /api/v1/cvs/{id}/catalog` | CANDIDATE | Every profile item available to pick |
| `GET /api/v1/cvs/{id}/preview` | CANDIDATE | Assembled content for the live preview |
| `GET /api/v1/cvs/{id}/pdf` | CANDIDATE | Rikkei template PDF with QR |
| `GET /api/v1/public/profiles/{publicToken}` | public | QR target: verified data or "not public" |

All nine candidate operations carry `@PreAuthorize("hasRole('CANDIDATE')")` and are registered in
`RoutePolicyRegistry` section 11; the public route sits in the public whitelist. OpenAPI documents
all ten operations (`/api/docs` in dev), and the policy/OpenAPI coverage integration tests enforce
parity.

### Screenshots (live run against the docker compose stack, candidate1)

Builder for the backend CV — section list on the left, live preview on the right:

![CV builder: Java Backend selection](../images/hs-04-cv-builder-backend.png)

Same builder switched to the frontend CV — different skills, education and projects selected:

![CV builder: Frontend ReactJS selection](../images/hs-04-cv-builder-frontend.png)

Exported PDF for the backend CV (first page, QR top-right):

![PDF: Java Backend](../images/hs-04-pdf-backend.png)

Exported PDF for the frontend CV — visibly different sections:

![PDF: Frontend ReactJS](../images/hs-04-pdf-frontend.png)

QR target for a private candidate (candidate1):

![Public page: not public](../images/hs-04-public-not-public.png)

QR target for the approved public candidate (candidate2) — verified skills only:

![Public page: verified profile](../images/hs-04-public-verified.png)

### Acceptance coverage

| Criterion | Evidence |
|---|---|
| Two CVs for different positions/sections → two different PDFs | Seed CV 1 vs CV 2; `previewHonoursSectionSelection`; screenshots above differ; QR URLs differ |
| Vietnamese diacritics correct | `pdfExportContainsVietnameseTextAndQr` (`PDFTextStripper` finds `Nguyễn Văn An`); `pdftotext` on the downloaded files |
| QR scan → verified profile page | `decodeQr` in the integration test; `zbarimg` decodes `/p/...token-01` and `/p/...token-02` |
| Unpublish → not-public page | `publicPageGate`: PRIVATE → `publicVisible=false` with no data |
| Edit profile → next PDF reflects it | `pdfReflectsLiveProfileEdits` changes the summary in the DB and re-reads the PDF |
| Sixth CV blocked | `CvServiceTest` (service) + `CvControllerIntegrationTest` (409 over HTTP) |

Frontend: `MyCvsPage` (list, create, delete with confirm, per-item checkboxes, section include and
up/down ordering, live preview, save, authenticated PDF download) with 4 Vitest tests, and
`PublicProfilePage` with 3 Vitest tests. Route `/candidate/cvs` is registered in
`PROTECTED_ROUTE_POLICIES`, the sidebar and the router (CANDIDATE only); `/p/:publicToken` is a
public route.

See [verification evidence](VERIFICATION.md) for the commands and raw output.

## Tiếng Việt

### Hành vi

Mỗi CV chỉ lưu **lựa chọn của ứng viên**, không sao chép dữ liệu hồ sơ. `cv_sections.item_ids`
chọn từng mục cụ thể (id kỹ năng, học vấn, chứng chỉ, dự án); **mảng rỗng nghĩa là "toàn bộ mục
của phần đó"**, nên CV mới tạo hiển thị đủ hồ sơ mà không cần copy. `included = false` ẩn phần,
`sort_order` quyết định thứ tự trong cả bản xem trước lẫn PDF.

Nội dung được lắp từ dữ liệu sống mỗi lần đọc. Sửa hồ sơ sẽ thay đổi PDF ở lần tải kế tiếp mà
không ghi gì vào CV — `pdfReflectsLiveProfileEdits` kiểm chứng đúng luồng này.

Mỗi ứng viên tối đa **5 CV**; CV thứ 6 trả `409 CV_LIMIT_REACHED`. Mọi endpoint CV đều giới hạn
theo chủ sở hữu: id của người khác trả `404` chứ không phải `403`. Tên phần lạ, phần bị lặp hoặc
item id không dương trả `400`.

### Mẫu PDF và mã QR

PDF dùng mẫu Rikkei: header xanh cobalt có biểu trưng, họ tên, vị trí ứng tuyển, dòng liên hệ, mã
QR tới trang hồ sơ công khai, sau đó là các phần đã chọn. Kỹ năng hiển thị `điểm · mức`; chỉ kỹ
năng tự khai mới mang nhãn `"Tự khai"`. Chữ dùng bộ font Be Vietnam Pro nhúng sẵn nên tiếng Việt
hiển thị đúng và vẫn trích xuất được khi tìm kiếm/đọc PDF. Chân trang ghi URL công khai và số
trang.

Mã QR chứa `${app.frontend-url}/p/{public_token}` (mặc định `http://localhost:3000`).

### Trang hồ sơ công khai (đích của QR)

`GET /api/v1/public/profiles/{publicToken}` là route hồ sơ duy nhất không cần đăng nhập. Trang
chỉ hiển thị **dữ liệu đã xác thực**: điểm kỹ năng đã xác thực và thực tập IOC đã đồng bộ. Điều
kiện công khai theo HS-05 (`is_public` và `visibility = PUBLIC`):

- Công khai → hồ sơ đầy đủ, kèm nhãn "Hồ sơ đã xác thực".
- Không công khai → `200 {publicVisible: false}`, không trả dữ liệu nào; trang báo
  **"Hồ sơ không công khai"**.
- Token không tồn tại → `404`.

### Chạy và dữ liệu mẫu

`docker compose up -d --build`; Flyway áp dụng V37 (DDL) và V38 (seed dev). Ba CV mẫu: hai CV của
candidate1 (backend và frontend, lựa chọn khác nhau) và một CV của candidate2 (hồ sơ công khai).
Đăng nhập `candidate1@rikkeijobs.test` / `Test@123`, mở **CV của tôi** ở `/candidate/cvs`.

### Kiểm chứng

Xem [kết quả kiểm tra thực tế](VERIFICATION.md). OpenAPI ở `/api/docs` trong dev.
