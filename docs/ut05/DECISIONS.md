# UT-05 (`T023804`) — Architecture & Merge Decisions

> **Bilingual Guide (English & Vietnamese)** · **Feature Guide**: [`README.md`](./README.md) · **Verification**: [`VERIFICATION.md`](./VERIFICATION.md)

---

## Part 1: English

### Decision 1: Stacked-Branch Merge & Flyway `V84` / `V85` Renumbering

- **Context**: `PR #52` (`UT-05`) originally branched off an earlier integration snapshot that contained pre-renumbering `V71__contact*` / `V72__dev_ut03*` files and predated merged PRs `#46` (`TT-04`), `#44` (`TT-03`), `#48` (`DN-02`), `#49` (`DN-05`), `#51` (`DN-06`), `#53` (`DN-03`), `#55` (`AI-03`), and `#47` (`UT-03`) on `origin/develop`.
- **Decision**:
  1. Kept `origin/develop`'s canonical migrations intact (`V79` `DN-03`, `V80`/`V81` `AI-03`, `V82`/`V83` `UT-03`), purged the stale pre-merge `V71`/`V72` `contact_*` duplicates from the PR `#52` branch history, and renumbered `UT-05` sequentially to **`V84__job_views_and_report_indexes.sql`** (**`36`** production migrations) and **`V85__dev_ut05_recruitment_report_seed.sql`** (**`65`** dev migrations).
  2. Made `V84` `CREATE TABLE IF NOT EXISTS job_views` and index statements idempotent (`IF NOT EXISTS`) with zero cross-module physical foreign keys (scalar `job_id`, `viewer_user_id` per Rule 14) so `DN-04` (`job_views` tracking) can compose cleanly without table collisions.

**Tóm tắt tiếng Việt**: Hợp nhất lên `origin/develop`, loại bỏ hoàn toàn các file trùng cũ `V71__contact*`/`V72__dev_ut03*` từ nhánh lịch sử, giữ nguyên `V79` (`DN-03`), `V80/V81` (`AI-03`), `V82/V83` (`UT-03`) và đánh số tuần tự `UT-05` thành **`V84__job_views_and_report_indexes.sql`** (`36` prod) và **`V85__dev_ut05_recruitment_report_seed.sql`** (`65` dev), dùng `IF NOT EXISTS` và ID vô hướng không FK chéo module (Rule 14).

---

### Decision 2: Direction A UI Unification (`+0 B` Net New CSS) & Broken Chart Token Repair

- **Context**: The pre-merge `UT-05` branch introduced `173` lines of dedicated UT-05 styles into `recruitment.css` (pushing gzipped CSS past the `31,744 B` budget), referenced `4` non-existent CSS custom properties in `RecruitmentReportCharts.tsx` (making chart strokes/bars invisible at runtime), and used legacy `RoleHomeLayout` instead of Direction A workspace primitives.
- **Decision**:
  1. Deleted the `173` redundant CSS lines from `recruitment.css`, bringing Production CSS gzip back to **`31,692 B` Node `zlib -9`** (`+0 B` net change vs `origin/develop`).
  2. Replaced the `4` missing tokens in `RecruitmentReportCharts.tsx` with verified `DESIGN_SYSTEM.md` tokens: `views -> --rj-color-status-info-text`, `applied -> --rj-color-brand-primary`, `interview -> --rj-color-status-warning-text`, `offer -> --rj-color-role-mentor-text`, `hired -> --rj-color-status-success-text`.
  3. Rewrote `RecruitmentReportPage.tsx` onto Direction A layout primitives (`<section className="rj-page rj-stack-lg">`, `<PageHeader headingLevel={1}>`, `.rj-kpi-ribbon` with `5` `.rj-kpi-cell`s, `.rj-grid-8-4` placing the 30-day SVG trend chart first (`8fr`) and funnel second (`4fr`), `.rj-data-table rj-data-table--compact`, and Vietnamese label `"Nhận việc"`).

**Tóm tắt tiếng Việt**: Xóa `173` dòng CSS dư thừa khỏi `recruitment.css` để giữ dung lượng CSS ở **`31,692 B` Node `zlib -9`** (`<= 31,744 B`, `+0 B` CSS mới); sửa `4` token màu không tồn tại trong `RecruitmentReportCharts.tsx` sang token `--rj-*` hợp lệ; và chuẩn hóa `RecruitmentReportPage.tsx` theo Direction A (`.rj-page`, `<PageHeader>`, `.rj-kpi-ribbon`, `.rj-grid-8-4`, `.rj-data-table`).

---

### Decision 3: Security & Data Integrity Hardening (`courseName` Control Chars & OOXML Formula Injection)

- **Context**:
  - Passing NUL (`\0`) or ISO control characters in `?courseName=` reached native PostgreSQL queries and triggered unhandled `500` errors.
  - Generating `.xlsx` strings prefixed with spaces/newlines followed by `=`, `+`, `-`, `@` bypassed naive `charAt(0)` Excel formula-injection checks.
- **Decision**:
  1. Added `validateAndNormalizeCourseName` in `RecruitmentReportServiceImpl` rejecting ISO control chars, non-space whitespace, format/line/paragraph separators (`400 VALIDATION_ERROR`), and strings longer than `120` chars before any DB query executes.
  2. Hardened `RecruitmentReportExcelExporter#neutralizeFormula` to prefix `'` whenever either the raw leading character (`=`, `+`, `-`, `@`, `\t`, `\r`, `\n`) or the trimmed first character (`=`, `+`, `-`, `@`) could trigger spreadsheet formula evaluation across all 3 sheets (`Tổng quan`, `Theo JD`, `Theo doanh nghiệp`).

**Tóm tắt tiếng Việt**: Gia cố `validateAndNormalizeCourseName` chặn ký tự điều khiển/NUL và giới hạn `120` ký tự bằng `400 VALIDATION_ERROR`, đồng thời mở rộng `neutralizeFormula` thêm dấu `'` khi ký tự đầu tiên (kể cả sau `trim()`) thuộc `{=, +, -, @, \t, \r, \n}` trên cả 3 sheet `.xlsx`.

---

### Decision 4: Seed Reconciliation (`V22 + V70 = 9` Applied `K25`) & Preserving Prior Modules

- **Context**: `V70` (`TT-02`) added `2` `HIRED` applications (`id = 8, 9`) for `candidate3` (`K25`), so `candidate1` (`7` apps in `V22`) + `candidate3` (`2` apps in `V70`) yields **`9`** `K25` applications in the dev database alongside **`45`** `V85` `job_views`.
- **Decision**: Reconciled `RecruitmentReportIntegrationTest#staffCanFilterByCourseAndViewAllCompanies` (`RecruitmentReportIntegrationTest.java:232-241`) to assert `$.totals.applied = 9` and `$.totals.views = 45`, while verifying zero side effects to `UT-03` (`contact_requests` / `contact_access_logs`), `DN-03`, `AI-03`, `V22`, `V70`, and `hr1@rikkeijobs.test` (`must_change_password = TRUE`).

**Tóm tắt tiếng Việt**: Cập nhật kỳ vọng `$.totals.applied` từ `7 -> 9` tại `RecruitmentReportIntegrationTest.java:232-241` để khớp đúng dữ liệu gộp `V22` (`7` đơn của `candidate1`) + `V70` (`2` đơn `HIRED` của `candidate3`, đều thuộc khóa `K25`) và `45` lượt xem `V85`, bảo toàn nguyên vẹn `UT-03`, `DN-03`, `AI-03` và `hr1`.

---

### Decision 5: Gate 2 Remediation (`[from, to+1)` Half-Open Window, Shared Types & Chart Polish)

- **Backend Half-Open Window (`[from@00:00+07:00, (to+1)@00:00+07:00)`)**:
  - Replaced `to.atTime(LocalTime.MAX)` (`...T23:59:59.999999999+07:00`, which PostgreSQL `TIMESTAMPTZ` microsecond precision rounds up to next-day `00:00:00`) with a strict half-open upper bound `(to + 1) @ 00:00:00+07:00` (`< :toTs` across all `10/10` queries in `JobViewQueryService`, `ApplicationRepository`, and `ApplicationStatusHistoryRepository`), verified by PostgreSQL `TIMESTAMPTZ` boundary tests.
- **Frontend Deduplication & SVG Chart Polish**:
  - Eliminated `6` duplicate TypeScript definition files in favor of canonical `types.ts` (`-534` lines).
  - Deduplicated Y-axis ticks (`['0', '1']`, fixing `key="1"` React key collision warnings when `maxY = 1`), omitted the penultimate X-axis tick label whenever `(count - 1) % labelStep === 1` to avoid label overlap, and added inline `> 366`-day filter validation without clearing existing report tables or blocking `Xuất Excel`.

**Tóm tắt tiếng Việt**: Chuyển toàn bộ `10/10` truy vấn thời gian sang khoảng nửa mở `[from@00:00+07:00, (to+1)@00:00+07:00)` (`< :toTs`) để tránh làm tròn `LocalTime.MAX` ở PostgreSQL `TIMESTAMPTZ`; đồng thời hợp nhất `6` bản sao `types.ts` (`-534` dòng), khử trùng tick trục Y (`['0', '1']`), giãn nhãn cuối trục X khi `(count - 1) % labelStep === 1`, và kiểm tra `> 366` ngày ngay trên UI mà không xóa bảng hay chặn nút `Xuất Excel`.
