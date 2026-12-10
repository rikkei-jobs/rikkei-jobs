# Rikkei Jobs Design System & Anti-AI Standard (Direction A: Rikkei Vivid Career)

Tài liệu Đặc tả Thiết kế Hệ thống Giao diện & Tiêu chuẩn Chống Rập khuôn AI / Chống Giao diện Giấy (Authoritative Specification, Anti-Paper & Anti-AI Standard).  
**Dự án**: Rikkei Jobs  
**Hướng Thiết kế Phê duyệt (Approved Direction)**: Direction A — **Rikkei Vivid Career**  
**Tiêu chuẩn Tham chiếu**: W3C WCAG 2.2 AA / AAA, W3C / Myndex APCA 0.98G-4g, CIE 1976 CIELAB, W3C Design Tokens Community Group (DTCG), Apple HIG, Google Material Design 3.  
**Phiên bản**: 3.0.0-PROD (Direction A — Red Primary, Vivid Recruitment & Modern Management Console)

---

## 1. Executive Summary & Brand Identity

### 1.1. Sứ mệnh Sản phẩm (Product Mission)

Rikkei Jobs là nền tảng công nghệ kết nối chuỗi giá trị từ **đào tạo thực chiến công nghệ thông tin** (Rikkei Academy) đến **tuyển dụng nhân sự CNTT chất lượng cao** (hệ sinh thái Rikkeisoft và các doanh nghiệp đối tác công nghệ).

Hệ thống phục vụ 5 nhóm đối tượng với hai trải nghiệm shell chuyên biệt theo vai trò (`D2`):

1. **Học viên & Ứng viên (`CANDIDATE`) & Khách công khai (`PUBLIC`)**: Khám phá việc làm, xem chi tiết JD, theo dõi lộ trình kỹ năng, đánh giá năng lực và quản lý hồ sơ ứng tuyển trong giao diện nền tảng tuyển dụng hiện đại với **thanh điều hướng ngang (`TopNav`)** trên desktop và **thanh điều hướng đáy (`MobileBottomNav`) + ngăn kéo (`MobileDrawer`)** dưới `1024px` (không dùng sidebar trái kiểu quản trị).
2. **Doanh nghiệp & Nhà tuyển dụng (`HR`)**: Đăng tải vị trí tuyển dụng, theo dõi hồ sơ ứng viên theo từng tin tuyển dụng và cập nhật vòng phỏng vấn.
3. **Giảng viên & Chuyên gia Đánh giá (`MENTOR`)**: Chấm điểm năng lực thực chiến theo thang kỹ năng và lưu nhận xét đánh giá trong không gian thoáng đãng (`airy`).
4. **Cán bộ Vận hành & Tuyển trạch (`STAFF`)**: Rà soát hồ sơ ứng tuyển, đồng bộ dữ liệu LMS/Exam/PM và điều phối quy trình với bảng mật độ cao (`dense`).
5. **Quản trị viên Hệ thống (`ADMIN`)**: Quản lý cấu hình AI và nhật ký đánh giá AI với bảng mật độ cao (`dense`), tối đa hóa diện tích thao tác.

### 1.2. Tính cách Thiết kế (Design Persona — Direction A: Rikkei Vivid Career)

Ngôn ngữ thiết kế **Rikkei Vivid Career** chuyển dịch Rikkei Jobs từ giao diện "tài liệu giấy phẳng" (hộp trắng viền mảnh trên nền nhạt, nút viền mờ, chữ đơn điệu) sang hệ thống sản phẩm hai mặt thống nhất một họ thiết kế:

- **Sống động & Thân thiện với Ứng viên (Vivid Recruitment Platform)**: Nền canvas trung tính ấm nhẹ (`#F0F2F5`), thẻ trắng nổi khối mềm (`--rj-shadow-1`, bo góc `--rj-radius-card: 0.625rem`), điểm neo thương hiệu Đỏ Rikkei (`#C8161D` / `#FF5C62`), mức lương và độ phù hợp nổi bật bằng màu Xanh ngọc lục bảo (`Emerald #047857` / `#34D399`), monogram nhận diện công ty (`CompanyAvatar`), và tiêu đề mục có thanh nhấn đứng `4px` (`SectionTitle`).
- **Bàn điều khiển Hiện đại cho Nhân sự Vận hành (Modern Management Console)**: Vai trò `HR`, `STAFF`, `MENTOR`, `ADMIN` sử dụng `ConsoleSidebar` thu gọn/mở rộng (`17.5rem` / `4.5rem`), thanh lọc căn đỉnh (`align-items: start`), bảng dense `36–38px` (`<= 44px` với ô 2 dòng), phân cấp hành động rõ một nút chính duy nhất mỗi cụm.
- **Độ chính xác Kiểu chữ Tiếng Việt (Vietnamese Typographic Precision)**: Bộ ba font self-hosted `Plus Jakarta Sans` + `Be Vietnam Pro` + `JetBrains Mono`, bảo vệ 100% dấu thanh xếp chồng (`ĐỖ THỊ MỸ`, `Ể Ỗ Ễ Ặ Ự Ỵ`, `gjpqy ỵ ặ`) và số liệu thẳng hàng (`tabular-nums`).
- **Chống Giấy Phẳng & Chống Rập khuôn AI (Anti-Paper & Anti-AI)**: Tách bề mặt bằng tầng tông màu + bóng đổ tinh tế thay vì chỉ dùng viền `1px`, giới hạn lồng hộp tối đa `<= 2` cấp, tuyệt đối không có nội dung giả hay emoji.

### 1.3. Quy trình Thiết kế Hệ thống (6 Bước)

```text
[1. Product & Role Analysis] (Nền tảng tuyển dụng ứng viên + Console vận hành HR/Staff/Mentor/Admin)
       │
       ▼
[2. Evidence-Based Research] (Khảo sát 8+ sàn việc làm, 3+ console, 3+ design system, 3+ hệ đỏ chủ đạo)
       │
       ▼
[3. Direction A Red Palette & Surface Ladder] (Crimson #C8161D/#FF5C62, Emerald Positive, Vermilion Error vs Burgundy Destructive)
       │
       ▼
[4. Vietnamese Typography Engineering] (Plus Jakarta Sans + Be Vietnam Pro + JetBrains Mono, F1 Headroom)
       │
       ▼
[5. Role-Based Shells & Primitives] (TopNav/MobileBottomNav cho Candidate vs ConsoleSidebar cho Staff/HR/Mentor/Admin)
       │
       ▼
[6. Mechanical Verification] (compute-contrast.mjs >= 120 pairs, validate-agent-config.mjs 10/10, /browser 375-1920px)
```

### 1.4. Căn chỉnh Thương hiệu Đỏ Chủ đạo & Phân tách Trạng thái Nguy hiểm (`D1`)

**Quyết định D1 (Direction A — Rikkei Vivid Career)**:  
Khảo sát nhận diện công khai của Rikkei Education và Rikkeisoft (`https://rikkei.edu.vn`, `https://rikkeiacademy.edu.vn`, `https://rikkeisoft.com`) cùng kiểm toán giao diện cho thấy việc giam màu đỏ thương hiệu chỉ trong `<BrandMark />` làm ứng dụng thiếu bản sắc tuyển dụng và tạo cảm giác tài liệu văn phòng đơn điệu. Theo Quyết định `D1` đã phê duyệt ở Gate A, **Đỏ Rikkei (`--rj-brand-core #C8161D` ở Light Mode và `--rj-brand-electric #FF5C62` ở Dark Mode)** là màu thương hiệu chủ đạo chính thức của toàn bộ giao diện Rikkei Jobs.

Để loại bỏ triệt để sự nhầm lẫn giữa **màu thương hiệu Đỏ**, **trạng thái Lỗi (Error)** và **hành động Xóa/Hủy (Destructive)**, hệ thống bắt buộc tuân thủ 3 ranh giới phân tách sau:

1. **Đỏ Thương hiệu (`--rj-brand-core #C8161D` / `--rj-brand-electric #FF5C62`) — Dùng có kiềm chế**: Chỉ sử dụng cho CTA tích cực chính (`Ứng tuyển`, `Đăng nhập`, `Lưu cấu hình`), mục điều hướng đang chọn (`--rj-color-nav-active-*`), thanh nhấn `4px` ở `SectionTitle`, và vòng `:focus-visible`. **Nghiêm cấm** phủ mảng đỏ bão hòa diện rộng làm nền văn bản thân bài (`body prose`).
2. **Lỗi & Cảnh báo Nguy hiểm (`--rj-color-status-danger-*` — Vermilion lệch cam `#B42318` / `#FCA5A5`)**: Tách biệt sắc độ về phía đỏ-cam (Vermilion), luôn đi kèm **chỉ dẫn phi màu sắc bắt buộc**: `<Icon name="alert-circle" />`, nền tint nhạt (`#FEF3F2` Light / `rgba(180, 35, 24, 0.18)` Dark), đường viền trái `3px` trên `ErrorState` hoặc viền ô nhập lỗi, và tiền tố văn bản `"Lỗi:"` (WCAG 1.4.1).
3. **Hành động Hủy / Xóa (`--rj-color-destructive-*` — Burgundy `#881337` / `#FDA4AF`)**: Mặc định hiển thị dạng **nút viền mảnh / nền tint nhẹ (`.rj-btn-destructive`)** kèm icon hành động (`trash` / `x`), không dùng nút đặc `#C8161D` để tránh cạnh tranh thị giác với CTA tiến triển chính, và chuyển sang hộp thoại xác nhận khi xóa dữ liệu quan trọng.

**Direction A Brand Alignment Note (English Summary)**:  
Per approved Owner Decision `D1` (Direction A: **Rikkei Vivid Career**), Rikkei Jobs adopts corporate Rikkei Crimson (`--rj-brand-core #C8161D` Light / `--rj-brand-electric #FF5C62` Dark) as its primary brand color across primary CTAs, active navigation states, `SectionTitle` accent bars, and `:focus-visible` rings, while prohibiting large saturated red fills behind body text. Semantic errors use hue-shifted Vermilion (`#B42318` / `#FCA5A5`) paired with mandatory non-color cues (`alert-circle` icon, `3px` accent border, `"Lỗi:"` prefix), destructive actions use outline/subtle Burgundy (`#881337` / `#FDA4AF`), and positive figures (salary, match score) use Emerald (`#047857` / `#34D399`).

---

## 2. Anti-Paper & Anti-AI Design Philosophy

### 2.1. Tiêu chuẩn Chống "Giao diện Giấy" (Anti-Paper Standard)

Trước vòng `UIUX-REDESIGN`, giao diện cũ mắc 5 khiếm khuyết "giống tờ giấy": (1) hộp trắng đặt trên nền trắng/xám quá nhạt chỉ tách bằng viền `1px`, (2) nút hành động phụ dùng viền mảnh mờ nhạt thiếu phân cấp CTA chính, (3) thẻ việc làm chỉ toàn chữ thiếu avatar công ty và nhãn lương nổi bật, (4) trọng lượng chữ đồng đều không có nhịp tiêu đề mục, và (5) ép sidebar quản trị lên ứng viên tìm việc.

Direction A khắc phục bằng 5 quy tắc bắt buộc:

- **Tách bề mặt thật (`Delta L* >= 4.0`)**: Nền trang `#F0F2F5` (`#0A111E` Dark) tách rõ khỏi thẻ `#FFFFFF` (`#182338` Dark) kết hợp `--rj-shadow-1` mềm mại, không để thẻ trắng lẫn vào nền trắng.
- **Lồng hộp tối đa 2 cấp (`<= 2` Box Nesting Levels)**: Chỉ dùng `Canvas -> Card` hoặc `Canvas -> Card -> Inset Well` (`.rj-surface-card--inset`). Cấm lồng 3 lớp hộp có viền chồng lên nhau.
- **Một CTA chính rõ rệt mỗi màn hình / nhóm thẻ**: Nút chính dùng nền đặc `--rj-color-brand-primary`; nút phụ dùng `.rj-btn-secondary` hoặc `.rj-btn-quiet`.
- **Thẻ dữ liệu dễ quét (Scannable Cards)**: Mỗi thẻ việc làm/ứng viên kết hợp `CompanyAvatar` / `UserAvatar` monogram xác định, `SalaryChip` Emerald, `MatchScoreBadge`, chip kỹ năng khớp & kỹ năng còn thiếu (không ẩn `missingSkills` dù `score === 100`), và hạn nộp thật.
- **Đầy đủ 4 trạng thái bất đồng bộ**: Mọi danh sách đều dùng `ListSkeleton` (đồng bộ chiều cao), `EmptyState`, và `ErrorState` chuẩn.

### 2.2. Bảng Danh mục 8 Mẫu Cấm Tuyệt đối (Strict Prohibitions)

| Mã Cấm | Tên Mẫu Vi phạm | Biểu hiện Vi phạm (AI Slop / Paper UI) | Giải pháp Kỹ thuật Thay thế Bắt buộc |
|---|---|---|---|
| **P-AI-01** | **Emoji trong Giao diện & Tài liệu** | Dùng emoji (tên lửa, ngôi sao, ngọn lửa, cặp xách...) trong nhãn, button, placeholder, badge, error message hoặc tài liệu. | 100% biểu tượng dùng `<Icon name="..." />` trên lưới 24px, 2px stroke monoline. Tuyệt đối ZERO emoji. |
| **P-AI-02** | **Hero Gradient Tím - Xanh Rập khuôn** | Dùng `linear-gradient(to right, #6366f1, #3b82f6)` hoặc nền đỏ bão hòa diện rộng sau văn bản thân bài. | Nền canvas `#F0F2F5` / `#0A111E` kết hợp `--rj-story-panel-bg` nhẹ có kiểm soát trên auth panel và thẻ nội dung phẳng sạch. |
| **P-AI-03** | **Kính mờ & Bóng đổ Nặng nề** | Lạm dụng `backdrop-filter: blur(...)` trên thẻ nội dung hoặc `box-shadow: 0 20px 40px rgba(0,0,0,0.35)`. | Dùng tầng bề mặt phân bậc + bóng đổ tinh gọn `--rj-shadow-1..4` (tông `#182230`); `backdrop-filter` chỉ giới hạn ở thanh điều hướng sticky và overlay. |
| **P-AI-04** | **Hộp Giấy Phẳng Lồng 3 Lớp / 3 Cột Vô hồn** | Thẻ trắng viền mảnh `1px` trên nền quá nhạt, lồng 3 lớp hộp viền, hoặc 3 thẻ đối xứng giống nhau dưới hero căn giữa. | Phân tách bề mặt theo thang `Delta L*`, lồng hộp `<= 2` cấp, phân cấp thẻ theo nội dung thật (`TopNav` + lưới responsive hoặc Console 2 cột). |
| **P-AI-05** | **Typography Xén Dấu / Chữ Quá Nhỏ** | Dùng font mặc định thiếu tinh chỉnh tiếng Việt, chữ `< 12px`, `line-height < 1.5` trên thân văn bản, hoặc ô `overflow: hidden` thiếu đệm F1. | Bộ ba `Plus Jakarta Sans` + `Be Vietnam Pro` + `JetBrains Mono`; thân văn bản `line-height >= 1.5` (ngoại lệ duy nhất ô bảng dense desktop `1.25` + đệm F1 `padding-top: 3px; margin-top: -3px`), sàn chữ `>= 12px` (`max(..., 12px)`). |
| **P-AI-06** | **Icon Stock Thô / SVG Lệch Nét** | Nhập trực tiếp `lucide-react`, `@heroicons/react`, `react-icons` hoặc nhúng `<svg>` thô trong feature slice. | Duy nhất component `<Icon name=... />` (52 biểu tượng trong `frontend/src/shared/components/Icon.tsx`), lưới 24px, nét `2px` round. |
| **P-AI-07** | **Chuyển động Nảy / Chặn Thao tác** | Dùng `@keyframes bounce`, wiggle, fade-up dài dòng, hoặc animate `width`/`height`/`top`/`left`. | Lò xo `linear()` có kiểm soát (`snappy`, `stiff`, `gentle`), chỉ animate `transform`/`opacity`, tôn trọng `prefers-reduced-motion` (`100ms` cross-fade + `0.001ms`). |
| **P-AI-08** | **Dữ liệu Giả, Nút Chết & Rò rỉ Kỹ thuật** | Bịa số liệu (`98%`, `HOT`), bịa logo/mô tả công ty khi API không trả về, nút tim lưu tin không có API, hiển thị tên DTO hay `"Độ phù hợp"` ở Job Detail. | 100% dữ liệu từ API thật (`D3`/`D4`), `CompanyAvatar` monogram từ `companyName`, mục chưa làm gắn `"Sắp ra mắt"`, không có dead control. |

### 2.3. Ví dụ Đúng vs Sai (Right vs Wrong Examples)

| Hạng mục | Sai (Paper UI / AI Slop) | Đúng (Direction A — Rikkei Vivid Career) |
|---|---|---|
| **Vùng lọc bảng (`StaffApplicationsPage`)** | Dùng `align-items: end` trong CSS Grid nên khi ô `"Mã doanh nghiệp"` hiện dòng lỗi bên dưới, các ô nhập bên cạnh bị đẩy lệch hàng lên trên. | Dùng `.rj-filter-bar` với `align-items: start`, nhãn đồng bộ chiều cao, ô lỗi mở rộng xuống dưới mà không xô lệch control lân cận. |
| **Thẻ việc làm (`CandidateHomePage`)** | Hộp trắng phẳng không có avatar, mức lương viết chữ xám nhạt lẫn vào địa điểm, ẩn `missingSkills`. | `CompanyAvatar` monogram 2 ký tự xác định theo tên công ty, `SalaryChip` Emerald (`#047857` / `#34D399`), hiển thị đủ `matchingSkills` và `missingSkills` + `deadline`. |
| **Chi tiết việc làm (`JobDetailPanel`)** | Hiển thị badge `"Độ phù hợp 85%"` bịa từ frontend khi `JobDetail` DTO không có trường `score`, hoặc 1 cột rộng tràn màn hình. | Bố cục 2 cột (Main JD + Aside sticky hành động `"Ứng tuyển"`), tuyệt đối không bịa `"Độ phù hợp"`, chỉ dùng 8 trường dữ liệu thật của `JobDetail`. |
| **Khung điều hướng (`SharedAppLayout`)** | Ép ứng viên (`CANDIDATE`) dùng thanh sidebar trái của hệ thống quản trị; hoặc gộp nút đăng xuất/menu thành 3 hàng trên `375px`. | Public & `CANDIDATE` dùng `TopNav` 1 hàng trên desktop và `MobileBottomNav` + `MobileDrawer` dưới `1024px`; `HR`/`STAFF`/`MENTOR`/`ADMIN` dùng `ConsoleSidebar` (`17.5rem`). |
| **Lỗi vs Hành động Hủy** | Dùng cùng một màu đỏ `#C8161D` cho nút `"Ứng tuyển"`, lỗi form và nút `"Xóa"`. | CTA chính dùng `#C8161D` (`#FF5C62` Dark); lỗi dùng Vermilion `#B42318` (`#FCA5A5` Dark) + `<Icon name="alert-circle">` + `"Lỗi:"`; nút hủy/xóa dùng `.rj-btn-destructive` Burgundy `#881337` (`#FDA4AF` Dark) dạng outline/subtle. |

---

## 3. Three-Tier Design Token Architecture

### 3.1. Nguyên lý Phân tầng DTCG (W3C Design Tokens Community Group)

Mọi biến CSS trong `frontend/src/shared/styles/design-tokens.css` (tổng cộng **332 token `--rj-*` duy nhất**) được tổ chức theo 3 tầng:

```text
┌──────────────────────────────────────────────────────────────────────┐
│ TIER 1: PRIMITIVE TOKENS (Giá trị vật lý thô, bất biến)              │
│ --rj-primitive-brand-600: #c8161d;  --rj-primitive-neutral-100: ...  │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │ Tham chiếu (Aliasing)
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│ TIER 2: SEMANTIC TOKENS (Ý nghĩa nghiệp vụ & Theme Light / Dark)     │
│ --rj-color-brand-primary, --rj-color-positive-text, --rj-avatar-0-*  │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │ Áp dụng (Application)
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│ TIER 3: COMPONENT & DENSITY TOKENS (Kích thước & Mật độ theo vai trò)│
│ --rj-density-button-height, --rj-sidebar-width-expanded, --rj-text-* │
└──────────────────────────────────────────────────────────────────────┘
```

- **Quy tắc Check 9**: Nghiêm cấm khai báo màu thô (`#hex`, `rgb()`, `hsl()`, named color) ngoài `frontend/src/shared/styles/design-tokens.css` (ngoại lệ duy nhất cho `rgba(...)` trên dòng `box-shadow:`, `drop-shadow(`, `radial-gradient(`).
- **Hợp đồng E2E (`e2e/*round_b*`)**: `design-tokens.css` duy trì 3 tên biến hợp đồng `--rj-brand-core` (`#c8161d`), `--rj-brand-electric` (`#ff5c62` — literal 6-digit hex đạt `6.26:1 >= 4.5:1` trên `#0A111E`), và `--rj-error-core` (`#b42318`).
- **Tương thích ngược & Hợp nhất CSS**: `frontend/src/shared/styles/tokens.css` đã được hợp nhất hoàn toàn vào `design-tokens.css` (chỉ giữ tệp stub tương thích cho hợp đồng kiểm thử). Toàn bộ CSS được đóng gói qua `frontend/src/main.tsx` thành một bundle CSS duy nhất (`dist/assets/index-*.css`: `203,836 B` thô / `30.76 kB` Vite gzip / **`30,494 B` Node `zlib.gzipSync` level 9 `<= 30,720 B`** — `PASS`, còn dư `226 B`, sau khi dọn 18 lớp CSS chết và giữ nguyên toàn bộ quy tắc đang được render cùng `@keyframes rj-line-mask-reveal`; Entry JS `299,188 B` thô / `90.19 kB` Vite gzip / `89,130 B` level 9 `<= 105 kB`).

### 3.2. Tier 1: Primitive Tokens (Direction A Palette, Spacing, Radii, Shadows, Z-Index)

```css
:root {
  /* Technical Slate Neutrals */
  --rj-primitive-neutral-50:  #f9fafb; /* Field Inset Light (Delta L* = 1.78 vs Card) */
  --rj-primitive-neutral-100: #f0f2f5; /* Calibrated Canvas Light (Delta L* = 4.58 vs Card) */
  --rj-primitive-neutral-150: #e6e9ee; /* Hero / Story Panel Light (Delta L* = 7.75 vs Card) */
  --rj-primitive-neutral-200: #d1d5db; /* Subtle Divider & Track Light */
  --rj-primitive-neutral-300: #d1d5db; /* Card Border & Layout Divider Light */
  --rj-primitive-neutral-400: #94a3b8; /* Radar Grid & Subtle Boundary */
  --rj-primitive-neutral-500: #64748b; /* Interactive Form Border Light (4.76:1 Card, 4.55:1 Input) */
  --rj-primitive-neutral-600: #525e6b; /* Muted Text Light (6.62:1 Card, 5.90:1 Canvas) */
  --rj-primitive-neutral-700: #374151; /* Secondary Text Light (10.31:1 Card) */
  --rj-primitive-neutral-800: #182338; /* Card Surface Dark */
  --rj-primitive-neutral-900: #182230; /* Primary Text Light Deep Slate (16.03:1 Card) */
  --rj-primitive-neutral-950: #0a111e; /* Canvas Base Dark Deep Obsidian */
  --rj-primitive-white:       #ffffff;

  /* Brand Primary: Rikkei Crimson Red */
  --rj-primitive-brand-50:             rgba(200, 22, 29, 0.08);
  --rj-primitive-brand-100:            #feecef;
  --rj-primitive-brand-200:            #f9c6ce;
  --rj-primitive-brand-500:            #e11d25;
  --rj-primitive-brand-600:            #c8161d; /* Core Crimson (5.85:1 on #FFFFFF) */
  --rj-primitive-brand-700:            #a81117; /* Hover Crimson (7.62:1 with #FFFFFF) */
  --rj-primitive-brand-800:            #8c0d12; /* Active / Tint Ink (9.63:1 on #FFFFFF) */
  --rj-primitive-brand-electric:       #ff5c62; /* Dark Primary (6.26:1 on #0A111E) */
  --rj-primitive-brand-electric-hover: #ff7d82; /* Dark Hover (7.65:1 with #0A111E) */

  /* Brand Interface Contract Aliases */
  --rj-brand-core:           #c8161d;
  --rj-brand-deep:           #a81117;
  --rj-brand-electric:       #ff5c62;
  --rj-brand-electric-hover: #ff7d82;
  --rj-color-brand-electric: var(--rj-brand-electric);
  --rj-brand-mark:           #c8161d;
  --rj-brand-mark-red:       #c8161d;
  --rj-brand-mark-contrast:  #ffffff;
  --rj-brand-mark-bars:      #ffffff;

  /* Accent: Positive Emerald (Salary & Match Score) */
  --rj-primitive-accent-50:  #ecfdf5;
  --rj-primitive-accent-100: #a7f3d0;
  --rj-primitive-accent-500: #34d399; /* Dark Mode Emerald */
  --rj-primitive-accent-600: #047857; /* Light Mode Emerald (5.48:1 on #FFFFFF) */
  --rj-primitive-accent-700: #065f46;

  /* Error / Danger: Vermilion (Hue-shifted from Brand Red) */
  --rj-primitive-danger-50:        #fef3f2;
  --rj-primitive-danger-100:       #fee4e2;
  --rj-primitive-danger-200:       #fecdca;
  --rj-primitive-danger-600:       #d92d20;
  --rj-primitive-danger-700:       #b42318; /* Core Error (6.57:1 Card, 6.05:1 #FEF3F2) */
  --rj-primitive-danger-800:       #912018;
  --rj-primitive-danger-light:     #fca5a5; /* Dark Error (9.15:1 on #2D1216) */
  --rj-primitive-danger-950:       #2d1216;
  --rj-primitive-danger-bg:        #fef3f2;
  --rj-primitive-danger-text:      #b42318;
  --rj-primitive-danger-border:    #fecdca;
  --rj-primitive-danger-dark-text: #fca5a5;
  --rj-error-core:                 #b42318;

  /* Success (Emerald), Warning (Amber), Info (Blue) */
  --rj-primitive-success-50:        #ecfdf5;
  --rj-primitive-success-200:       #a7f3d0;
  --rj-primitive-success-600:       #059669;
  --rj-primitive-success-700:       #047857;
  --rj-primitive-success-light:     #34d399;
  --rj-primitive-success-950:       #0b2920;
  --rj-primitive-success-bg:        #ecfdf5;
  --rj-primitive-success-text:      #047857;
  --rj-primitive-success-border:    #a7f3d0;
  --rj-primitive-success-dark-text: #34d399;

  --rj-primitive-warning-50:        #fffbeb;
  --rj-primitive-warning-200:       #fde68a;
  --rj-primitive-warning-600:       #b45309;
  --rj-primitive-warning-700:       #92400e;
  --rj-primitive-warning-light:     #fbbf24;
  --rj-primitive-warning-950:       #2b1f0b;
  --rj-primitive-warning-bg:        #fffbeb;
  --rj-primitive-warning-text:      #92400e;
  --rj-primitive-warning-border:    #fde68a;
  --rj-primitive-warning-dark-text: #fbbf24;

  --rj-primitive-info-50:           #eff6ff;
  --rj-primitive-info-200:          #bfdbfe;
  --rj-primitive-info-600:          #2563eb;
  --rj-primitive-info-700:          #1d4ed8;
  --rj-primitive-info-light:        #60a5fa;
  --rj-primitive-info-950:          #10223d;
  --rj-primitive-info-bg:           #eff6ff;
  --rj-primitive-info-text:         #1d4ed8;
  --rj-primitive-info-border:       #bfdbfe;
  --rj-primitive-info-dark-text:    #60a5fa;

  /* Spacing Scale (4px base in rem) */
  --rj-primitive-space-0:  0px;
  --rj-primitive-space-1:  0.25rem;
  --rj-primitive-space-2:  0.5rem;
  --rj-primitive-space-3:  0.75rem;
  --rj-primitive-space-4:  1rem;
  --rj-primitive-space-5:  1.25rem;
  --rj-primitive-space-6:  1.5rem;
  --rj-primitive-space-8:  2rem;
  --rj-primitive-space-10: 2.5rem;
  --rj-primitive-space-12: 3rem;
  --rj-primitive-space-16: 4rem;

  /* Radii & Shadows (Slate-aligned #182230) */
  --rj-radius-sm:   0.25rem;
  --rj-radius-md:   0.375rem;
  --rj-radius-lg:   0.5rem;
  --rj-radius-card: 0.625rem;
  --rj-radius-xl:   0.75rem;
  --rj-radius-2xl:  1rem;
  --rj-radius-full: 9999px;

  --rj-shadow-0: none;
  --rj-shadow-1: 0 2px 6px rgba(24, 34, 48, 0.05), 0 1px 2px rgba(24, 34, 48, 0.04);
  --rj-shadow-2: 0 6px 16px -4px rgba(24, 34, 48, 0.08), 0 2px 4px -2px rgba(24, 34, 48, 0.04);
  --rj-shadow-3: 0 12px 24px -4px rgba(24, 34, 48, 0.11), 0 4px 8px -2px rgba(24, 34, 48, 0.05);
  --rj-shadow-4: 0 20px 32px -6px rgba(24, 34, 48, 0.15), 0 8px 12px -4px rgba(24, 34, 48, 0.06);

  /* Z-Index Hierarchy (Strict Ascending Overlay Scale) */
  --rj-primitive-z-hide:     -1;
  --rj-primitive-z-base:     0;
  --rj-primitive-z-dropdown: 1000;
  --rj-primitive-z-sticky:   1100;
  --rj-primitive-z-fixed:    1200;
  --rj-primitive-z-backdrop: 1300;
  --rj-primitive-z-modal:    1400;
  --rj-primitive-z-popover:  1500;
  --rj-primitive-z-toast:    1600;

  --rj-z-dropdown:        var(--rj-primitive-z-dropdown); /* 1000 */
  --rj-z-sticky:          var(--rj-primitive-z-sticky);   /* 1100 */
  --rj-z-drawer-backdrop: var(--rj-primitive-z-fixed);    /* 1200 */
  --rj-z-drawer:          1250;                           /* 1250 */
  --rj-z-modal-backdrop:  var(--rj-primitive-z-backdrop); /* 1300 */
  --rj-z-modal:           var(--rj-primitive-z-modal);    /* 1400 */
  --rj-z-popover:         var(--rj-primitive-z-popover);  /* 1500 */
  --rj-z-toast:           var(--rj-primitive-z-toast);    /* 1600 */
  --rj-z-skip-link:       1601;                           /* 1601 */
}
```

Thang Z-Index ngữ nghĩa `--rj-z-*` được khóa theo thứ tự tăng dần nghiêm ngặt (`dropdown < sticky < drawer-backdrop < drawer < modal-backdrop < modal < popover < toast < skip-link`), bảo đảm `<Select />` portal (`--rj-z-popover: 1500`) luôn nổi trên modal (`--rj-z-modal: 1400`) và modal luôn nổi trên thanh điều hướng sticky (`--rj-z-sticky: 1100`) và `MobileDrawer` (`--rj-z-drawer: 1250`).

### 3.3. Tier 2: Semantic Tokens (Light & Dark Mode)

```css
/* =====================================================================
   LIGHT MODE SEMANTIC THEME (:root, [data-theme="light"])
   ===================================================================== */
:root {
  --rj-color-surface-page:     var(--rj-primitive-neutral-100); /* #F0F2F5 */
  --rj-color-canvas:           var(--rj-color-surface-page);
  --rj-color-surface-panel:    var(--rj-primitive-neutral-150); /* #E6E9EE */
  --rj-color-surface-card:     #ffffff;
  --rj-color-surface-input:    var(--rj-primitive-neutral-50);  /* #F9FAFB */
  --rj-color-surface-elevated: #ffffff;
  --rj-color-surface-subtle:   var(--rj-primitive-neutral-150);
  --rj-color-surface-disabled: var(--rj-primitive-neutral-100);
  --rj-color-surface-overlay:  rgba(24, 34, 48, 0.52);
  --rj-color-surface-sticky:   rgba(255, 255, 255, 0.94);

  --rj-color-text-primary:     var(--rj-primitive-neutral-900); /* #182230 */
  --rj-color-text-secondary:   var(--rj-primitive-neutral-700); /* #374151 */
  --rj-color-text-muted:       var(--rj-primitive-neutral-600); /* #525E6B */
  --rj-color-text-disabled:    var(--rj-primitive-neutral-500); /* #64748B */
  --rj-color-text-inverse:     #ffffff;

  --rj-color-border-subtle:      var(--rj-primitive-neutral-300); /* #D1D5DB */
  --rj-color-border-hairline:    #e5e7eb;
  --rj-color-border-interactive: var(--rj-primitive-neutral-500); /* #64748B */
  --rj-color-border-hover:       var(--rj-primitive-neutral-700); /* #374151 */
  --rj-color-border-elevated:    var(--rj-color-border-interactive);

  --rj-color-focus-ring:  #c8161d;
  --rj-color-focus-halo:  rgba(200, 22, 29, 0.18);
  --rj-color-danger-halo: rgba(180, 35, 24, 0.16);

  --rj-color-brand-primary:       var(--rj-primitive-brand-600); /* #C8161D */
  --rj-color-brand-primary-hover: var(--rj-primitive-brand-700); /* #A81117 */
  --rj-color-brand-surface:       var(--rj-primitive-brand-50);
  --rj-color-brand-tint-subtle:   rgba(200, 22, 29, 0.06);
  --rj-color-brand-tint-hover:    rgba(200, 22, 29, 0.11);
  --rj-color-story-glow:          rgba(200, 22, 29, 0.06);

  --rj-color-accent:       var(--rj-primitive-accent-600); /* #047857 */
  --rj-color-accent-hover: var(--rj-primitive-accent-700); /* #065F46 */

  /* Positive Metrics (Salary, Match Score & Stepper Progress - Emerald) */
  --rj-color-positive-bg:     #ecfdf5;
  --rj-color-positive-text:   #047857;
  --rj-color-positive-border: #a7f3d0;
  --rj-color-positive-fill:   #047857;
  --rj-color-track-bg:        #e5e7eb;
  --rj-hero-bg:               linear-gradient(135deg, #991116 0%, #c8161d 58%, #e02424 100%);
  --rj-hero-surface-glass:    rgba(255, 255, 255, 0.14);
  --rj-hero-surface-glass-border: rgba(255, 255, 255, 0.28);
  --rj-hero-card-bg:          #101829;
  --rj-hero-card-text:        #f8fafc;
  --rj-hero-card-muted:       #cbd5e1;

  /* Dark Obsidian Auth Showcase (consistent high-contrast dark surface in both themes) */
  --rj-obsidian-bg:                 linear-gradient(155deg, #0a111e 0%, #182338 65%, #33141c 100%);
  --rj-obsidian-surface:            rgba(16, 24, 41, 0.78);
  --rj-obsidian-surface-solid:      #101829;
  --rj-obsidian-border:             #26334d;
  --rj-obsidian-border-interactive: #64748b;
  --rj-obsidian-text:               #f1f5f9;
  --rj-obsidian-heading:            #ffffff;
  --rj-obsidian-secondary:          #cbd5e1;
  --rj-obsidian-muted:              #94a3b8;
  --rj-obsidian-divider:            rgba(148, 163, 184, 0.2);
  --rj-obsidian-badge-bg:           #33141c;
  --rj-obsidian-badge-text:         #ff7d82;
  --rj-obsidian-badge-border:       #6b2231;
  --rj-obsidian-accent:             #ff5c62;
  --rj-obsidian-radar-grid:         #314260;
  --rj-obsidian-focus-halo:         rgba(255, 92, 98, 0.28);

  /* Destructive Action (Burgundy - Outline/Subtle Default) */
  --rj-color-destructive-bg:            #fff1f2;
  --rj-color-destructive-hover-bg:      #ffe4e6;
  --rj-color-destructive-text:          #881337;
  --rj-color-destructive-border:        #881337;
  --rj-color-destructive-subtle-border: #fecdd3;

  /* Semantic Status & Brand Badge / Nav Active */
  --rj-color-status-success-bg:     var(--rj-primitive-success-bg);
  --rj-color-status-success-text:   var(--rj-primitive-success-text);
  --rj-color-status-success-border: var(--rj-primitive-success-border);
  --rj-color-status-warning-bg:     var(--rj-primitive-warning-bg);
  --rj-color-status-warning-text:   var(--rj-primitive-warning-text);
  --rj-color-status-warning-border: var(--rj-primitive-warning-border);
  --rj-color-status-danger-bg:      var(--rj-primitive-danger-bg);
  --rj-color-status-danger-text:    var(--rj-primitive-danger-text);
  --rj-color-status-danger-border:  var(--rj-primitive-danger-border);
  --rj-color-status-info-bg:        var(--rj-primitive-info-bg);
  --rj-color-status-info-text:      var(--rj-primitive-info-text);
  --rj-color-status-info-border:    var(--rj-primitive-info-border);

  --rj-color-badge-brand-bg:     #feecef;
  --rj-color-badge-brand-text:   #8c0d12;
  --rj-color-badge-brand-border: #f9c6ce;
  --rj-color-nav-active-bg:      var(--rj-color-badge-brand-bg);
  --rj-color-nav-active-text:    var(--rj-color-badge-brand-text);

  /* Deterministic Avatar Palette (6 Accessible Pairs: --rj-avatar-0-bg through --rj-avatar-5-border) */
  --rj-avatar-0-bg: #feecef; --rj-avatar-0-text: #8c0d12; --rj-avatar-0-border: #f9c6ce;
  --rj-avatar-1-bg: #ecfdf5; --rj-avatar-1-text: #065f46; --rj-avatar-1-border: #a7f3d0;
  --rj-avatar-2-bg: #eff6ff; --rj-avatar-2-text: #1e40af; --rj-avatar-2-border: #bfdbfe;
  --rj-avatar-3-bg: #fffbeb; --rj-avatar-3-text: #92400e; --rj-avatar-3-border: #fde68a;
  --rj-avatar-4-bg: #f5f3ff; --rj-avatar-4-text: #5b21b6; --rj-avatar-4-border: #ddd6fe;
  --rj-avatar-5-bg: #f0fdfa; --rj-avatar-5-text: #115e59; --rj-avatar-5-border: #99f6e4;

  /* Role Badges (0.09 alpha keeps >= 4.5:1 on both #FFFFFF and #F0F2F5) */
  --rj-color-role-candidate-bg: rgba(3, 105, 161, 0.09);   --rj-color-role-candidate-text: #0369a1; --rj-color-role-candidate-border: rgba(3, 105, 161, 0.22);
  --rj-color-role-hr-bg:        rgba(4, 120, 87, 0.09);    --rj-color-role-hr-text:        #065f46; --rj-color-role-hr-border:        rgba(4, 120, 87, 0.22);
  --rj-color-role-mentor-bg:    rgba(126, 34, 206, 0.09);  --rj-color-role-mentor-text:    #7e22ce; --rj-color-role-mentor-border:    rgba(126, 34, 206, 0.22);
  --rj-color-role-staff-bg:     rgba(180, 83, 9, 0.09);    --rj-color-role-staff-text:     #92400e; --rj-color-role-staff-border:     rgba(180, 83, 9, 0.22);
  --rj-color-role-admin-bg:     rgba(136, 19, 55, 0.09);   --rj-color-role-admin-text:     #881337; --rj-color-role-admin-border:     rgba(136, 19, 55, 0.22);

  /* Sidebar Item Base Tokens */
  --rj-color-sidebar-item-bg:          transparent;
  --rj-color-sidebar-item-icon:        var(--rj-color-text-secondary);
  --rj-color-sidebar-item-active-text: var(--rj-color-badge-brand-text);
}

/* =====================================================================
   DARK MODE SEMANTIC THEME ([data-theme="dark"] & OS dark fallback)
   ===================================================================== */
[data-theme='dark'] {
  --rj-color-surface-page:     #0a111e;
  --rj-color-surface-panel:    #101829; /* Calibrated so BrandMark #C8161D reaches 3.03:1 */
  --rj-color-surface-card:     #182338;
  --rj-color-surface-input:    #0e1626;
  --rj-color-surface-elevated: #212e47;
  --rj-color-surface-subtle:   #101829;
  --rj-color-surface-disabled: #101829;
  --rj-color-surface-overlay:  rgba(10, 17, 30, 0.85);
  --rj-color-surface-sticky:   rgba(16, 24, 41, 0.94);

  --rj-color-text-primary:     #f1f5f9;
  --rj-color-text-secondary:   #cbd5e1;
  --rj-color-text-muted:       #94a3b8;
  --rj-color-text-disabled:    #879bb0;
  --rj-color-text-inverse:     #0a111e;

  --rj-color-border-subtle:      #26334d;
  --rj-color-border-hairline:    #26334d;
  --rj-color-border-interactive: #64748b;
  --rj-color-border-hover:       #cbd5e1;
  --rj-color-border-elevated:    #94a3b8;

  --rj-color-focus-ring:          #ff5c62;
  --rj-color-focus-halo:          rgba(255, 92, 98, 0.28);
  --rj-color-danger-halo:         rgba(252, 165, 165, 0.24);
  --rj-color-brand-primary:       var(--rj-primitive-brand-electric);
  --rj-color-brand-primary-hover: var(--rj-primitive-brand-electric-hover);
  --rj-color-brand-surface:       rgba(255, 92, 98, 0.15);
  --rj-color-brand-tint-subtle:   rgba(255, 92, 98, 0.12);
  --rj-color-brand-tint-hover:    rgba(255, 92, 98, 0.2);

  --rj-color-accent:              var(--rj-primitive-accent-500);
  --rj-color-accent-hover:        #6ee7b7;
  --rj-color-positive-bg:         rgba(52, 211, 153, 0.14);
  --rj-color-positive-text:       #34d399;
  --rj-color-positive-border:     rgba(52, 211, 153, 0.3);
  --rj-color-positive-fill:       #34d399;
  --rj-color-track-bg:            #26334d;
  --rj-hero-bg:                   linear-gradient(135deg, #4b0b12 0%, #7a111a 60%, #991116 100%);

  --rj-color-destructive-bg:            rgba(253, 164, 175, 0.12);
  --rj-color-destructive-hover-bg:      rgba(253, 164, 175, 0.22);
  --rj-color-destructive-text:          #fda4af;
  --rj-color-destructive-border:        rgba(253, 164, 175, 0.55);
  --rj-color-destructive-subtle-border: rgba(253, 164, 175, 0.3);

  --rj-color-badge-brand-bg:                  #33141c;
  --rj-color-badge-brand-text:                #ff7d82;
  --rj-color-badge-brand-border:              #6b2231;
  --rj-color-select-option-hover-bg:          #273654;
  --rj-color-select-option-active-bg:         #2f4164;
  --rj-color-select-option-selected-hover-text: #ffa8ac;
  --rj-color-sidebar-toggle-hover-bg:         #273654;
  --rj-color-radar-grid:                      #314260;
}
```

### 3.4. Tier 3: Component & Shell Tokens

Toàn bộ thành phần dùng chung (`frontend/src/shared/styles/components.css`, `Select.css`, cùng tệp stub tương thích `unsavedChangesDialog.css` đã hợp nhất vào `components.css`) chỉ tiêu thụ Tier 2 & Tier 3 tokens và được gộp vào một bundle CSS duy nhất (`dist/assets/index-*.css`, `203,836 B` thô / `30.76 kB` Vite gzip / **`30,494 B` Node `zlib.gzipSync` level 9 `<= 30,720 B`**, còn dư `226 B`; Entry JS `299,188 B` thô / `90.19 kB` Vite gzip / `89,130 B` level 9 `<= 105 kB`):

- **Density & Interactive Dimensions**: `--rj-density-input-height` (`2.75rem` / `2.428571rem` dense), `--rj-density-button-height` (`2.75rem` / `2.428571rem` dense), `--rj-density-card-padding` (`1.5rem` / `1rem` dense), `--rj-line-height-base` (`1.5`), `--rj-density-table-cell-py` (`0.428571rem`), `--rj-density-table-cell-px` (`0.857143rem`), `--rj-density-table-row-height` (`2.642857rem`), `--rj-density-body-text` (`0.928571rem`).
- **Text Floor Tokens**: `--rj-text-xs`, `--rj-text-meta-sm`, `--rj-text-code`, `--rj-text-meta-md`, `--rj-text-meta-lg` (mọi token đều bọc `max(..., 12px)`).
- **Shell Geometry**: `--rj-header-height: 3.5rem`, `--rj-bottom-nav-height: 3.5rem`, `--rj-sidebar-width-expanded: 17.5rem`, `--rj-sidebar-width-collapsed: 4.5rem`, `--rj-sidebar-drawer-width: 17.5rem`, `--rj-sidebar-active-indicator-width: 3px`.

### 3.5. Elevation Shadows & Slate Rationale (Hệ thống Bóng đổ & Nền Slate)

Toàn bộ thang bóng đổ `--rj-shadow-0..4` dùng tông **Slate đậm `rgba(24, 34, 48, ...)`** đồng bộ với `--rj-primitive-neutral-900: #182230`:

- **Light Mode**: `--rj-shadow-1` (`0 2px 6px rgba(24, 34, 48, 0.05), 0 1px 2px rgba(24, 34, 48, 0.04)`) nâng nhẹ thẻ `#FFFFFF` trên nền `#F0F2F5` mà không mờ đục; `--rj-shadow-2` cho `.rj-surface-card--interactive:hover` và `.rj-surface-card--elevated`; `--rj-shadow-3` cho Select listbox / Toast; `--rj-shadow-4` cho Modal / Drawer.
- **Dark Mode**: Giảm phụ thuộc vào bóng đổ và ưu tiên **Tonal Surface Stepping** (`#0A111E` -> `#101829` -> `#182338` -> `#212E47`) kèm viền hairline `--rj-color-border-subtle: #26334D`.

---

## 4. Color Palette & Mathematically Computed Contrast (WCAG 2.2 AA)

### 4.1. Cơ sở Toán học & Công thức Tính toán WCAG 2.2 sRGB

Độ tương phản quang học giữa hai màu sắc trong không gian sRGB được tính toán nghiêm ngặt theo W3C WCAG 2.2:

1. **Gamma Expansion**: Với mỗi kênh 8-bit $c = C_{\text{8bit}} / 255$, $C_{\text{linear}} = c / 12.92$ khi $c \le 0.04045$, ngược lại $((c + 0.055)/1.055)^{2.4}$.
2. **Relative Luminance**: $L = 0.2126 R_{\text{linear}} + 0.7152 G_{\text{linear}} + 0.0722 B_{\text{linear}}$.
3. **Contrast Ratio**: $CR = (L_1 + 0.05) / (L_2 + 0.05)$ với $L_1 = \max(L_a, L_b)$, $L_2 = \min(L_a, L_b)$.
4. **Ngưỡng Chuẩn WCAG 2.2 AA**: Văn bản thường $\ge 4.5:1$; Văn bản lớn và Thành phần giao diện / viền / focus ring (SC 1.4.11) $\ge 3.0:1$.

### 4.2. Ma trận Chứng minh Tương phản Toán học — Light Mode (Zero Emoji)

Toàn bộ 77 cặp màu thực tế trong hệ thống Direction A ("Rikkei Vivid Career") ở chế độ Sáng (Light Mode) được kiểm chứng bằng `scripts/compute-contrast.mjs`:

| STT | Thành phần Giao diện (Role) | Token Màu Chữ / FG | Hex FG | Token Màu Nền / BG | Hex BG | $L_{\text{FG}}$ | $L_{\text{BG}}$ | Tỷ lệ $CR$ | Ngưỡng Chuẩn | APCA $L_c$ | Kết luận |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Văn bản chính trên Thẻ Card | `--rj-primitive-neutral-900` | `#182230` | `--rj-color-surface-card` | `#FFFFFF` | 0.0155 | 1.0000 | **16.03:1** | $\ge 4.5:1$ | +103.0 | PASS (AAA) |
| 2 | Văn bản chính trên Nền Canvas | `--rj-primitive-neutral-900` | `#182230` | `--rj-primitive-neutral-100` | `#F0F2F5` | 0.0155 | 0.8862 | **14.29:1** | $\ge 4.5:1$ | +95.1 | PASS (AAA) |
| 3 | Văn bản chính trên Bảng Hero Panel | `--rj-primitive-neutral-900` | `#182230` | `--rj-primitive-neutral-150` | `#E6E9EE` | 0.0155 | 0.8127 | **13.17:1** | $\ge 4.5:1$ | +89.8 | PASS (AAA) |
| 4 | Văn bản chính trên Vùng Nhập Field Inset | `--rj-primitive-neutral-900` | `#182230` | `--rj-primitive-neutral-50` | `#F9FAFB` | 0.0155 | 0.9548 | **15.34:1** | $\ge 4.5:1$ | +99.9 | PASS (AAA) |
| 5 | Văn bản phụ trên Thẻ Card | `--rj-primitive-neutral-700` | `#374151` | `--rj-color-surface-card` | `#FFFFFF` | 0.0519 | 1.0000 | **10.31:1** | $\ge 4.5:1$ | +93.9 | PASS (AAA) |
| 6 | Văn bản phụ trên Nền Canvas | `--rj-primitive-neutral-700` | `#374151` | `--rj-primitive-neutral-100` | `#F0F2F5` | 0.0519 | 0.8862 | **9.19:1** | $\ge 4.5:1$ | +86.1 | PASS (AAA) |
| 7 | Văn bản phụ trên Bảng Hero Panel | `--rj-primitive-neutral-700` | `#374151` | `--rj-primitive-neutral-150` | `#E6E9EE` | 0.0519 | 0.8127 | **8.47:1** | $\ge 4.5:1$ | +80.8 | PASS (AAA) |
| 8 | Văn bản phụ trên Vùng Nhập Field Inset | `--rj-primitive-neutral-700` | `#374151` | `--rj-primitive-neutral-50` | `#F9FAFB` | 0.0519 | 0.9548 | **9.86:1** | $\ge 4.5:1$ | +90.9 | PASS (AAA) |
| 9 | Chữ ghi chú mờ trên Thẻ Card | `--rj-primitive-neutral-600` | `#525E6B` | `--rj-color-surface-card` | `#FFFFFF` | 0.1086 | 1.0000 | **6.62:1** | $\ge 4.5:1$ | +82.7 | PASS (AA) |
| 10 | Chữ ghi chú mờ trên Nền Canvas | `--rj-primitive-neutral-600` | `#525E6B` | `--rj-primitive-neutral-100` | `#F0F2F5` | 0.1086 | 0.8862 | **5.90:1** | $\ge 4.5:1$ | +74.9 | PASS (AA) |
| 11 | Chữ ghi chú mờ trên Bảng Hero Panel | `--rj-primitive-neutral-600` | `#525E6B` | `--rj-primitive-neutral-150` | `#E6E9EE` | 0.1086 | 0.8127 | **5.44:1** | $\ge 4.5:1$ | +69.6 | PASS (AA) |
| 12 | Chữ ghi chú mờ trên Vùng Nhập Field Inset | `--rj-primitive-neutral-600` | `#525E6B` | `--rj-primitive-neutral-50` | `#F9FAFB` | 0.1086 | 0.9548 | **6.33:1** | $\ge 4.5:1$ | +79.7 | PASS (AA) |
| 13 | Chữ Nút Chính trên Nền Brand Core | `--rj-color-text-inverse` | `#FFFFFF` | `--rj-brand-core` | `#C8161D` | 1.0000 | 0.1294 | **5.85:1** | $\ge 4.5:1$ | -82.4 | PASS (AA) |
| 14 | Chữ Nút Hover trên Nền Brand Deep | `--rj-color-text-inverse` | `#FFFFFF` | `--rj-brand-deep` | `#A81117` | 1.0000 | 0.0879 | **7.62:1** | $\ge 4.5:1$ | -89.3 | PASS (AAA) |
| 15 | Chữ Nút Active trên Nền Brand 800 | `--rj-color-text-inverse` | `#FFFFFF` | `--rj-primitive-brand-800` | `#8C0D12` | 1.0000 | 0.0591 | **9.63:1** | $\ge 4.5:1$ | -94.8 | PASS (AAA) |
| 16 | Link Hành động trên Thẻ Card | `--rj-brand-core` | `#C8161D` | `--rj-color-surface-card` | `#FFFFFF` | 0.1294 | 1.0000 | **5.85:1** | $\ge 4.5:1$ | +77.1 | PASS (AA) |
| 17 | Link Hành động trên Nền Canvas | `--rj-brand-core` | `#C8161D` | `--rj-primitive-neutral-100` | `#F0F2F5` | 0.1294 | 0.8862 | **5.22:1** | $\ge 4.5:1$ | +69.2 | PASS (AA) |
| 18 | Chữ Nút Phụ trên Thẻ Card | `--rj-color-text-primary` | `#182230` | `--rj-color-surface-card` | `#FFFFFF` | 0.0155 | 1.0000 | **16.03:1** | $\ge 4.5:1$ | +103.0 | PASS (AAA) |
| 19 | Vòng Focus Ring trên Thẻ Card | `--rj-color-focus-ring` | `#C8161D` | `--rj-color-surface-card` | `#FFFFFF` | 0.1294 | 1.0000 | **5.85:1** | $\ge 3.0:1$ | +77.1 | PASS (UI) |
| 20 | Vòng Focus Ring trên Nền Canvas | `--rj-color-focus-ring` | `#C8161D` | `--rj-primitive-neutral-100` | `#F0F2F5` | 0.1294 | 0.8862 | **5.22:1** | $\ge 3.0:1$ | +69.2 | PASS (UI) |
| 21 | Vòng Focus Ring trên Field Inset | `--rj-color-focus-ring` | `#C8161D` | `--rj-primitive-neutral-50` | `#F9FAFB` | 0.1294 | 0.9548 | **5.60:1** | $\ge 3.0:1$ | +74.0 | PASS (UI) |
| 22 | Chữ Tab Đang Chọn trên Thẻ Card | `--rj-brand-core` | `#C8161D` | `--rj-color-surface-card` | `#FFFFFF` | 0.1294 | 1.0000 | **5.85:1** | $\ge 4.5:1$ | +77.1 | PASS (AA) |
| 23 | Chữ Tab Không Chọn trên Hero Panel | `--rj-primitive-neutral-700` | `#374151` | `--rj-primitive-neutral-150` | `#E6E9EE` | 0.0519 | 0.8127 | **8.47:1** | $\ge 4.5:1$ | +80.8 | PASS (AAA) |
| 24 | Đường Đồ Thị Radar trên Hero Panel | `--rj-color-brand-primary` | `#C8161D` | `--rj-primitive-neutral-150` | `#E6E9EE` | 0.1294 | 0.8127 | **4.81:1** | $\ge 3.0:1$ | +63.9 | PASS (UI) |
| 25 | Nhãn Kỹ Năng Radar trên Hero Panel | `--rj-primitive-neutral-900` | `#182230` | `--rj-primitive-neutral-150` | `#E6E9EE` | 0.0155 | 0.8127 | **13.17:1** | $\ge 4.5:1$ | +89.8 | PASS (AAA) |
| 26 | Vạch Trắng trên Nền Brand Mark Đỏ | `--rj-brand-mark-bars` | `#FFFFFF` | `--rj-brand-mark` | `#C8161D` | 1.0000 | 0.1294 | **5.85:1** | $\ge 4.5:1$ | -82.4 | PASS (AA) |
| 27 | Brand Mark Đỏ trên Nền Canvas | `--rj-brand-mark` | `#C8161D` | `--rj-primitive-neutral-100` | `#F0F2F5` | 0.1294 | 0.8862 | **5.22:1** | $\ge 3.0:1$ | +69.2 | PASS (UI) |
| 28 | Brand Mark Đỏ trên Bảng Hero Panel | `--rj-brand-mark` | `#C8161D` | `--rj-primitive-neutral-150` | `#E6E9EE` | 0.1294 | 0.8127 | **4.81:1** | $\ge 3.0:1$ | +63.9 | PASS (UI) |
| 29 | Brand Mark Đỏ trên Thẻ Card | `--rj-brand-mark` | `#C8161D` | `--rj-color-surface-card` | `#FFFFFF` | 0.1294 | 1.0000 | **5.85:1** | $\ge 4.5:1$ | +77.1 | PASS (AA) |
| 30 | Viền Khung Input trên Thẻ Card | `--rj-primitive-neutral-500` | `#64748B` | `--rj-color-surface-card` | `#FFFFFF` | 0.1706 | 1.0000 | **4.76:1** | $\ge 3.0:1$ | +73.0 | PASS (UI) |
| 31 | Viền Khung Input trên Field Inset | `--rj-primitive-neutral-500` | `#64748B` | `--rj-primitive-neutral-50` | `#F9FAFB` | 0.1706 | 0.9548 | **4.55:1** | $\ge 3.0:1$ | +70.0 | PASS (UI) |
| 32 | Chữ Báo Lỗi Vermilion trên Nền Alert | `--rj-color-status-danger-text` | `#B42318` | `--rj-color-status-danger-bg` | `#FEF3F2` | 0.1097 | 0.9158 | **6.05:1** | $\ge 4.5:1$ | +75.1 | PASS (AA) |
| 33 | Chữ Báo Lỗi Vermilion trên Thẻ Card | `--rj-color-status-danger-text` | `#B42318` | `--rj-color-surface-card` | `#FFFFFF` | 0.1097 | 1.0000 | **6.57:1** | $\ge 4.5:1$ | +80.9 | PASS (AA) |
| 34 | Chữ Thành Công Emerald trên Nền Alert | `--rj-color-status-success-text` | `#047857` | `--rj-color-status-success-bg` | `#ECFDF5` | 0.1415 | 0.9468 | **5.21:1** | $\ge 4.5:1$ | +73.2 | PASS (AA) |
| 35 | Chữ Cảnh Báo Amber trên Nền Alert | `--rj-color-status-warning-text` | `#92400E` | `--rj-color-status-warning-bg` | `#FFFBEB` | 0.0981 | 0.9625 | **6.84:1** | $\ge 4.5:1$ | +81.4 | PASS (AA) |
| 36 | Chữ Thông Tin trên Nền Alert | `--rj-color-status-info-text` | `#1D4ED8` | `--rj-color-status-info-bg` | `#EFF6FF` | 0.1067 | 0.9148 | **6.16:1** | $\ge 4.5:1$ | +76.3 | PASS (AA) |
| 37 | Huy hiệu Thương hiệu Brand Badge | `--rj-color-badge-brand-text` | `#8C0D12` | `--rj-color-badge-brand-bg` | `#FEECEF` | 0.0591 | 0.8729 | **8.46:1** | $\ge 4.5:1$ | +81.6 | PASS (AAA) |
| 38 | Chữ Lương & Điểm Tích cực trên Thẻ Card | `--rj-color-positive-text` | `#047857` | `--rj-color-surface-card` | `#FFFFFF` | 0.1415 | 1.0000 | **5.48:1** | $\ge 4.5:1$ | +76.8 | PASS (AA) |
| 39 | Chữ Lương & Điểm Tích cực trên Nền Positive | `--rj-color-positive-text` | `#047857` | `--rj-color-positive-bg` | `#ECFDF5` | 0.1415 | 0.9468 | **5.21:1** | $\ge 4.5:1$ | +73.2 | PASS (AA) |
| 40 | Chữ Nút Hủy Burgundy trên Thẻ Card | `--rj-color-destructive-text` | `#881337` | `--rj-color-surface-card` | `#FFFFFF` | 0.0598 | 1.0000 | **9.57:1** | $\ge 4.5:1$ | +90.6 | PASS (AAA) |
| 41 | Chữ Nút Hủy Burgundy trên Nền Subtle | `--rj-color-destructive-text` | `#881337` | `--rj-color-destructive-bg` | `#FFF1F2` | 0.0598 | 0.9058 | **8.71:1** | $\ge 4.5:1$ | +84.1 | PASS (AAA) |
| 42 | Chữ Nút Hủy Burgundy trên Nền Hover | `--rj-color-destructive-text` | `#881337` | `--rj-color-destructive-hover-bg` | `#FFE4E6` | 0.0598 | 0.8246 | **7.97:1** | $\ge 4.5:1$ | +78.3 | PASS (AAA) |
| 43 | Avatar Monogram Tone 0 (Crimson Tint) | `--rj-avatar-0-text` | `#8C0D12` | `--rj-avatar-0-bg` | `#FEECEF` | 0.0591 | 0.8729 | **8.46:1** | $\ge 4.5:1$ | +81.6 | PASS (AAA) |
| 44 | Avatar Monogram Tone 1 (Emerald Tint) | `--rj-avatar-1-text` | `#065F46` | `--rj-avatar-1-bg` | `#ECFDF5` | 0.0867 | 0.9468 | **7.29:1** | $\ge 4.5:1$ | +82.6 | PASS (AAA) |
| 45 | Avatar Monogram Tone 2 (Blue Tint) | `--rj-avatar-2-text` | `#1E40AF` | `--rj-avatar-2-bg` | `#EFF6FF` | 0.0704 | 0.9148 | **8.01:1** | $\ge 4.5:1$ | +83.3 | PASS (AAA) |
| 46 | Avatar Monogram Tone 3 (Amber Tint) | `--rj-avatar-3-text` | `#92400E` | `--rj-avatar-3-bg` | `#FFFBEB` | 0.0981 | 0.9625 | **6.84:1** | $\ge 4.5:1$ | +81.4 | PASS (AA) |
| 47 | Avatar Monogram Tone 4 (Violet Tint) | `--rj-avatar-4-text` | `#5B21B6` | `--rj-avatar-4-bg` | `#F5F3FF` | 0.0669 | 0.9073 | **8.19:1** | $\ge 4.5:1$ | +83.0 | PASS (AAA) |
| 48 | Avatar Monogram Tone 5 (Teal Tint) | `--rj-avatar-5-text` | `#115E59` | `--rj-avatar-5-bg` | `#F0FDFA` | 0.0885 | 0.9568 | **7.27:1** | $\ge 4.5:1$ | +83.1 | PASS (AAA) |
| 49 | Select Option thường trên Panel Nổi | `--rj-color-select-option-text` | `#182230` | `--rj-color-select-panel-bg` | `#FFFFFF` | 0.0155 | 1.0000 | **16.03:1** | $\ge 4.5:1$ | +103.0 | PASS (AAA) |
| 50 | Select Placeholder Option trên Panel Nổi | `--rj-color-select-option-placeholder-text` | `#525E6B` | `--rj-color-select-panel-bg` | `#FFFFFF` | 0.1086 | 1.0000 | **6.62:1** | $\ge 4.5:1$ | +82.7 | PASS (AA) |
| 51 | Select Nhãn Optgroup trên Panel Nổi | `--rj-color-select-option-optgroup-text` | `#374151` | `--rj-color-select-panel-bg` | `#FFFFFF` | 0.0519 | 1.0000 | **10.31:1** | $\ge 4.5:1$ | +93.9 | PASS (AAA) |
| 52 | Select Option Hover trên Panel Sáng | `--rj-color-select-option-text` | `#182230` | `--rj-color-select-option-hover-bg` | `#F0F2F5` | 0.0155 | 0.8862 | **14.29:1** | $\ge 4.5:1$ | +95.1 | PASS (AAA) |
| 53 | Select Option Active trên Panel Sáng | `--rj-color-select-option-text` | `#182230` | `--rj-color-select-option-active-bg` | `#E6E9EE` | 0.0155 | 0.8127 | **13.17:1** | $\ge 4.5:1$ | +89.8 | PASS (AAA) |
| 54 | Select Option Đang chọn & Icon Check | `--rj-color-select-option-selected-text` | `#8C0D12` | `--rj-color-select-option-selected-bg` | `#FEECEF` | 0.0591 | 0.8729 | **8.46:1** | $\ge 4.5:1$ | +81.6 | PASS (AAA) |
| 55 | Select Option Đang chọn + Hover & Icon Check | `--rj-color-select-option-selected-hover-text` | `#8C0D12` | `--rj-color-select-option-hover-bg` | `#F0F2F5` | 0.0591 | 0.8862 | **8.58:1** | $\ge 4.5:1$ | +82.5 | PASS (AAA) |
| 56 | Select Option Đang chọn + Active & Icon Check | `--rj-color-select-option-selected-hover-text` | `#8C0D12` | `--rj-color-select-option-active-bg` | `#E6E9EE` | 0.0591 | 0.8127 | **7.91:1** | $\ge 4.5:1$ | +77.2 | PASS (AAA) |
| 57 | Viền Panel Select trên Nền Panel | `--rj-color-select-panel-border` | `#64748B` | `--rj-color-select-panel-bg` | `#FFFFFF` | 0.1706 | 1.0000 | **4.76:1** | $\ge 3.0:1$ | +73.0 | PASS (UI) |
| 58 | Viền Panel Select trên Nền Canvas | `--rj-color-select-panel-border` | `#64748B` | `--rj-primitive-neutral-100` | `#F0F2F5` | 0.1706 | 0.8862 | **4.24:1** | $\ge 3.0:1$ | +65.2 | PASS (UI) |
| 59 | Viền phân tách Sidebar Sáng trên Nền Sidebar | `--rj-color-sidebar-border` | `#64748B` | `--rj-color-sidebar-bg` | `#FFFFFF` | 0.1706 | 1.0000 | **4.76:1** | $\ge 3.0:1$ | +73.0 | PASS (UI) |
| 60 | Viền phân tách Sidebar Sáng trên Nền Canvas | `--rj-color-sidebar-border` | `#64748B` | `--rj-color-surface-page` | `#F0F2F5` | 0.1706 | 0.8862 | **4.24:1** | $\ge 3.0:1$ | +65.2 | PASS (UI) |
| 61 | Chữ & Icon Mục Nav/Sidebar Mặc định Sáng | `--rj-color-sidebar-item-text` | `#374151` | `--rj-color-sidebar-bg` | `#FFFFFF` | 0.0519 | 1.0000 | **10.31:1** | $\ge 4.5:1$ | +93.9 | PASS (AAA) |
| 62 | Chữ & Icon Mục Nav/Sidebar Hover Sáng | `--rj-color-sidebar-item-hover-text` | `#182230` | `--rj-color-sidebar-item-hover-bg` | `#F0F2F5` | 0.0155 | 0.8862 | **14.29:1** | $\ge 4.5:1$ | +95.1 | PASS (AAA) |
| 63 | Chữ & Icon Mục Nav/Sidebar Đang chọn Sáng | `--rj-color-nav-active-text` | `#8C0D12` | `--rj-color-nav-active-bg` | `#FEECEF` | 0.0591 | 0.8729 | **8.46:1** | $\ge 4.5:1$ | +81.6 | PASS (AAA) |
| 64 | Thanh Chỉ báo Mục Đang chọn Sáng trên Nền Active | `--rj-color-sidebar-item-active-indicator` | `#C8161D` | `--rj-color-sidebar-item-active-bg` | `#FEECEF` | 0.1294 | 0.8729 | **5.14:1** | $\ge 3.0:1$ | +68.3 | PASS (UI) |
| 65 | Viền Mục Đang chọn Sáng trên Nền Sidebar | `--rj-color-sidebar-item-active-border` | `#C8161D` | `--rj-color-sidebar-bg` | `#FFFFFF` | 0.1294 | 1.0000 | **5.85:1** | $\ge 3.0:1$ | +77.1 | PASS (UI) |
| 66 | Chữ Mục Sidebar Sắp ra mắt (Disabled) Sáng | `--rj-color-sidebar-item-disabled-text` | `#525E6B` | `--rj-color-sidebar-item-disabled-bg` | `#F0F2F5` | 0.1086 | 0.8862 | **5.90:1** | $\ge 4.5:1$ | +74.9 | PASS (AA) |
| 67 | Viền Nét đứt Mục Sidebar Sắp ra mắt Sáng | `--rj-color-sidebar-item-disabled-border` | `#64748B` | `--rj-color-sidebar-bg` | `#FFFFFF` | 0.1706 | 1.0000 | **4.76:1** | $\ge 3.0:1$ | +73.0 | PASS (UI) |
| 68 | Nhãn Sắp ra mắt trên Nền Pill Sáng | `--rj-color-sidebar-soon-text` | `#525E6B` | `--rj-color-sidebar-soon-bg` | `#E6E9EE` | 0.1086 | 0.8127 | **5.44:1** | $\ge 4.5:1$ | +69.6 | PASS (AA) |
| 69 | Viền Nhãn Sắp ra mắt trên Nền Pill Sáng | `--rj-color-sidebar-soon-border` | `#64748B` | `--rj-color-sidebar-soon-bg` | `#E6E9EE` | 0.1706 | 0.8127 | **3.91:1** | $\ge 3.0:1$ | +59.9 | PASS (UI) |
| 70 | Chữ & Icon Nút Thu gọn/Mở rộng Sidebar Sáng | `--rj-color-sidebar-toggle-text` | `#182230` | `--rj-color-sidebar-toggle-bg` | `#FFFFFF` | 0.0155 | 1.0000 | **16.03:1** | $\ge 4.5:1$ | +103.0 | PASS (AAA) |
| 71 | Viền Nút Thu gọn/Mở rộng Sidebar Sáng | `--rj-color-sidebar-toggle-border` | `#64748B` | `--rj-color-sidebar-toggle-bg` | `#FFFFFF` | 0.1706 | 1.0000 | **4.76:1** | $\ge 3.0:1$ | +73.0 | PASS (UI) |
| 72 | Chữ Tooltip Rail Thu gọn Sáng | `--rj-color-sidebar-tooltip-text` | `#FFFFFF` | `--rj-color-sidebar-tooltip-bg` | `#182230` | 1.0000 | 0.0155 | **16.03:1** | $\ge 4.5:1$ | -105.5 | PASS (AAA) |
| 73 | Viền Tooltip Rail Thu gọn Sáng trên Nền Canvas | `--rj-color-sidebar-tooltip-border` | `#525E6B` | `--rj-color-surface-page` | `#F0F2F5` | 0.1086 | 0.8862 | **5.90:1** | $\ge 3.0:1$ | +74.9 | PASS (UI) |
| 74 | Thanh Tiến độ & Match Bar Xanh trên Thẻ Sáng | `--rj-color-positive-fill` | `#047857` | `--rj-color-surface-card` | `#FFFFFF` | 0.1415 | 1.0000 | **5.48:1** | $\ge 3.0:1$ | +76.8 | PASS (UI) |
| 75 | Thanh Tiến độ & Match Bar Xanh trên Nền Rãnh Sáng | `--rj-color-positive-fill` | `#047857` | `--rj-color-track-bg` | `#E5E7EB` | 0.1415 | 0.7981 | **4.43:1** | $\ge 3.0:1$ | +62.6 | PASS (UI) |
| 76 | Chữ Trắng Hero Search trên Đỏ Thẫm Gradient | `--rj-color-text-inverse` | `#FFFFFF` | `--rj-hero-bg` | `#991116` | 1.0000 | 0.0723 | **8.58:1** | $\ge 4.5:1$ | -92.3 | PASS (AAA) |
| 77 | Chữ Trắng Hero Search trên Đỏ Rikkei Core | `--rj-color-text-inverse` | `#FFFFFF` | `--rj-brand-core` | `#C8161D` | 1.0000 | 0.1294 | **5.85:1** | $\ge 4.5:1$ | -82.4 | PASS (AA) |

### 4.3. Ma trận Chứng minh Tương phản Toán học — Dark Mode (Zero Emoji)

Toàn bộ 72 cặp màu thực tế trong hệ thống Direction A ("Rikkei Vivid Career") ở chế độ Tối (Dark Mode) được kiểm chứng bằng `scripts/compute-contrast.mjs`:

| STT | Thành phần Giao diện (Role) | Token Màu Chữ / FG | Hex FG | Token Màu Nền / BG | Hex BG | $L_{\text{FG}}$ | $L_{\text{BG}}$ | Tỷ lệ $CR$ | Ngưỡng Chuẩn | APCA $L_c$ | Kết luận |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Văn bản chính trên Thẻ Tối | `--rj-color-text-primary` | `#F1F5F9` | `--rj-color-surface-card` | `#182338` | 0.9085 | 0.0168 | **14.34:1** | $\ge 4.5:1$ | -98.3 | PASS (AAA) |
| 2 | Văn bản chính trên Nền Canvas Tối | `--rj-color-text-primary` | `#F1F5F9` | `--rj-color-surface-page` | `#0A111E` | 0.9085 | 0.0056 | **17.24:1** | $\ge 4.5:1$ | -100.4 | PASS (AAA) |
| 3 | Văn bản chính trên Bảng Hero Panel Tối | `--rj-color-text-primary` | `#F1F5F9` | `--rj-color-surface-panel` | `#101829` | 0.9085 | 0.0092 | **16.18:1** | $\ge 4.5:1$ | -99.8 | PASS (AAA) |
| 4 | Văn bản chính trên Vùng Nhập Field Inset Tối | `--rj-color-text-primary` | `#F1F5F9` | `--rj-color-surface-input` | `#0E1626` | 0.9085 | 0.0081 | **16.50:1** | $\ge 4.5:1$ | -100.0 | PASS (AAA) |
| 5 | Văn bản chính trên Khối Nổi Elevated Tối | `--rj-color-text-primary` | `#F1F5F9` | `--rj-color-surface-elevated` | `#212E47` | 0.9085 | 0.0273 | **12.40:1** | $\ge 4.5:1$ | -96.2 | PASS (AAA) |
| 6 | Văn bản phụ trên Thẻ Tối | `--rj-color-text-secondary` | `#CBD5E1` | `--rj-color-surface-card` | `#182338` | 0.6572 | 0.0168 | **10.58:1** | $\ge 4.5:1$ | -77.8 | PASS (AAA) |
| 7 | Văn bản phụ trên Nền Canvas Tối | `--rj-color-text-secondary` | `#CBD5E1` | `--rj-color-surface-page` | `#0A111E` | 0.6572 | 0.0056 | **12.72:1** | $\ge 4.5:1$ | -79.9 | PASS (AAA) |
| 8 | Văn bản phụ trên Bảng Hero Panel Tối | `--rj-color-text-secondary` | `#CBD5E1` | `--rj-color-surface-panel` | `#101829` | 0.6572 | 0.0092 | **11.94:1** | $\ge 4.5:1$ | -79.2 | PASS (AAA) |
| 9 | Văn bản phụ trên Vùng Nhập Field Inset Tối | `--rj-color-text-secondary` | `#CBD5E1` | `--rj-color-surface-input` | `#0E1626` | 0.6572 | 0.0081 | **12.18:1** | $\ge 4.5:1$ | -79.4 | PASS (AAA) |
| 10 | Chữ ghi chú mờ trên Thẻ Tối | `--rj-color-text-muted` | `#94A3B8` | `--rj-color-surface-card` | `#182338` | 0.3595 | 0.0168 | **6.13:1** | $\ge 4.5:1$ | -49.1 | PASS (AA) |
| 11 | Chữ ghi chú mờ trên Nền Canvas Tối | `--rj-color-text-muted` | `#94A3B8` | `--rj-color-surface-page` | `#0A111E` | 0.3595 | 0.0056 | **7.37:1** | $\ge 4.5:1$ | -51.2 | PASS (AAA) |
| 12 | Chữ ghi chú mờ trên Bảng Hero Panel Tối | `--rj-color-text-muted` | `#94A3B8` | `--rj-color-surface-panel` | `#101829` | 0.3595 | 0.0092 | **6.91:1** | $\ge 4.5:1$ | -50.6 | PASS (AA) |
| 13 | Chữ ghi chú mờ trên Vùng Nhập Field Inset Tối | `--rj-color-text-muted` | `#94A3B8` | `--rj-color-surface-input` | `#0E1626` | 0.3595 | 0.0081 | **7.05:1** | $\ge 4.5:1$ | -50.8 | PASS (AAA) |
| 14 | Chữ Nút Chính trên Nền Brand Electric | `--rj-color-text-inverse` | `#0A111E` | `--rj-brand-electric` | `#FF5C62` | 0.0056 | 0.2980 | **6.26:1** | $\ge 4.5:1$ | +47.4 | PASS (AA) |
| 15 | Chữ Nút Hover trên Nền Brand Electric Hover | `--rj-color-text-inverse` | `#0A111E` | `--rj-brand-electric-hover` | `#FF7D82` | 0.0056 | 0.3754 | **7.65:1** | $\ge 4.5:1$ | +55.3 | PASS (AAA) |
| 16 | Link Hành động trên Thẻ Tối | `--rj-brand-electric` | `#FF5C62` | `--rj-color-surface-card` | `#182338` | 0.2980 | 0.0168 | **5.21:1** | $\ge 4.5:1$ | -43.2 | PASS (AA) |
| 17 | Link Hành động trên Nền Canvas Tối | `--rj-brand-electric` | `#FF5C62` | `--rj-color-surface-page` | `#0A111E` | 0.2980 | 0.0056 | **6.26:1** | $\ge 4.5:1$ | -45.3 | PASS (AA) |
| 18 | Chữ Nút Phụ trên Khối Nổi Tối | `--rj-color-text-primary` | `#F1F5F9` | `--rj-color-surface-elevated` | `#212E47` | 0.9085 | 0.0273 | **12.40:1** | $\ge 4.5:1$ | -96.2 | PASS (AAA) |
| 19 | Vòng Focus Ring trên Thẻ Tối | `--rj-color-focus-ring` | `#FF5C62` | `--rj-color-surface-card` | `#182338` | 0.2980 | 0.0168 | **5.21:1** | $\ge 3.0:1$ | -43.2 | PASS (UI) |
| 20 | Vòng Focus Ring trên Nền Canvas Tối | `--rj-color-focus-ring` | `#FF5C62` | `--rj-color-surface-page` | `#0A111E` | 0.2980 | 0.0056 | **6.26:1** | $\ge 3.0:1$ | -45.3 | PASS (UI) |
| 21 | Vòng Focus Ring trên Field Inset Tối | `--rj-color-focus-ring` | `#FF5C62` | `--rj-color-surface-input` | `#0E1626` | 0.2980 | 0.0081 | **5.99:1** | $\ge 3.0:1$ | -44.9 | PASS (UI) |
| 22 | Chữ Tab Đang Chọn trên Khối Nổi Tối | `--rj-brand-electric` | `#FF5C62` | `--rj-color-surface-elevated` | `#212E47` | 0.2980 | 0.0273 | **4.50:1** | $\ge 3.0:1$ | -41.1 | PASS (UI) |
| 23 | Chữ Tab Không Chọn trên Field Inset Tối | `--rj-color-text-secondary` | `#CBD5E1` | `--rj-color-surface-input` | `#0E1626` | 0.6572 | 0.0081 | **12.18:1** | $\ge 4.5:1$ | -79.4 | PASS (AAA) |
| 24 | Đường Đồ Thị Radar trên Hero Panel Tối | `--rj-brand-electric` | `#FF5C62` | `--rj-color-surface-panel` | `#101829` | 0.2980 | 0.0092 | **5.87:1** | $\ge 3.0:1$ | -44.7 | PASS (UI) |
| 25 | Nhãn Kỹ Năng Radar trên Hero Panel Tối | `--rj-color-text-primary` | `#F1F5F9` | `--rj-color-surface-panel` | `#101829` | 0.9085 | 0.0092 | **16.18:1** | $\ge 4.5:1$ | -99.8 | PASS (AAA) |
| 26 | Brand Mark Đỏ trên Nền Canvas Tối | `--rj-brand-mark` | `#C8161D` | `--rj-color-surface-page` | `#0A111E` | 0.1294 | 0.0056 | **3.23:1** | $\ge 3.0:1$ | -24.1 | PASS (UI) |
| 27 | Brand Mark Đỏ trên Bảng Hero Panel Tối | `--rj-brand-mark` | `#C8161D` | `--rj-color-surface-panel` | `#101829` | 0.1294 | 0.0092 | **3.03:1** | $\ge 3.0:1$ | -23.5 | PASS (UI) |
| 28 | Chữ Báo Lỗi Vermilion Tối trên Nền Alert Tối | `--rj-primitive-danger-light` | `#FCA5A5` | `--rj-primitive-danger-950` | `#2D1216` | 0.5032 | 0.0105 | **9.15:1** | $\ge 4.5:1$ | -65.0 | PASS (AAA) |
| 29 | Chữ Báo Lỗi Vermilion Tối trên Thẻ Tối | `--rj-primitive-danger-light` | `#FCA5A5` | `--rj-color-surface-card` | `#182338` | 0.5032 | 0.0168 | **8.28:1** | $\ge 4.5:1$ | -63.9 | PASS (AAA) |
| 30 | Chữ Thành Công Emerald Tối trên Nền Alert Tối | `--rj-primitive-success-light` | `#34D399` | `--rj-primitive-success-950` | `#0B2920` | 0.4962 | 0.0176 | **8.08:1** | $\ge 4.5:1$ | -63.3 | PASS (AAA) |
| 31 | Chữ Cảnh Báo Amber Tối trên Nền Alert Tối | `--rj-primitive-warning-light` | `#FBBF24` | `--rj-primitive-warning-950` | `#2B1F0B` | 0.5790 | 0.0152 | **9.65:1** | $\ge 4.5:1$ | -71.4 | PASS (AAA) |
| 32 | Chữ Thông Tin Tối trên Nền Alert Tối | `--rj-primitive-info-light` | `#60A5FA` | `--rj-primitive-info-950` | `#10223D` | 0.3630 | 0.0159 | **6.27:1** | $\ge 4.5:1$ | -49.8 | PASS (AA) |
| 33 | Huy hiệu Thương hiệu Brand Badge Tối | `--rj-color-badge-brand-text` | `#FF7D82` | `--rj-color-badge-brand-bg` | `#33141C` | 0.3754 | 0.0129 | **6.77:1** | $\ge 4.5:1$ | -52.0 | PASS (AA) |
| 34 | Chữ Lương & Điểm Tích cực Tối trên Thẻ Tối | `--rj-color-positive-text` | `#34D399` | `--rj-color-surface-card` | `#182338` | 0.4962 | 0.0168 | **8.17:1** | $\ge 4.5:1$ | -63.5 | PASS (AAA) |
| 35 | Chữ Nút Hủy Burgundy Tối trên Thẻ Tối | `--rj-color-destructive-text` | `#FDA4AF` | `--rj-color-surface-card` | `#182338` | 0.5053 | 0.0168 | **8.31:1** | $\ge 4.5:1$ | -64.1 | PASS (AAA) |
| 36 | Avatar Monogram Tone 0 Tối | `--rj-avatar-0-text` | `#FF858A` | `--rj-avatar-0-bg` | `#33141C` | 0.3987 | 0.0129 | **7.14:1** | $\ge 4.5:1$ | -54.4 | PASS (AAA) |
| 37 | Avatar Monogram Tone 1 Tối | `--rj-avatar-1-text` | `#6EE7B7` | `--rj-avatar-1-bg` | `#0B2920` | 0.6389 | 0.0176 | **10.19:1** | $\ge 4.5:1$ | -76.2 | PASS (AAA) |
| 38 | Avatar Monogram Tone 2 Tối | `--rj-avatar-2-text` | `#93C5FD` | `--rj-avatar-2-bg` | `#10223D` | 0.5323 | 0.0159 | **8.83:1** | $\ge 4.5:1$ | -66.7 | PASS (AAA) |
| 39 | Avatar Monogram Tone 3 Tối | `--rj-avatar-3-text` | `#FCD34D` | `--rj-avatar-3-bg` | `#2B1F0B` | 0.6782 | 0.0152 | **11.17:1** | $\ge 4.5:1$ | -80.1 | PASS (AAA) |
| 40 | Avatar Monogram Tone 4 Tối | `--rj-avatar-4-text` | `#C4B5FD` | `--rj-avatar-4-bg` | `#23173D` | 0.5188 | 0.0131 | **9.02:1** | $\ge 4.5:1$ | -65.9 | PASS (AAA) |
| 41 | Avatar Monogram Tone 5 Tối | `--rj-avatar-5-text` | `#5EEAD4` | `--rj-avatar-5-bg` | `#0D2626` | 0.6598 | 0.0161 | **10.74:1** | $\ge 4.5:1$ | -78.4 | PASS (AAA) |
| 42 | Select Option thường trên Panel Tối | `--rj-color-select-option-text` | `#F1F5F9` | `--rj-color-select-panel-bg` | `#212E47` | 0.9085 | 0.0273 | **12.40:1** | $\ge 4.5:1$ | -96.2 | PASS (AAA) |
| 43 | Select Placeholder Option trên Panel Tối | `--rj-color-select-option-placeholder-text` | `#94A3B8` | `--rj-color-select-panel-bg` | `#212E47` | 0.3595 | 0.0273 | **5.30:1** | $\ge 4.5:1$ | -47.0 | PASS (AA) |
| 44 | Select Nhãn Optgroup trên Panel Tối | `--rj-color-select-option-optgroup-text` | `#CBD5E1` | `--rj-color-select-panel-bg` | `#212E47` | 0.6572 | 0.0273 | **9.15:1** | $\ge 4.5:1$ | -75.7 | PASS (AAA) |
| 45 | Select Option Hover trên Panel Tối | `--rj-color-select-option-text` | `#F1F5F9` | `--rj-color-select-option-hover-bg` | `#273654` | 0.9085 | 0.0371 | **11.00:1** | $\ge 4.5:1$ | -94.1 | PASS (AAA) |
| 46 | Select Option Active trên Panel Tối | `--rj-color-select-option-text` | `#F1F5F9` | `--rj-color-select-option-active-bg` | `#2F4164` | 0.9085 | 0.0531 | **9.30:1** | $\ge 4.5:1$ | -90.7 | PASS (AAA) |
| 47 | Select Option Đang chọn & Icon Check Tối | `--rj-color-select-option-selected-text` | `#FF7D82` | `--rj-color-select-option-selected-bg` | `#33141C` | 0.3754 | 0.0129 | **6.77:1** | $\ge 4.5:1$ | -52.0 | PASS (AA) |
| 48 | Select Option Đang chọn + Hover & Icon Check Tối | `--rj-color-select-option-selected-hover-text` | `#FFA8AC` | `--rj-color-select-option-hover-bg` | `#273654` | 0.5224 | 0.0371 | **6.57:1** | $\ge 4.5:1$ | -61.5 | PASS (AA) |
| 49 | Select Option Đang chọn + Active & Icon Check Tối | `--rj-color-select-option-selected-hover-text` | `#FFA8AC` | `--rj-color-select-option-active-bg` | `#2F4164` | 0.5224 | 0.0531 | **5.55:1** | $\ge 4.5:1$ | -58.1 | PASS (AA) |
| 50 | Select Option Disabled trên Panel Tối | `--rj-color-select-option-disabled-text` | `#879BB0` | `--rj-color-select-panel-bg` | `#212E47` | 0.3173 | 0.0273 | **4.75:1** | $\ge 4.5:1$ | -42.3 | PASS (AA) |
| 51 | Viền Panel Select Tối trên Panel | `--rj-color-select-panel-border` | `#94A3B8` | `--rj-color-select-panel-bg` | `#212E47` | 0.3595 | 0.0273 | **5.30:1** | $\ge 3.0:1$ | -47.0 | PASS (UI) |
| 52 | Viền Panel Select Tối trên Thẻ Tối | `--rj-color-select-panel-border` | `#94A3B8` | `--rj-color-surface-card` | `#182338` | 0.3595 | 0.0168 | **6.13:1** | $\ge 3.0:1$ | -49.1 | PASS (UI) |
| 53 | Viền Panel Select Tối trên Nền Canvas Tối | `--rj-color-select-panel-border` | `#94A3B8` | `--rj-color-surface-page` | `#0A111E` | 0.3595 | 0.0056 | **7.37:1** | $\ge 3.0:1$ | -51.2 | PASS (UI) |
| 54 | Viền phân tách Sidebar Tối trên Nền Sidebar | `--rj-color-sidebar-border` | `#64748B` | `--rj-color-sidebar-bg` | `#182338` | 0.1706 | 0.0168 | **3.30:1** | $\ge 3.0:1$ | -26.0 | PASS (UI) |
| 55 | Viền phân tách Sidebar Tối trên Nền Canvas | `--rj-color-sidebar-border` | `#64748B` | `--rj-color-surface-page` | `#0A111E` | 0.1706 | 0.0056 | **3.97:1** | $\ge 3.0:1$ | -28.1 | PASS (UI) |
| 56 | Chữ & Icon Mục Nav/Sidebar Mặc định Tối | `--rj-color-sidebar-item-text` | `#CBD5E1` | `--rj-color-sidebar-bg` | `#182338` | 0.6572 | 0.0168 | **10.58:1** | $\ge 4.5:1$ | -77.8 | PASS (AAA) |
| 57 | Chữ & Icon Mục Nav/Sidebar Hover Tối | `--rj-color-sidebar-item-hover-text` | `#F1F5F9` | `--rj-color-sidebar-item-hover-bg` | `#212E47` | 0.9085 | 0.0273 | **12.40:1** | $\ge 4.5:1$ | -96.2 | PASS (AAA) |
| 58 | Chữ & Icon Mục Nav/Sidebar Đang chọn Tối | `--rj-color-nav-active-text` | `#FF7D82` | `--rj-color-nav-active-bg` | `#33141C` | 0.3754 | 0.0129 | **6.77:1** | $\ge 4.5:1$ | -52.0 | PASS (AA) |
| 59 | Thanh Chỉ báo Mục Đang chọn Tối trên Nền Active | `--rj-color-sidebar-item-active-indicator` | `#FF5C62` | `--rj-color-sidebar-item-active-bg` | `#33141C` | 0.2980 | 0.0129 | **5.53:1** | $\ge 3.0:1$ | -43.9 | PASS (UI) |
| 60 | Viền Mục Đang chọn Tối trên Nền Sidebar | `--rj-color-sidebar-item-active-border` | `#FF5C62` | `--rj-color-sidebar-bg` | `#182338` | 0.2980 | 0.0168 | **5.21:1** | $\ge 3.0:1$ | -43.2 | PASS (UI) |
| 61 | Chữ Mục Sidebar Sắp ra mắt (Disabled) Tối | `--rj-color-sidebar-item-disabled-text` | `#94A3B8` | `--rj-color-sidebar-item-disabled-bg` | `#101829` | 0.3595 | 0.0092 | **6.91:1** | $\ge 4.5:1$ | -50.6 | PASS (AA) |
| 62 | Viền Nét đứt Mục Sidebar Sắp ra mắt Tối | `--rj-color-sidebar-item-disabled-border` | `#64748B` | `--rj-color-sidebar-bg` | `#182338` | 0.1706 | 0.0168 | **3.30:1** | $\ge 3.0:1$ | -26.0 | PASS (UI) |
| 63 | Nhãn Sắp ra mắt trên Nền Pill Tối | `--rj-color-sidebar-soon-text` | `#94A3B8` | `--rj-color-sidebar-soon-bg` | `#101829` | 0.3595 | 0.0092 | **6.91:1** | $\ge 4.5:1$ | -50.6 | PASS (AA) |
| 64 | Viền Nhãn Sắp ra mắt trên Nền Pill Tối | `--rj-color-sidebar-soon-border` | `#64748B` | `--rj-color-sidebar-soon-bg` | `#101829` | 0.1706 | 0.0092 | **3.72:1** | $\ge 3.0:1$ | -27.5 | PASS (UI) |
| 65 | Chữ & Icon Nút Thu gọn/Mở rộng Sidebar Tối | `--rj-color-sidebar-toggle-text` | `#F1F5F9` | `--rj-color-sidebar-toggle-bg` | `#212E47` | 0.9085 | 0.0273 | **12.40:1** | $\ge 4.5:1$ | -96.2 | PASS (AAA) |
| 66 | Chữ & Icon Nút Thu gọn/Mở rộng Sidebar Hover Tối | `--rj-color-sidebar-toggle-text` | `#F1F5F9` | `--rj-color-sidebar-toggle-hover-bg` | `#273654` | 0.9085 | 0.0371 | **11.00:1** | $\ge 4.5:1$ | -94.1 | PASS (AAA) |
| 67 | Viền Nút Thu gọn/Mở rộng Sidebar Tối | `--rj-color-sidebar-toggle-border` | `#94A3B8` | `--rj-color-sidebar-toggle-bg` | `#212E47` | 0.3595 | 0.0273 | **5.30:1** | $\ge 3.0:1$ | -47.0 | PASS (UI) |
| 68 | Chữ Tooltip Rail Thu gọn Tối | `--rj-color-sidebar-tooltip-text` | `#F1F5F9` | `--rj-color-sidebar-tooltip-bg` | `#212E47` | 0.9085 | 0.0273 | **12.40:1** | $\ge 4.5:1$ | -96.2 | PASS (AAA) |
| 69 | Viền Tooltip Rail Thu gọn Tối trên Nền Tooltip | `--rj-color-sidebar-tooltip-border` | `#94A3B8` | `--rj-color-sidebar-tooltip-bg` | `#212E47` | 0.3595 | 0.0273 | **5.30:1** | $\ge 3.0:1$ | -47.0 | PASS (UI) |
| 70 | Viền Tooltip Rail Thu gọn Tối trên Nền Canvas | `--rj-color-sidebar-tooltip-border` | `#94A3B8` | `--rj-color-surface-page` | `#0A111E` | 0.3595 | 0.0056 | **7.37:1** | $\ge 3.0:1$ | -51.2 | PASS (UI) |
| 71 | Thanh Tiến độ & Match Bar Xanh trên Thẻ Tối | `--rj-color-positive-fill` | `#34D399` | `--rj-color-surface-card` | `#182338` | 0.4962 | 0.0168 | **8.17:1** | $\ge 3.0:1$ | -63.5 | PASS (UI) |
| 72 | Thanh Tiến độ & Match Bar Xanh trên Nền Rãnh Tối | `--rj-color-positive-fill` | `#34D399` | `--rj-color-track-bg` | `#26334D` | 0.4962 | 0.0332 | **6.57:1** | $\ge 3.0:1$ | -60.3 | PASS (UI) |

### 4.4. Ma trận Phân tách Bề mặt CIELAB Delta L* & Ranh giới Viền (Zero Emoji)

Bảng kiểm chứng độ phân tách cảm nhận bề mặt theo CIE 1976 CIELAB ($L^* = 116 \cdot f(Y/Y_n) - 16$, $Y_n = 1.0$, $\epsilon = 216/24389$):

| STT | Cặp Bề mặt Liền kề (Role) | Bề mặt 1 | Hex 1 | Bề mặt 2 | Hex 2 | $L^*_1$ | $L^*_2$ | Chênh lệch $\Delta L^*$ | Ngưỡng Chuẩn | Kết luận |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Light Canvas sang Card Container | Page Canvas | `#F0F2F5` | Card Container | `#FFFFFF` | 95.42 | 100.00 | **4.58** | $\ge 4.0$ | PASS (Inherent Separation) |
| 2 | Light Hero Panel sang Card Container | Hero Story Panel | `#E6E9EE` | Card Container | `#FFFFFF` | 92.25 | 100.00 | **7.75** | $\ge 3.5$ | PASS (Panel Separation) |
| 3 | Light Canvas sang Hero Panel (Auth Split) | Page Canvas | `#F0F2F5` | Hero Story Panel | `#E6E9EE` | 95.42 | 92.25 | **3.17** | $\ge 2.0$ | PASS (Split Boundary) |
| 4 | Light Card Container sang Field Inset | Card Container | `#FFFFFF` | Field Inset | `#F9FAFB` | 100.00 | 98.22 | **1.78** | $\ge 1.5$ | PASS (Well Inset) |
| 5 | Dark Canvas sang Card Container | Dark Canvas | `#0A111E` | Dark Card Container | `#182338` | 5.05 | 13.72 | **8.67** | $\ge 4.0$ | PASS (Inherent Separation) |
| 6 | Dark Hero Panel sang Card Container | Dark Hero Panel | `#101829` | Dark Card Container | `#182338` | 8.34 | 13.72 | **5.38** | $\ge 3.5$ | PASS (Panel Separation) |
| 7 | Dark Canvas sang Hero Panel (Auth Split) | Dark Canvas | `#0A111E` | Dark Hero Panel | `#101829` | 5.05 | 8.34 | **3.29** | $\ge 2.0$ | PASS (Split Boundary) |
| 8 | Dark Card Container sang Field Inset | Dark Card Container | `#182338` | Dark Field Inset | `#0E1626` | 13.72 | 7.29 | **6.43** | $\ge 1.5$ | PASS (Well Inset) |
| 9 | Dark Card Container sang Khối Nổi Elevated | Dark Card Container | `#182338` | Dark Elevated | `#212E47` | 13.72 | 18.94 | **5.22** | $\ge 3.5$ | PASS (Tonal Elevation) |

> **Xác thực Toán học Direction A**:
>
> 1. **Brand Red & Brand Mark (`#C8161D` Light / `#FF5C62` Dark)**: Trên Card trắng `#FFFFFF`, `#C8161D` đạt **5.85:1** (`Lc +77.1`); nút CTA chữ `#FFFFFF` trên `#C8161D` đạt **5.85:1** (`Lc -82.4`). Trong Dark Mode, `--rj-brand-electric: #FF5C62` với chữ tối `#0A111E` đạt **6.26:1** (`Lc +47.4`), đồng thời đạt **5.21:1** trên Card `#182338`. Brand Mark `#C8161D` trên Dark Hero Panel hiệu chỉnh `#101829` đạt **3.03:1** ($\ge 3.0:1$) và được bảo vệ bằng viền sáng `1px` `rgba(255, 255, 255, 0.15)`.
> 2. **Ranh giới Tách biệt Lỗi & Hủy**: Error Vermilion `#B42318` đạt **6.05:1** trên `#FEF3F2` (`6.57:1` trên `#FFFFFF`), Dark `#FCA5A5` đạt **9.15:1** trên `#2D1216`; Destructive Burgundy `#881337` đạt **9.57:1** trên `#FFFFFF` và **8.71:1** trên `#FFF1F2`, Dark `#FDA4AF` đạt **8.31:1** trên `#182338`.
> 3. **Ranh giới Viền SC 1.4.11**: Viền tương tác `--rj-primitive-neutral-500: #64748B` đạt **4.76:1** trên Card Light, **4.55:1** trên Field Light, **3.30:1** trên Card Dark và **3.80:1** trên Field Dark.

---

## 5. Typography System & Vietnamese Linguistic Engineering

### 5.1. Bộ Phối Hợp Font Chuyên Biệt (Deliberate Font Pairing)

Rikkei Jobs sử dụng bộ ba font self-hosted OFL 1.1:

```css
:root {
  /* Body / UI Text: Be Vietnam Pro (Tối ưu hóa dấu tiếng Việt bản địa) */
  --rj-font-body:
    'Be Vietnam Pro', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;

  /* Display / Headings: Plus Jakarta Sans (Tiêu đề màn hình, Hero, Card Title) */
  --rj-font-display: 'Plus Jakarta Sans', var(--rj-font-body);

  /* Code / Tabular Numerals: JetBrains Mono (Đồng độ rộng chữ số hoàn hảo) */
  --rj-font-mono: 'JetBrains Mono', 'Courier New', monospace;
}
```

### 5.2. Giải phẫu Bounding Box Dấu Tiếng Việt Xếp Chồng (Stacked Diacritics)

Chữ Quốc ngữ tiếng Việt có dấu thanh kép xếp chồng (`ắ`, `ằ`, `ẳ`, `ẵ`, `ặ`, `ấ`, `ầ`, `ẩ`, `ẫ`, `ậ`, `ế`, `ề`, `ể`, `ễ`, `ệ`, `ố`, `ồ`, `ổ`, `ỗ`, `ộ`, `ứ`, `ừ`, `ử`, `ữ`, `ự`) vươn cao tới `$+1050$` units trong hệ tọa độ 1000 UPM (`head.yMax = +1199..+1223` với `Be Vietnam Pro`).

```text
  +1050 ── ̉  (Dấu hỏi / ngã)     ▲
   +850 ── ^  (Dấu mũ)           │ Bounding Box tiếng Việt vươn cao
   +700 ── ─── Cap Height ───    │ (+1050 units)
          │ e │                  ▼
      0 ── ─── Baseline ─────
   -250 ── ─── Descender ────   (g, y, p, q)
```

#### Chuỗi Ký Tự Kiểm Chứng Bắt Buộc

```text
ĐỖ THỊ MỸ — Ể Ỗ Ễ Ặ Ự Ỵ — gjpqy ỵ ặ — Học viên Rikkei Academy sẵn sàng ứng tuyển: kỹ sư phần mềm, kiểm thử tự động, trí tuệ nhân tạo.
```

#### Quy tắc Triệt tiêu Xén Dấu & Đệm F1 Headroom

1. **Thân văn bản (`line-height >= 1.5`)**: Bắt buộc trên mọi đoạn văn bản (`p`, mô tả, form hint).
2. **Ngoại lệ ô bảng Dense Desktop**: Chỉ các ô bảng trong `[data-density='dense']` / `html[data-vt-density='dense']` dưới `@media (min-width: 1024px) and (pointer: fine)` được phép dùng `line-height: 1.25` để giữ hàng 1 dòng `36–38px` và hàng 2 dòng `<= 44px`.
3. **Bắt buộc F1 Headroom cho mọi phần tử cắt chữ (`overflow: hidden` / `clip`)**: Các phần tử cắt chữ dưới `@media (min-width: 1024px) and (pointer: fine)` (`.rj-cell-ellipsis`, `.rj-cell-clamp-2`, `.rec-cell-ellipsis`, `.ds-cell-ellipsis`, `.rj-sidebar:not(.is-collapsed) .rj-role-nav-label`, `.rj-select-value`) phải áp dụng **`padding-top: 3px; margin-top: -3px;`**, bổ sung **`padding-bottom: 2px; margin-bottom: -2px;`** cho ellipsis 1 dòng (và `0` cho `-webkit-line-clamp: 2`).

### 5.3. Số liệu Dạng Bảng (Tabular Numerals)

Mọi con số lương, điểm đánh giá, bộ đếm thời gian và thống kê bảng biểu bắt buộc áp dụng `.rj-tabular-nums`:

```css
.rj-tabular-nums {
  font-variant-numeric: tabular-nums;
  font-feature-settings: 'tnum' 1;
}
```

### 5.4. Thang Đo 9 Cấp Độ Typography Chuẩn (9-Level Type Scale)

Tất cả kích thước chữ thực tế tuân thủ sàn tối thiểu **`>= 12px`** ở mọi độ rộng (`max(rem, 12px)` trong `design-tokens.css`):

| Cấp Độ / Token CSS Thực Tế | Cỡ Chữ (`rem` / `100%` Mobile / `87.5%` Desktop) | Chiều Cao Dòng (ratio) | Trọng Lượng (Weight) | Ứng Dụng Nghiệp Vụ Cụ Thể |
|---|---|---|---|---|
| Display (`2.25rem`) | `2.25rem` (`36px` / `31.5px`) | `1.22` | Bold (700) | Tiêu đề Hero Auth / Landing |
| H1 (`1.75rem–1.875rem`) | `1.75rem` (`28px` / `24.5px`) | `1.27–1.30` | Bold (700) | Tiêu đề màn hình chính (`.rj-page-title` trong `PageHeader`) |
| H2 (`1.5rem`) | `1.5rem` (`24px` / `21px`) | `1.33` | SemiBold / Bold | Tiêu đề Section lớn, Dialog header |
| H3 (`1.125rem–1.25rem`) | `1.125rem` (`18px` / `15.75px`) | `1.35` | Bold (700) | `.rj-section-title-heading`, Card Title |
| Lead (`1.125rem`) | `1.125rem` (`18px` / `15.75px`) | `1.50` | Regular (400) | Đoạn dẫn nhập mô tả công việc |
| Body (`1.0rem`) | `1.0rem` (`16px` / `14px`) | `>= 1.50` | Regular (400) | Thân văn bản Airy (`--rj-line-height-base: 1.5`) |
| Body Small / Dense Table (`0.875rem` / `--rj-density-body-text`) | `0.875rem` (`14px` / `12.25px`); Desktop Dense `--rj-density-body-text: 0.928571rem` (`13px`) | `1.50` thân; `1.25` ô bảng dense (+ F1 headroom) | Regular / Medium | Dữ liệu bảng `HR`/`STAFF`/`ADMIN`, nhãn phụ |
| Caption Floor (`--rj-text-xs`) | `max(0.75rem, 12px)` (`12px` / `12px`) | `1.40–1.50` | SemiBold (600) | Badge, helper text, kicker |
| Code & Meta Floor (`--rj-text-code`) | `max(0.8125rem, 12px)` (`13px` / `12px`) | `1.38–1.50` | Regular / SemiBold | Mã định danh, `SalaryChip`, metadata thẻ |

### 5.5. Chiến Lược Self-Hosted `@font-face` (Không Gọi CDN Runtime)

Ứng dụng tuyệt đối không gọi Google Fonts CDN tại runtime (tuân thủ `CSP font-src 'self'`). Toàn bộ 8 tệp WOFF2 đặt tại `frontend/public/fonts/` với `font-display: optional` và preload trong `frontend/index.html`.

### 5.6. Bảng Nguồn Gốc & Thông Số Kỹ Thuật 8 Phông Chữ WOFF2

| # | Phông chữ | Phiên bản | Tên tệp WOFF2 | Kích thước | SHA-256 Checksum | Kho mã nguồn & Giấy phép | Kiểm định Glyph |
|---|---|---|---|---|---|---|---|
| 1 | Plus Jakarta Sans SemiBold | v2.600 | `PlusJakartaSans-SemiBold.woff2` | 42,356 bytes | `16387125b045457b8d49123d31bcc143e696cf9e867831f8ae41eb244b11106e` | [GitHub](https://github.com/tokotype/PlusJakartaSans) / OFL 1.1 | 134 chữ VN, 5 dấu thanh: PASS |
| 2 | Plus Jakarta Sans Bold | v2.600 | `PlusJakartaSans-Bold.woff2` | 42,556 bytes | `8d76ee4c4f645bc12ebdeae87f8ec2468bade2d4f04458416848229bcc804342` | [GitHub](https://github.com/tokotype/PlusJakartaSans) / OFL 1.1 | 134 chữ VN, 5 dấu thanh: PASS |
| 3 | Be Vietnam Pro Regular | v1.002 | `BeVietnamPro-Regular.woff2` | 38,064 bytes | `907ebfa4a4bd967cdcb313b2889655ff9fb90d5fd4f193723aa99142d14a1652` | [GitHub](https://github.com/bettergui/BeVietnamPro) / OFL 1.1 | 134 chữ VN, 5 dấu thanh: PASS |
| 4 | Be Vietnam Pro Medium | v1.002 | `BeVietnamPro-Medium.woff2` | 40,232 bytes | `15a399b6a57023c665fa8aca7f4691d36c512b17cc36f74bd9dc077487ac9ffc` | [GitHub](https://github.com/bettergui/BeVietnamPro) / OFL 1.1 | 134 chữ VN, 5 dấu thanh: PASS |
| 5 | Be Vietnam Pro SemiBold | v1.002 | `BeVietnamPro-SemiBold.woff2` | 40,464 bytes | `91329e727900425300269d9402c32e9e020943783fc0b9457f0b7419bef90dbf` | [GitHub](https://github.com/bettergui/BeVietnamPro) / OFL 1.1 | 134 chữ VN, 5 dấu thanh: PASS |
| 6 | Be Vietnam Pro Bold | v1.002 | `BeVietnamPro-Bold.woff2` | 41,212 bytes | `32eb3a183490d280351f9676cc0b8e1725d95090988db57503dc83879b5fe602` | [GitHub](https://github.com/bettergui/BeVietnamPro) / OFL 1.1 | 134 chữ VN, 5 dấu thanh: PASS |
| 7 | JetBrains Mono Regular | v2.304 | `JetBrainsMono-Regular.woff2` | 92,380 bytes | `f1a7a03672cdd494ce0d5543fac6e4360fe22403c6de297fdc2e55a815f7baff` | [GitHub](https://github.com/JetBrains/JetBrainsMono) / OFL 1.1 | 134 chữ VN + Tabular 600: PASS |
| 8 | JetBrains Mono SemiBold | v2.304 | `JetBrainsMono-SemiBold.woff2` | 94,484 bytes | `8f20245500c375a63879b47c12560a07bcaf7a88672d272f4d8e79b68f9186ae` | [GitHub](https://github.com/JetBrains/JetBrainsMono) / OFL 1.1 | 134 chữ VN + Tabular 600: PASS |

---

## 6. Layout Craft, Role-Based Topology & Density Tiers

### 6.1. Bố cục Theo Vai trò (`D2`) — Tạm biệt Sidebar Cố định cho Ứng viên

Direction A thay thế mô hình "sidebar cho mọi vai trò" bằng hai topology rõ ràng trong cùng một hệ token:

1. **Public Job Search & Candidate Layout (`TopNav` + `MobileBottomNav` + `MobileDrawer` — Hệ Option 1)**:
   - **Public Job Search (`/`, `/jobs`, `/jobs/:jobId`)**: Nền tảng tìm việc công khai sử dụng chung `TopNav` (`--rj-header-height: 3.5rem`) và `MobileBottomNav`/`MobileDrawer` dưới `1024px`. Hero tìm kiếm dùng `--rj-hero-bg` (`linear-gradient(135deg, #991116 0%, #c8161d 58%, #e02424 100%)` Light / `linear-gradient(135deg, #4b0b12 0%, #7a111a 60%, #991116 100%)` Dark) kèm chữ trắng (`8.58:1` / `5.85:1` AA+), thanh tìm kiếm hợp nhất (`q`, `location`, `skillCode` chip), 2 cột Filter Rail (`240px` / `260px`) + Job Card List trên `/jobs`, và trang chi tiết `/jobs/:jobId` 2 cột (`8fr / 4fr`) với thanh sticky `"Ứng tuyển ngay"` và việc làm liên quan.
   - **Desktop Candidate (`>= 1024px`)**: Thanh `TopNav` ngang sticky (`--rj-header-height: 3.5rem`) chứa `<BrandMark />`, liên kết điều hướng của `CANDIDATE` từ `roleMenuConfig.ts`, `ThemeSwitch`, `UserAvatar` và nút Đăng xuất; không có sidebar trái. Hệ thống 9 màn hình chuẩn Option 1 phủ trọn: Public Search (`/` & `/jobs`), Public Job Detail (`/jobs/:jobId`), Login Split (`/login`), Candidate Home (`/candidate`), Candidate Skill Profile (`/candidate/skills`), Candidate Jobs & Detail (`/candidate/jobs`, `/candidate/jobs/:jobId`), Candidate Applications (`/candidate/applications` với underline tabs + 5-step tracker `--rj-color-positive-fill`), HR Home (`/hr` banner + 4 KPI + `7.5/4.5` split), và Staff Applications (`/staff/applications` với status quick-tabs + bảng dense 0px cuộn ngang).
   - **Mobile & Tablet (`< 1024px`, gồm `375x812`)**: Thanh `TopNav` rút gọn chỉ còn `<BrandMark />` + thông tin rút gọn / nút mở `ThemeSwitch`, kết hợp **`MobileBottomNav`** cố định đáy (`--rj-bottom-nav-height: 3.5rem` = `56px` + safe-area) với 4 tab chính (`Trang chủ`, `Việc làm`, `Ứng tuyển`, `Hồ sơ`) và nút `"Thêm"` mở **`MobileDrawer`** (`role="dialog"`, `aria-modal="true"`) chứa `Lộ trình`, `Thực tập IOC`, `Trợ lý AI — Sắp ra mắt`, `ThemeSwitch`, `Đăng xuất`. Bắt buộc `scroll-padding-bottom` >= `4.5rem` khi hiển thị bottom nav (WCAG 2.4.11) và mọi control `< 1024px` có vùng chạm tối thiểu `>= 44x44px`.
2. **Management Console Layout (`HR`, `STAFF`, `MENTOR`, `ADMIN`)**:
   - Giữ **`ConsoleSidebar`** (`aside.rj-sidebar`, `--rj-sidebar-width-expanded: 17.5rem`, `--rj-sidebar-width-collapsed: 4.5rem`) để bảo toàn toàn bộ quy trình vận hành dày đặc và hiển thị đầy đủ nhãn dài tiếng Việt như `"Ghép thực tập — Sắp ra mắt"` không bị cắt chữ (`ellipsis`) trên `1024px` (khi mở), `1280px`, `1440px`, `1536px` và `1920px`, đồng thời giữ **0px cuộn ngang bên trong** ở bảng Staff/HR tại `1440px` và `1536px`.
   - Dưới `768px`, `ConsoleSidebar` chuyển thành ngăn kéo slide-over (`17.5rem`, `role="dialog"`, `aria-modal="true"`).

### 6.2. Điểm Ngắt Màn Hình Chuẩn (Responsive Breakpoints)

| Điểm Ngắt | Độ Rộng Viewport | Quy Tắc Bố Cục & Scale Bắt Buộc |
|---|---|---|
| **Mobile (`sm`)** | **`375px`** (`375x812`) | Bố cục 1 cột cuộn dọc, **Horizontal Scroll = 0** (`scrollWidth <= clientWidth`), root `100%` (`1rem = 16px`), touch target $\ge 44\text{px}$. Candidate dùng `MobileBottomNav` + `MobileDrawer`; Staff/HR/Mentor/Admin dùng header + drawer; filter bar xếp 1 cột gọn gàng không tràn viền. |
| **Tablet (`md`)** | **`768px`** | Giữ root `100%`, container `1200px`, touch target $\ge 44\text{px}$. ConsoleSidebar mặc định thu gọn `4.5rem` (`72px`), có thể mở rộng `17.5rem`; bảng dữ liệu cuộn ngang độc lập trong `.rj-table-wrap`. |
| **Desktop (`lg`)** | **`1024px`–`1280px`** | Kích hoạt `@media (min-width: 1024px) and (pointer: fine)` (`87.5%` root, `1rem = 14px`, container `1360px`, chữ $\ge 12\text{px}$). Candidate dùng `TopNav`; ConsoleSidebar thu gọn `4.5rem` (`63px`) dưới `1280px` và mặc định mở `17.5rem` (`245px`) từ `>= 1280px`. |
| **Wide Desktop (`xl`)** | **`1440px` / `1536x730` / `1920px`** | Container `1360px` căn giữa với lề cân bằng; viewport chuẩn Owner **`1536x730`** kiểm chứng tab `"Tài khoản doanh nghiệp"` một dòng, `ConsoleSidebar` không cắt nhãn và bảng dense hiển thị trọn cột ưu tiên. |

### 6.3. Kiến Trúc Mật Độ Kép Theo Vai Trò (`D6`)

| Thông số Thiết kế | Mobile / Touch (`< 1024px` hoặc `pointer: coarse`, `100%`) | Desktop Airy — `CANDIDATE` / `MENTOR` (`87.5%`) | Desktop Dense — `HR` / `STAFF` / `ADMIN` (`87.5%`) |
|---|---|---|---|
| **Bộ chọn Kích hoạt** | `:root` mặc định (`100%`) | `@media (min-width: 1024px) and (pointer: fine)` (`[data-density='airy']`) | `@media (min-width: 1024px) and (pointer: fine)` (`html[data-vt-density='dense']`, `[data-density='dense']`) |
| **Chiều rộng Khung Nội dung** | `1200px` | `1360px` | `1360px` |
| **Chiều cao Control (Input / Button)** | `44px` (`2.75rem`) | `~38.5px` (`2.75rem`) | `34px` (`2.428571rem`; `.rec-table-action-btn` `28px` = `2rem >= 24px`) |
| **Chiều cao Hàng Bảng** | `56px` (`.rj-density-airy`) | `~49px` (`.rj-density-airy`) | `36–38px` 1 dòng (`--rj-density-table-row-height: 2.642857rem`), `<= 44px` 2 dòng |
| **Đệm Thẻ Card** | `24px` (`1.5rem`) | `~21px` (`1.5rem`) | `14px` (`--rj-density-card-padding: 1rem`) |
| **Thân Văn bản & Sàn Chữ** | `16px` (`>= 12px` floor) | `14px` (`>= 12px` floor) | `13–14px` (`--rj-density-body-text: 0.928571rem`; `>= 12px` floor) |

### 6.4. Bốn Trạng Thái Hệ Thống Chuẩn (`ListSkeleton`, `EmptyState`, `ErrorState`, Data)

1. **Loading (`ListSkeleton.tsx`)**: Hỗ trợ `variant="card"` và `variant="table-row"`, giữ `role="status"`, `aria-busy="true"`, nhịp shimmer $\ge 1.5\text{s}$ (WCAG 2.3.1), kích thước khớp layout thật (`CLS = 0`).
2. **Empty (`EmptyState.tsx`)**: Icon `<Icon />` nằm trong khung bo góc subtle brand tint (`--rj-color-brand-tint-subtle`), tiêu đề `Plus Jakarta Sans`, mô tả trung thực không bịa lý do, và nút hành động/đặt lại bộ lọc tùy chọn.
3. **Error (`ErrorState.tsx`)**: Bắt buộc `role="alert"`, `<Icon name="alert-circle" size={20} />`, đường viền trái `3px solid var(--rj-color-status-danger-text)`, nền `--rj-color-status-danger-bg`, tiền tố đậm `"Lỗi:"`, và nút `"Thử lại"` tùy chọn.
4. **Success / Data**: Phản hồi hoàn tất sử dụng Emerald (`--rj-color-status-success-*`), thẻ/bảng đồng nhất hệ `components.css`.

### 6.5. Bốn Thành Phần Nhận Diện Đặc Trưng (Direction A Signature Elements)

1. **Red Competency Radar (`CompetencyRadarVisual.tsx`)**: Đồ thị radar 6 nhóm kỹ năng tô màu Đỏ Direction A qua `--rj-color-brand-primary` và `--rj-color-radar-grid`; chạy tự động có giới hạn 3 vòng chỉ trên `/login`, tĩnh tương tác trên `CandidateHomePage`.
2. **Vivid Recruitment Job Card**: Kết hợp `CompanyAvatar` monogram xác định, `SalaryChip` Emerald, `MatchScoreBadge`, chip kỹ năng khớp và chip cảnh báo `missingSkills` luôn hiển thị minh bạch cạnh điểm số.
3. **Accent-Bar `SectionTitle` & `PageHeader`**: Thanh nhấn trái `4px` `--rj-color-brand-primary`, bộ đếm `tabular-nums`, và duy nhất 1 CTA chính ở header.
4. **Modern Management Console Matrix**: `ConsoleSidebar` `17.5rem`, `.rj-filter-bar` căn đỉnh chống lệch hàng khi có lỗi, và `.rj-data-table` mật độ cao chuẩn F1 headroom.

---

## 7. Curated Iconography System (`frontend/src/shared/components/Icon.tsx`)

### 7.1. Tiêu Chuẩn Hình Học Lưới 24px

- **ViewBox & Live Area**: Cố định `viewBox="0 0 24 24"`, vùng vẽ `20x20px` với lề quang học `2px` bốn cạnh, `fill="none"`, `stroke="currentColor"`, `strokeWidth="2"`, `strokeLinecap="round"`, `strokeLinejoin="round"`.
- **Trợ năng Tự động**: Khi không truyền `aria-label` hoặc `label`, `<Icon />` tự động gắn `aria-hidden="true"`; khi có nhãn, tự động gắn `role="img"` và `aria-label`. Mọi nút chỉ có icon phải đặt `aria-label` trên thẻ `<button>` cha.

### 7.2. Thành Phần `<Icon />` Thực Tế (52 Icons Đã Giám Tuyển)

`frontend/src/shared/components/Icon.tsx` cung cấp đúng **52** khóa `IconName`:
`user`, `lock`, `eye`, `eye-off`, `mail`, `alert-circle`, `check-circle`, `spinner`, `building`, `graduation-cap`, `arrow-right`, `arrow-left`, `logout`, `shield`, `briefcase`, `badge-check`, `clock`, `refresh`, `key`, `check`, `x`, `shield-check`, `file-check`, `sparkles`, `user-check`, `network`, `chevron-down`, `pencil`, `calendar`, `log-out`, `upload`, `sun`, `moon`, `menu`, `home`, `panel-left-close`, `panel-left-open`, `pause`, `play`, `download`, `send`, `file-text`, `search`, `chevron-left`, `chevron-right`, `more-horizontal`, `map-pin`, `sliders`, `info`, `trash`, `award`, `banknote`.

---

## 8. Purposeful Motion & Animation Token System

### 8.1. Cơ Sở Vật Lý Lò Xo & 3 Preset `linear()`

Chuyển động mô phỏng dao động điều hòa có cản $m \ddot{x} + c \dot{x} + k x = 0$, khai báo fallback `cubic-bezier()` trên `:root` và nâng cấp qua `@supports (animation-timing-function: linear(0, 1))`:

- `--rj-ease-spring-snappy`: `linear(0, 0.04 3%, 0.56 17%, 0.92 32%, 1.01 55%, 1)` (hover, switch thumb, tab indicator).
- `--rj-ease-spring-stiff`: `linear(0, 0.04 3%, 0.64 16%, 0.95 31%, 1.003 53%, 1)` (tooltip, popover, Select listbox).
- `--rj-ease-spring-gentle`: `linear(0, 0.02 3%, 0.34 15%, 0.79 35%, 0.96 58%, 0.995 80%, 1)` (modal, `MobileDrawer`, `ConsoleSidebar` width rail).
- **Baseline Easing & Composite Transitions**: `--rj-ease-entrance` (`cubic-bezier(0.16, 1, 0.3, 1)`), `--rj-ease-exit` (`cubic-bezier(0.7, 0, 0.84, 0)`), `--rj-ease-hover` (`cubic-bezier(0.2, 0, 0, 1)`), `--rj-ease-standard` (`cubic-bezier(0.4, 0, 0.2, 1)`), `--rj-ease-out` (`cubic-bezier(0, 0, 0.2, 1)`), `--rj-transition-hover`, `--rj-transition-entrance`, `--rj-transition-exit`, `--rj-transition-dialog`.

### 8.2. Thang Thời Lượng & Showcase Motion Tier

| Nhóm Tương tác | Ngân sách | Biến Token trong `design-tokens.css` | Giá trị | Thuộc tính Cho phép |
|---|---|---|---|---|
| **Micro-interactions** | `<= 150ms` | `--rj-duration-instant`, `--rj-duration-micro`, `--rj-duration-fast` | `0ms` / `100ms` / `150ms` | `transform`, `opacity`, `background-color`, `border-color` |
| **Tooltip & Select Popover** | `<= 200ms` | `--rj-duration-normal`, `--rj-tooltip-transition` | `180ms` / `150ms` | `transform`, `opacity` |
| **Drawer, Modal & Sidebar** | `<= 300ms` | `--rj-duration-base`, `--rj-duration-moderate`, `--rj-drawer-transition`, `--rj-sidebar-transition-width` | `250ms` / `280ms` / `250ms` / `250ms` | `transform`, `opacity`, `width` (rail sidebar) |
| **Dense Entrance** | `<= 400ms` | `--rj-duration-slow` | `360ms` | `transform`, `opacity` (1 lần khi vào trang; micro `<= 150ms`) |
| **Route & Theme Reveal** | `<= 600ms` | `--rj-duration-vt-route`, `--rj-duration-theme-reveal`, `--rj-duration-vt-out` | `480ms` / `500ms` / `140ms` | View Transitions + WAAPI `clip-path` |
| **Hero, Radar & Ambient** | `<= 800ms` / `<= 5s` | `--rj-duration-deliberate`, `--rj-duration-showcase`, `--rj-duration-ambient`, `--rj-radar-cycle` | `550ms` / `720ms` / `4500ms` / `4000ms` | Compositor-only + `stroke-dashoffset`; auto-cycle chỉ `/login` (3 vòng ~72s) |

- **Khoảng cách & Stagger**: `--rj-motion-dist-2xs` (`2px`), `--rj-motion-dist-xs` (`4px`), `--rj-motion-dist-sm` (`8px`), `--rj-motion-dist-md` (`16px`), `--rj-motion-dist-lg` (`24px`); `--rj-motion-stagger-fast` (`20ms`), `--rj-motion-stagger-normal` (`35ms`), `--rj-motion-stagger-slow` (`45ms`), `--rj-motion-stagger-cap` (`220ms`), `--rj-motion-stagger-showcase` (`55ms`), `--rj-motion-stagger-showcase-cap` (`380ms`).
- **Tôn trọng `prefers-reduced-motion: reduce`**: Đặt toàn bộ `--rj-duration-*` về `0.001ms` (bảo toàn `transitionend` WebKit), khoảng dịch chuyển `0px`, và `--rj-transition-*` chuyển sang `opacity 100ms ease`.
- **Ngoại lệ WCAG 2.2.2 trên `/login`**: Gỡ nút `"Tạm dừng nền"`, bù đắp bằng tạm dừng khi hover/focus/`document.hidden`, giữ `8s` khi click/Enter/Space, `Escape` tiếp tục, `.rj-story-ambient` chạy 1 lần `<= 5s` rồi đứng yên, và radar tự dừng sau 3 vòng.

---

## 9. Pre-Delivery Checklist & Visual Review Protocol

Mọi thay đổi giao diện phải xác minh 8 điểm cơ học trước khi bàn giao:

1. **Contrast**: `node scripts/compute-contrast.mjs` đạt 100% (text $\ge 4.5:1$, UI $\ge 3.0:1$, surface $\Delta L^*$ đạt ngưỡng) trên Light & Dark.
2. **Interactive States**: Đủ 5 trạng thái (`Default`, `Hover`, `Focus-visible`, `Active`, `Disabled`) với vòng `:focus-visible` đỏ `--rj-color-focus-ring` (`2px`).
3. **Vietnamese Typography**: Bộ 3 font self-hosted, body `line-height >= 1.5` (ô bảng dense desktop `1.25` + F1 headroom), sàn chữ `>= 12px`, `tabular-nums` cho mọi số liệu.
4. **Role Density & Scale**: Desktop `87.5%` (`1360px` container), Mobile/Touch `100%` (`1200px` container, `>= 44px` controls).
5. **Motion**: Compositor-only (`transform`, `opacity`), `CLS = 0`, hỗ trợ `prefers-reduced-motion`.
6. **Iconography & Zero Emoji**: 100% qua `<Icon name=... />`, không emoji, không stock icon pack ngoài.
7. **Multi-Breakpoint Responsive**: `scrollWidth <= clientWidth` tại `375`, `768`, `1024`, `1280`, `1440`, `1536`, `1920px`.
8. **Target Size**: $\ge 44 \times 44\text{px}$ dưới `1024px` và `pointer: coarse`; $\ge 24 \times 24\text{px}$ trên desktop `pointer: fine`.

---

## 10. Scored Anti-AI & Anti-Paper Review Rubric

Đánh giá theo 6 tiêu chí (`0–2` điểm/tiêu chí, tối đa `12` điểm). Ngưỡng đạt: **`>= 11 / 12` VÀ không có bất kỳ tiêu chí nào bị `0` điểm (Hard Veto)**.

| # | Tiêu Chí Đánh Giá | Điểm 0 (REJECT — Hard Veto) | Điểm 1 (Basic) | Điểm 2 (Direction A — Enterprise Quality) |
|---|---|---|---|---|
| **C1** | **Typography & Diacritics** | Fallback OS font; cắt ngọn/chân dấu tiếng Việt; chữ `< 12px`; thiếu `tabular-nums`. | Đủ dấu tiếng Việt nhưng thiếu `tabular-nums` hoặc lẫn `line-height`. | `Plus Jakarta Sans` + `Be Vietnam Pro` + `JetBrains Mono` self-hosted; `line-height >= 1.5` (dense `1.25` + F1 headroom); sàn `>= 12px`; 100% `tabular-nums`. |
| **C2** | **Role Shell, Layout & Anti-Paper** | Dùng sidebar cho `CANDIDATE`; lồng hộp `>= 3` lớp; hộp trắng viền mảnh trên nền nhạt; tràn ngang `375px`; filter lệch hàng khi có lỗi. | Responsive không tràn nhưng vẫn phẳng kiểu giấy hoặc thiếu phân cấp CTA chính. | `TopNav` + `MobileBottomNav`/`MobileDrawer` cho Candidate/Public; `ConsoleSidebar` (`17.5rem`) cho HR/Staff/Mentor/Admin; lồng hộp `<= 2` cấp; `Delta L* >= 4.0` + `--rj-shadow-1`; filter top-aligned. |
| **C3** | **Color, Contrast & Error Separation** | Gradient tím-xanh; dùng bảng màu xanh dương cũ hoặc màu thô ngoài token; gộp chung màu lỗi/xóa với đỏ thương hiệu; `< 4.5:1` / `< 3.0:1`. | Đủ tương phản 4.5:1 nhưng thiếu tách biệt màu lỗi/hủy hoặc thiếu Dark Mode surface stepping. | Direction A Red (`#C8161D` / `#FF5C62`), Emerald (`#047857` / `#34D399`), Vermilion Error (`#B42318` / `#FCA5A5` + icon + `"Lỗi:"`), Burgundy Destructive (`#881337` / `#FDA4AF` outline), 100% pass `compute-contrast.mjs`. |
| **C4** | **Iconography & Zero Emoji** | Có emoji trong UI/docs; import `lucide-react`/raw `<svg>`; thiếu `aria-label` cho nút icon. | Có `<Icon />` nhưng thiếu nhất quán kích thước hoặc thiếu nhãn a11y. | 100% `<Icon name=... />` (lưới 24px, nét 2px round), zero emoji, đầy đủ `aria-hidden` / `aria-label`. |
| **C5** | **Purposeful Motion** | Bounce/wiggle; animate `width`/`height`; thiếu `prefers-reduced-motion`; `CLS > 0`. | Chuyển động gọn nhưng chưa có `linear()` springs hoặc `100ms` reduced-motion cross-fade. | Compositor-only, 3 preset `linear()`, đúng ngân sách Rule 09 & Showcase Tier, `CLS = 0`, `0.001ms` + `100ms` fade ở reduced motion. |
| **C6** | **Authentic Data & Copy** | Bịa số liệu/logo/công ty; hiển thị `"Độ phù hợp"` ở Job Detail; giấu `missingSkills`; dead control; lộ DTO/developer notes. | Copy tiếng Việt đúng nhưng còn chung chung hoặc thiếu nhãn `"Sắp ra mắt"` rõ ràng. | 100% dữ liệu API thật, tiếng Việt đầy đủ dấu, `CompanyAvatar` monogram thật, `"Sắp ra mắt"` trung thực, zero dead controls. |

---

## 11. Direction A Design Research Summary & Palette Rationale

### 11.1. Tổng hợp Bằng chứng Tham chiếu (Phase 1 `RESEARCH.md`)

Thiết kế Direction A (**Rikkei Vivid Career**) được dẫn chứng trực tiếp từ kiểm chứng `/browser` thực tế trên các nhóm sản phẩm:

1. **Nền tảng Tuyển dụng Hiện đại (`TopCV`, `ITviec`, `VietnamWorks`, `Wellfound`)**: Nền canvas xám sáng tách rõ thẻ trắng bo `10px` có bóng đổ nhẹ (`--rj-shadow-1`), thanh tìm/lọc gọn, nhấn mạnh mức lương bằng màu Emerald thay vì trùng màu CTA chính, tiêu đề mục có thanh accent trái `4px`, và màn hình Job Detail 2 cột (Main JD + Aside sticky hành động `"Ứng tuyển"`).
2. **Console Vận hành & Token Phân tầng (`Retool`, `IBM Carbon`, `GitHub Primer`, `Material Design 3`, `GOV.UK`, `Adobe Spectrum`, `Ant Design`)**:
   - Thang bề mặt Dark Mode theo **Optical Depth** (`#0A111E` -> `#101829` -> `#182338` -> `#0E1626` inset -> `#212E47` elevated), cấm nền đen tuyền `#000000` và chữ trắng tinh `#FFFFFF` để tránh quầng sáng loạn thị (Halation).
   - Hiệu chỉnh Dark Hero Panel từ `#111A2B` sang `#101829` để `<BrandMark />` đỏ `#C8161D` đạt `3.03:1 >= 3.0:1` trên cả panel lẫn canvas (`3.23:1`), cộng thêm viền sáng `1px` `rgba(255, 255, 255, 0.15)`.
   - Phân tách 3 tầng ý nghĩa cho sắc đỏ: **Brand Red (`#C8161D`/`#FF5C62`)** cho tiến triển tích cực, **Vermilion Error (`#B42318`/`#FCA5A5`)** + icon + viền + tiền tố `"Lỗi:"` cho cảnh báo lỗi, và **Burgundy Destructive (`#881337`/`#FDA4AF`)** dạng outline/subtle cho hành động hủy/xóa.
3. **Điều hướng Di động (`CareerLink`, `TopDev`, `Glints`)**: Thanh Bottom Nav tối đa 4 tab cốt lõi + nút `"Thêm"` mở drawer có tiêu điểm giữ gọn trải nghiệm một tay trên `375x812` mà không biến header thành 3 hàng chồng chéo.

### 11.2. Bảng Ý tưởng Bị Từ chối & Lý do Bác bỏ (Direction A)

| # | Ý Tưởng Bị Từ Chối | Lý Do Bác bỏ Kỹ thuật & Công thái học |
|---|---|---|
| **1** | **Giữ Bảng màu Xanh Dương Cũ và Đóng khung Đỏ Chỉ trong Logo** | Làm mất bản sắc thương hiệu Rikkei và không giải quyết cảm giác "tài liệu văn phòng" phẳng lì; thay bằng Direction A Red Primary có kiềm chế và tách màu lỗi/hủy riêng. |
| **2** | **Ép `CANDIDATE` Dùng Sidebar Trái Quản trị Trên Desktop** | Phá vỡ trải nghiệm quen thuộc của người tìm việc (`D2`), lãng phí chiều ngang và gây chồng 3 hàng header trên `375px`. |
| **3** | **Dùng Chung Một Màu Đỏ Đặc Cho CTA Chính, Lỗi Và Nút Xóa** | Gây nhầm lẫn nhận thức nghiêm trọng (`D1`/WCAG 1.4.1); giải quyết bằng tách sắc độ Vermilion (lỗi + icon + `"Lỗi:"`) và Burgundy outline (hủy/xóa). |
| **4** | **Dùng Nền Đen Tuyền `#000000` + Chữ `#FFFFFF` Trong Dark Mode** | Gây halation/chói lóa với người dùng loạn thị; cố định nền Canvas `#0A111E`, Card `#182338`, Chữ `#F1F5F9`. |
| **5** | **Thêm Khối Giả Lập / `"Độ phù hợp"` Khi API Không Có Dữ Liệu** | Vi phạm `D4` và Điều kiện Gate A #4 (`JobDetail` DTO không có `score`); dùng dữ liệu API thật và `CompanyAvatar` monogram từ `companyName`. |

---

## 12. Shared UI Primitives (`frontend/src/shared/components/` & `components.css`)

Toàn bộ thành phần dùng chung tuân thủ 100% biến `--rj-*` (Check 9), không chứa màu thô, đặt tại `frontend/src/shared/components/` + `frontend/src/shared/styles/components.css`, và được `frontend/src/main.tsx` hợp nhất cùng toàn bộ stylesheet tính năng vào **1 bundle CSS sản xuất duy nhất** (`dist/assets/index-*.css` = `203,836 B` thô / `30.76 kB` Vite gzip / **`30,494 B` Node `zlib.gzipSync` level 9 `<= 30,720 B`**; Entry JS = **`299,188 B` thô / `90.19 kB` Vite gzip / `89,130 B` level 9 `<= 105 kB`**):

1. **`Select.tsx` & `Select.css`**: WAI-ARIA APG Select-Only Combobox / Listbox render qua `createPortal(..., document.body)` với `--rj-z-popover` (`1500`), hỗ trợ tìm tiền tố tiếng Việt có dấu/không dấu (~500ms), lật lên trên khi thiếu chỗ dưới `< 200px`, đồng bộ `.rj-select-value` với F1 headroom và giữ duy nhất một tiền tố `"Lỗi:"`.
2. **`Avatar.tsx` (`CompanyAvatar` & `UserAvatar`)**: Render chữ cái đầu (`getInitials` chuẩn `vi-VN`) cùng bảng màu xác định 6 tông (`--rj-avatar-0-bg`, `--rj-avatar-0-text`, `--rj-avatar-0-border`, `--rj-avatar-1-bg`, `--rj-avatar-1-text`, `--rj-avatar-1-border`, `--rj-avatar-2-bg`, `--rj-avatar-2-text`, `--rj-avatar-2-border`, `--rj-avatar-3-bg`, `--rj-avatar-3-text`, `--rj-avatar-3-border`, `--rj-avatar-4-bg`, `--rj-avatar-4-text`, `--rj-avatar-4-border`, `--rj-avatar-5-bg`, `--rj-avatar-5-text`, `--rj-avatar-5-border`; `CR >= 6.84:1` Light và `>= 7.14:1` Dark); chỉ render `<img>` khi có `imageUrl` hợp lệ và tự fallback về monogram khi lỗi tải ảnh. Hình dạng: `company` (`--rj-radius-lg`), `user` (`--rj-radius-full`), cỡ `sm` (`2rem`), `md` (`2.5rem`), `lg` (`3.5rem`).
3. **`SalaryChip.tsx`**: Hiển thị `salaryRange` bằng `.rj-salary-chip` với `--rj-color-positive-bg`, `--rj-color-positive-text`, `--rj-color-positive-border` (`#047857` Light / `#34D399` Dark), `.rj-tabular-nums`, và `<Icon name="banknote" size={16} />`; fallback trung thực `"Thỏa thuận"` dạng trung tính khi trống.
4. **`MatchScoreBadge.tsx`**: Hiển thị điểm tương thích `0–100` (`.rj-tabular-nums`) phân 3 mức (`>= 80`: `--rj-color-positive-bg` / `--rj-color-positive-text` / `--rj-color-positive-border` `"Phù hợp cao"`; `60–79`: `--rj-color-status-info-bg` / `--rj-color-status-info-text` / `--rj-color-status-info-border` `"Khá phù hợp"`; `< 60`: `--rj-color-status-warning-bg` / `--rj-color-status-warning-text` / `--rj-color-status-warning-border` `"Cần bổ sung"`), luôn kèm văn bản (dạng `"{score}% · {label}"`) và không bao giờ che giấu `missingSkills`.
5. **`PageHeader.tsx`**: Header chuẩn mỗi trang với `breadcrumb`, `kicker` (màu `--rj-color-brand-primary`), `<h1>`/`<h2>` `.rj-page-title`, `subtitle`, và slot `actions` chứa tối đa 1 CTA chính.
6. **`SectionTitle.tsx`**: Tiêu đề phân mục với thanh nhấn trái `4px solid var(--rj-color-brand-primary)`, bộ đếm `.rj-section-title-count` (`tabular-nums`), `subtitle`, và `actions`.
7. **`ListSkeleton.tsx`**: Skeleton `variant="card"` | `"table-row"`, `role="status"`, `aria-busy="true"`, bảo toàn hình học đích (`CLS = 0`).
8. **`EmptyState.tsx`**: Trạng thái rỗng (`role="status"`), icon khung brand tint nhạt, tiêu đề mặc định `headingLevel = 2` (`1 | 2 | 3 | 4 | 'none'`), mô tả và CTA/reset tùy chọn.
9. **`ErrorState.tsx`**: Cảnh báo lỗi chuẩn (`role="alert"`), `<Icon name="alert-circle" />`, border trái `3px`, nền `--rj-color-status-danger-bg`, tiêu đề mặc định `headingLevel = 2` (`1 | 2 | 3 | 4 | 'none'`), tiền tố `"Lỗi:"` và nút `"Thử lại"`.
10. **`Pagination.tsx`**: Thanh phân trang `aria-label="Phân trang"`, `aria-current="page"`, nút trang tối thiểu `>= 24x24px` desktop (`2rem` / `1.857143rem` dense) và `44px` (`2.75rem`) dưới `1024px`.
11. **Hệ thống Modal Hợp nhất (`.rj-dialog*`)**: `.rj-dialog-backdrop`, `.rj-dialog`, `.rj-dialog-header`, `.rj-dialog-header-main`, `.rj-dialog-title`, `.rj-dialog-subtitle`, `.rj-dialog-body`, `.rj-dialog-actions`, `.rj-dialog-close`, `.rj-unsaved-dialog`, `.rj-unsaved-dialog-icon` — thay thế các modal cục bộ (`StatusTransitionModal`, `AddInterviewRoundModal`, `UpdateRoundModal`, `ManualOverrideDialog`, `AiLogDetail`, `UnsavedChangesContext`, `StandaloneLeaveModal`, `SubmitConfirmModal`), render qua `createPortal(..., document.body)` với `--rj-z-modal-backdrop` (`1300`) / `--rj-z-modal` (`1400`) và `useScrollLock`.
12. **Lưới Chỉ số & Bố cục Dùng chung (`.rj-metrics-strip`, `.rj-facts-grid`, `.rj-grid-8-4`)**: `.rj-metrics-strip` (`--2`, `--4`) cho dải KPI dữ liệu thật; `.rj-facts-grid` + `.rj-fact-box` / `.rj-fact-icon` / `.rj-fact-label` / `.rj-fact-value` cho ô thông tin có icon; `.rj-grid-8-4` và `.rj-detail-rail-grid` cho bố cục 2 cột desktop tự gập 1 cột `< 1024px`; kèm utility layout `.rj-stack-*`, `.rj-row`, `.rj-row-between`, `.rj-row-start`, `.rj-list-reset`, `.rj-min-w-0`.
13. **Ngăn kéo, Tab & Bảng Dữ liệu Hợp nhất (`.rj-drawer*`, `.rj-tabs`, `.rj-data-table*`)**: `.rj-drawer-backdrop` / `.rj-drawer` (`--rj-z-drawer-backdrop` `1200`, `--rj-z-drawer` `1250`), `.rj-tabs` / `.rj-tab` (`[aria-selected="true"]`, hỗ trợ phím mũi tên và không chứa số đếm giả), và `.rj-table-wrap > table.rj-data-table` (kèm `.rj-data-table--compact` và hàng dense `2.642857rem` = `37px` dưới `14px` root).
14. **Hệ thống Primitive Console & Quy trình Part 2 (`components.css`)**:
    - **Command Header & KPI Ribbon**: `.rj-cmd-header`, `.rj-cmd-header-main`, `.rj-cmd-kicker`, `.rj-cmd-title`, `.rj-cmd-sub`, `.rj-cmd-actions` thay thế hero `"Chào mừng..."` trên bảng điều khiển `HR`/`STAFF`/`MENTOR`/`ADMIN`; đi kèm `.rj-kpi-ribbon` (`.rj-kpi-cell`, `.rj-kpi-label`, `.rj-kpi-val` `tabular-nums`, `.rj-kpi-meta`) chỉ hiển thị số liệu DTO thật.
    - **Docked Panel, Tabs, Toolbar & Sticky Bar**: `.rj-docked-panel` (`.rj-docked-panel-head`, `.rj-docked-panel-title`, `.rj-docked-panel-body`), `.rj-docked-tabs` / `.rj-docked-tab` (`min-height: 2.75rem` `< 1024px`), `.rj-docked-toolbar`, và `.rj-sticky-bar` / `.rj-sticky-pane`.
    - **Split Console & Inspector Rail**: `.rj-split-console` (`.rj-split-65-35`, `.rj-split-62-38`, `.rj-split-50-50`, `.rj-split-inspector-right`, `.rj-split-settings-nav`, tự động xếp 1 cột `<= 1023px`) và `.rj-inspector-rail` (`.rj-spec-dl`, `.rj-spec-row`).
    - **Workflow Shell, Auth Stepper & Diagnostic Strip**: `.rj-workflow-shell`, `.rj-auth-topbar` / `.rj-auth-topbar-inner`, `.rj-auth-stepper-bar` / `.rj-auth-stepper-node` (`.is-current`, `.is-done`) cho các luồng xác thực tập trung; `.rj-diagnostic-strip` (`.rj-diagnostic-head`, `.rj-diagnostic-code`, `.rj-diagnostic-grid`, `.rj-diagnostic-cell`, `.rj-diagnostic-foot`) cho `/403`.
15. **Sàn chữ `>= 12px` trên SVG & Stepper (`UsageChart`, `F6`) + Mục tiêu Chạm `44px` (`F8`)**:
    - **`UsageChart` (`frontend/src/features/ai/admin/UsageChart.tsx`, `aiAdmin.css`)**: Bọc `<svg className="ai-usage-chart" viewBox="0 0 760 220">` trong `.ai-usage-chart-wrap` (`container-type: inline-size; width: 100%;` chỉ bật trong `@media (min-width: 1024px) and (pointer: fine)`); `.ai-usage-chart text` đặt `12px` mặc định, `28px` dưới `@media (max-width: 600px)`, và `14px` trên desktop `>= 1024px` (tuyệt đối không hạ `< 12px`).
    - **F6 `.rec-card-stepper-node` (`recruitment.css`)**: Cố định `width: 1.375rem; height: 1.375rem; min-width: 1.375rem; font-size: var(--rj-text-xs);` (`max(0.75rem, 12px)`), bảo đảm sàn `>= 12px` trên cả desktop (`87.5%`) lẫn mobile (`100%`).
    - **F8 Sidebar Target `44px` (`identity.css`)**: Dưới `@media (max-width: 1023px), (pointer: coarse)`, cả `.rj-dashboard` và `.rj-dashboard[data-density='dense']` đặt `--rj-density-nav-item-min-h: 2.75rem` (`44px`, biến cục bộ của `identity.css`), bảo đảm liên kết sidebar thu gọn tại `768px` đạt vùng chạm tối thiểu `>= 44px`.

---

## 13. Button System, Card Density Tiers, Badge Taxonomy & Localized Labels

### 13.1. Hệ thống Nút Bấm (Button System — `components.css` & `identity.css`)

- **Nút Chính (`.rj-btn-primary`)**: Nền `--rj-color-brand-primary` (`#C8161D` / `#FF5C62`), chữ `--rj-color-text-inverse` (`#FFFFFF` / `#0A111E`), hover `--rj-color-brand-primary-hover`. Tối đa 1 CTA chính mỗi màn hình hoặc cụm thẻ.
- **Nút Phụ (`.rj-btn-secondary`)**: Nền `--rj-color-surface-card`, chữ `--rj-color-text-primary`, viền `--rj-color-border-interactive`.
- **Nút Nhẹ / Yên tĩnh (`.rj-btn-quiet`)**: Nền trong suốt, hover `--rj-color-surface-subtle`.
- **Nút Hủy / Nguy hiểm (`.rj-btn-destructive`)**: Nền subtle `--rj-color-destructive-bg`, chữ `--rj-color-destructive-text` (`#881337` / `#FDA4AF`), viền `--rj-color-destructive-border`, kèm icon hành động và hộp thoại xác nhận; tách biệt khỏi nút chính đỏ và banner lỗi Vermilion.
- **Kích thước theo Mật độ**: `min-height: var(--rj-density-button-height)` (`44px` dưới `1024px` & `pointer: coarse`; `~38.5px` desktop airy; `34px` desktop dense; `.rj-btn-sm` `2rem` = `28px >= 24px` trên desktop fine-pointer và `44px` dưới `1024px`).

### 13.2. Phân tầng Thẻ & Khối Bề Mặt (`.rj-surface-card` Tiers)

| Biến thể / Ngữ cảnh | Token Bán kính & Nền | Bóng đổ & Hành vi |
|---|---|---|
| **`.rj-surface-card` (Mặc định)** | `--rj-radius-card` (`0.625rem`) / `--rj-radius-lg`, nền `--rj-color-surface-card`, viền `--rj-color-border-subtle` | `--rj-shadow-1`; đệm `--rj-density-card-padding` (`1.5rem` Airy / `1rem` Dense) |
| **`.rj-surface-card--elevated`** | `--rj-radius-card`, nền `--rj-color-surface-elevated` | `--rj-shadow-2` |
| **`.rj-surface-card--interactive`** | `--rj-radius-card`, nền `--rj-color-surface-card` | Hover nâng `translateY(-2px)` + `--rj-shadow-2` (bọc `@media (hover: hover)`); press `scale(0.99)` |
| **`.rj-surface-card--inset`** | `--rj-radius-lg`, nền `--rj-color-surface-input`, viền `--rj-color-border-hairline` | `box-shadow: none` (vùng lún bên trong thẻ, giữ lồng hộp `<= 2` cấp) |

### 13.3. Hệ thống Badge & Chip (`.rj-badge-*`)

- **Pill Badges (`--rj-radius-full`, `font-weight: 600`–`700`, `min-height: 1.5rem`)**: `.rj-badge-brand`, `.rj-badge-success`, `.rj-badge-warning`, `.rj-badge-error`, `.rj-badge-info`, `.rj-badge-neutral`, `.rj-badge-destructive`, `.rj-role-badge`.
- **Role Badges (Light Mode alpha `0.09` -> `CR >= 4.5:1` trên cả `#FFFFFF` lẫn `#F0F2F5`)**: `CANDIDATE` (`#0369A1`), `HR` (`#065F46`), `MENTOR` (`#7E22CE`), `STAFF` (`#92400E`), `ADMIN` (`#881337`).

### 13.4. Chuẩn hóa Nhãn Vai trò & Trạng thái (`frontend/src/shared/i18n/enumLabels.ts`)

| Mã nội bộ | Nhãn hiển thị UI | Ghi chú |
|---|---|---|
| `HR` / `MENTOR` | `"HR"` / `"Mentor"` | Giữ nguyên thuật ngữ chuyên ngành |
| `CANDIDATE` / `STAFF` / `ADMIN` | `"Ứng viên"` / `"Nhân viên"` / `"Quản trị viên"` | Việt hóa đầy đủ dấu |
| `ACTIVE` / `LOCKED` / `MUST_CHANGE_PASSWORD` | `"Đang hoạt động"` / `"Đã khóa"` / `"Yêu cầu đổi mật khẩu"` | Trạng thái tài khoản & công ty |
| Unknown / empty / null | `"Không xác định"` | Tuyệt đối không hiển thị `"N/A"` hay enum thô |

---

## 14. App Shell & Role-Based Navigation Architecture

### 14.1. Cấu trúc Phân nhánh Theo Vai trò (`SharedAppLayout.tsx` — `D2`)

```text
Skip Link ("Bỏ qua tới nội dung chính")
├── NHÓM A: PUBLIC & CANDIDATE (Không dùng aside.rj-sidebar)
│   ├── Header TopNav (sticky, --rj-header-height: 3.5rem, --rj-color-surface-sticky)
│   │   ├── <BrandMark /> -> /candidate
│   │   ├── Desktop >= 1024px: <nav aria-label="Điều hướng theo vai trò"> ("Trang chủ" + 6 mục roleMenuConfig.ts)
│   │   └── UserAvatar + Role Badge + ThemeSwitch + Đăng xuất
│   ├── <main id="main-content" tabIndex={-1}> (max-width: 1360px desktop / 1200px < 1024px)
│   └── Mobile / Tablet < 1024px:
│       ├── Fixed MobileBottomNav (--rj-bottom-nav-height: 3.5rem, 4 tab chính + nút "Thêm")
│       └── Portaled MobileDrawer (role="dialog", aria-modal="true", focus trap, useScrollLock)
│
└── NHÓM B: HR, STAFF, MENTOR, ADMIN (ConsoleSidebar)
    ├── Slim Top Header (.rj-dashboard-nav, --rj-header-height: 3.5rem)
    └── .rj-dashboard-body
        ├── ConsoleSidebar (<aside class="rj-sidebar"> — 17.5rem mở rộng / 4.5rem thu gọn / 17.5rem drawer < 768px)
        │   ├── Toggle Button ("Thu gọn thanh điều hướng" / "Mở rộng thanh điều hướng")
        │   └── <nav aria-label="Điều hướng theo vai trò"> ("Trang chủ" + mục roleMenuConfig.ts)
        └── <main id="main-content" tabIndex={-1}> (max-width: 1360px desktop / 1200px < 1024px)
```

- **Chống cắt nhãn trong `ConsoleSidebar`**: Giữ `--rj-sidebar-width-expanded` ở **`17.5rem`** (`245px` ở desktop `87.5%`, `280px` ở `100%`) để mọi nhãn dài kèm pill `"Sắp ra mắt"` hiển thị đầy đủ trên `1024px` (khi mở), `1280px`, `1440px`, `1536px`, `1920px`, đồng thời giữ bảng Staff/HR không cuộn ngang ở `1440px` và `1536px`.
- **Bảo toàn Menu Thật**: `CANDIDATE` chỉ hiển thị đúng các mục từ `roleMenuConfig.ts` (`Trang chủ`, `Hồ sơ`, `Việc làm`, `Ứng tuyển`, `Lộ trình`, `Thực tập IOC`, `Trợ lý AI — Sắp ra mắt`); `STAFF` giữ đủ `"Ghép thực tập"` và `"Báo cáo"`.
- **Trang `403 Forbidden`**: Người dùng đã đăng nhập vẫn giữ đúng shell theo vai trò của mình, không lồng hai `<main>`.

### 14.2. Tokens & Trạng thái Tương tác của Shell

| Thành phần / Trạng thái | Light Mode Tokens | Dark Mode Tokens | Quy tắc Hành vi |
|---|---|---|---|
| **TopNav / Header Surface** | `--rj-color-surface-sticky` (`rgba(255,255,255,0.94)`), `--rj-color-border-subtle` | `--rj-color-surface-sticky` (`rgba(16,24,41,0.94)`), `--rj-color-border-subtle` | `z-index: var(--rj-z-sticky)` (`1100`), `min-height: var(--rj-header-height)` (`3.5rem`) |
| **Nav Item Active (`[aria-current="page"]`)** | `--rj-color-nav-active-bg` (`#FEECEF`), `--rj-color-nav-active-text` (`#8C0D12`), `--rj-color-sidebar-item-active-indicator` (`#C8161D`) | `--rj-color-nav-active-bg` (`#33141C`), `--rj-color-nav-active-text` (`#FF7D82`), `--rj-color-brand-primary` (`#FF5C62`) | Chỉ báo phi màu sắc: thanh nhấn `3px`, viền active hoặc gạch chân active, `font-weight: 700` |
| **ConsoleSidebar Surface & Border** | `--rj-color-sidebar-bg` (`#FFFFFF`), `--rj-color-sidebar-border` (`#64748B`) | `--rj-color-sidebar-bg` (`#182338`), `--rj-color-sidebar-border` (`#64748B`) | `--rj-sidebar-width-expanded: 17.5rem` / `--rj-sidebar-width-collapsed: 4.5rem` |
| **Nav Item Disabled (`"Sắp ra mắt"`)** | `--rj-color-sidebar-item-disabled-*`, `--rj-color-sidebar-soon-*` | `--rj-color-sidebar-item-disabled-*`, `--rj-color-sidebar-soon-*` | `aria-disabled="true"`, `tabIndex={-1}`, ngoài tab order, viền nét đứt |
| **Drawer & Backdrop** | `--rj-color-surface-elevated`, `--rj-color-surface-overlay` | `--rj-color-surface-elevated`, `--rj-color-surface-overlay` | `--rj-z-drawer` (`1250`) trên `--rj-z-drawer-backdrop` (`1200`), khóa cuộn qua `useScrollLock` |

### 14.3. Breakpoints, Density & Persistence

- **`localStorage` (`rj_sidebar_collapsed`)**: Áp dụng cho `ConsoleSidebar` (`HR`, `STAFF`, `MENTOR`, `ADMIN`) ở `>= 768px`, đọc/ghi an toàn trong `try/catch`, chỉ ghi khi người dùng chủ động nhấn nút thu gọn/mở rộng.
- **Role Density**: `CANDIDATE`, `MENTOR` giữ `[data-density="airy"]`; `HR`, `STAFF`, `ADMIN` dùng `[data-density="dense"]` + `html[data-vt-density="dense"]` lan tỏa xuống mọi portal trong `document.body`.

### 14.4. M1 Controls: Icon-Only Sidebar Toggle & Accessible Theme Switch

1. **Nút Thu gọn / Mở rộng `ConsoleSidebar`**: `<button type="button">` với `aria-expanded`, `aria-controls`, `2.75rem x 2.75rem` (`38.5px` desktop / `44px` `< 1024px` & `pointer: coarse`), `aria-label` động (`"Thu gọn thanh điều hướng"` / `"Mở rộng thanh điều hướng"`), tooltip `Escape` không dời focus.
2. **Công tắc Chủ đề (`ThemeSwitch.tsx`)**: `<button type="button" role="switch" aria-checked={isDark} aria-label="Chế độ tối">` với nhãn tiếp cận cố định, giữ nguyên `data-theme` và chuyển đổi `startThemeTransition`.

### 14.5. Overlay Layering & Root Scroll Lock Contract

1. **Portal Stacking Contract**: Vì `<main className="rj-dashboard-content">`, `.rj-dashboard-nav` và `.rj-sidebar` giữ `view-transition-name`, mọi modal (`ApplyDialog`, `WithdrawDialog`), `MobileDrawer` và `.rj-select-listbox` **bắt buộc** render qua `createPortal(..., document.body)` và dùng biến `--rj-z-*` (`--rj-z-sticky < --rj-z-drawer-backdrop < --rj-z-drawer < --rj-z-modal-backdrop < --rj-z-modal < --rj-z-popover < --rj-z-toast < --rj-z-skip-link`).
2. **Root Scroll Lock (`html[data-scroll-locked="true"]`)**: Nghiêm cấm sửa `document.body.style.overflow`. Mọi modal và drawer dùng `useScrollLock(locked)` (`frontend/src/shared/hooks/useScrollLock.ts`), `html { scrollbar-gutter: stable; }`, `html[data-scroll-locked="true"] { overflow: hidden; overscroll-behavior: none; }`, kết hợp `overscroll-behavior: contain` và `touch-action: none` trên backdrop.
