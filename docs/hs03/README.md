# T022F84 — HS-03: Portfolio dự án thực tập và cá nhân

Branch: `feature/t022f84-portfolio-du-an` (stacked on `feature/t022e38-ho-so-cua-toi`).
PR target: `develop`.

## English

### Behaviour

A candidate presents two kinds of projects. **IOC** rows come from a verified internship created by
TT-01 and are read-only apart from role, description and visibility — they can never be deleted.
**PERSONAL** rows are fully owned and editable.

The list endpoint returns flags the UI relies on: `verified`, `deletable` (false for IOC) and
`editable`. The frontend never guesses these from the source string.

Ordering is explicit: `PUT /profiles/me/portfolio/order` must list exactly the candidate's own
project ids in the new order. A short list, a foreign id or a duplicate is rejected instead of
being silently applied, so a reload always shows the same order.

Uploads reuse the HS-02 validator, so the real image type is decided from the bytes. A project
accepts at most six images; the seventh is rejected with `400 VALIDATION_ERROR`. Images above 5 MB
are rejected earlier by the multipart boundary with `413 PAYLOAD_TOO_LARGE`.

Reads: a candidate only sees their own portfolio. HR sees only projects with `visible = true` of a
profile whose visibility is `PUBLIC`; a private profile returns `404 NOT_FOUND` rather than leaking
existence.

### Run

Use the repository's existing development setup in
[local development](../02-local-development-troubleshooting.md). No dependency versions changed.
Flyway applies the new V27 production DDL; V28 is a dev seed.

V28 also creates one verified IOC internship for `candidate1` because the repository had no
internship dev seed yet, then references it from the IOC project. That keeps the IOC row
reproducible on a fresh database.

### API

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/profiles/me/portfolio` | Own projects, including hidden ones |
| `GET /api/v1/profiles/{userId}/portfolio` | CANDIDATE (own) or HR (public + visible only) |
| `POST /api/v1/profiles/me/portfolio` | Add a personal project |
| `PUT /api/v1/profiles/me/portfolio/{id}` | Update; IOC keeps verified fields |
| `DELETE /api/v1/profiles/me/portfolio/{id}` | Delete; IOC returns `400` |
| `PUT /api/v1/profiles/me/portfolio/order` | Reorder with the full id list |
| `POST /api/v1/profiles/me/portfolio/{id}/media` | Upload a JPG/PNG image (max 6 per project) |

Example create:

```json
{
  "name": "Ứng dụng quản lý chi tiêu",
  "role": "Fullstack Developer",
  "description": "Theo dõi chi tiêu hằng tháng.",
  "techStack": "React, TypeScript, Node.js",
  "repoUrl": "https://github.com/demo/spending",
  "demoUrl": "https://spending.example.com",
  "startDate": "2026-05-01",
  "endDate": "2026-08-30",
  "visible": true
}
```

### Screenshots (live run, candidate1)

![Portfolio grid with the IOC verified badge and disabled delete](../images/hs-03-portfolio-grid.png)

![Editing an IOC project: verified identity fields are locked](../images/hs-03-ioc-edit-locked.png)

![Client-side repository URL validation](../images/hs-03-repo-url-error.png)

### Acceptance criteria mapping

| Criterion | Evidence |
|---|---|
| Personal project with two images renders correctly | Live API returned `images = 2`; cover images load through the authenticated client |
| Deleting an IOC project is blocked | Live `DELETE` returned `400` with the IOC message; `PortfolioServiceTest.deleteIocIsBlocked` |
| `repo_url = "abc"` is rejected | Live `400 VALIDATION_ERROR`; `PortfolioPage.test.tsx` blocks it before the request |
| A seventh image or an image over 5 MB is rejected | Live `400` "tối đa 6 ảnh" and `413 PAYLOAD_TOO_LARGE`; `PortfolioServiceTest.seventhImageIsRejected` |
| Reordering survives a reload | Live `PUT /order` `[4,2,1]` then `GET` returned the same order |

## Tiếng Việt

### Hành vi

Ứng viên trình bày hai loại dự án. Dòng **IOC** đến từ đợt thực tập đã xác thực do TT-01 tạo và chỉ
cho sửa vai trò, mô tả, trạng thái hiển thị — không bao giờ xoá được. Dòng **PERSONAL** thuộc toàn
quyền ứng viên.

API trả về các cờ `verified`, `deletable` (false với IOC) và `editable` để giao diện không tự suy
đoán từ chuỗi nguồn.

Thứ tự là tường minh: `PUT /profiles/me/portfolio/order` phải liệt kê đúng toàn bộ id dự án của
ứng viên theo thứ tự mới. Danh sách thiếu, chứa id người khác hoặc trùng đều bị từ chối thay vì âm
thầm áp dụng, nên tải lại trang luôn thấy đúng thứ tự.

Tải ảnh dùng lại validator của HS-02 nên loại ảnh thật được xác định từ nội dung. Mỗi dự án tối đa
6 ảnh; ảnh thứ 7 bị từ chối với `400 VALIDATION_ERROR`. Ảnh trên 5 MB bị chặn sớm ở tầng multipart
với `413 PAYLOAD_TOO_LARGE`.

Quyền đọc: ứng viên chỉ xem portfolio của mình. HR chỉ xem dự án `visible = true` của hồ sơ
`PUBLIC`; hồ sơ riêng tư trả `404 NOT_FOUND` thay vì để lộ sự tồn tại.

### Dữ liệu mẫu

V28 tạo một đợt thực tập IOC đã xác thực cho `candidate1` (repo chưa có seed thực tập) rồi tham
chiếu từ dự án IOC, nhờ đó dòng IOC tái lập được trên database trống.

### Kiểm chứng

- `cd backend && ./mvnw spotless:check spotbugs:check` — sạch.
- `cd backend && ./mvnw test -Dtest=PortfolioServiceTest` — 8/8.
- `cd frontend && npm run lint && npm run typecheck && npm run build` — sạch.
- `cd frontend && npm run test -- --run` — 52 file / 619 test.
- Live API trên stack thật: 6 ảnh thành công, ảnh 7 bị chặn, ảnh 7.3 MB bị 413, reorder giữ sau
  reload, xoá IOC bị 400.
