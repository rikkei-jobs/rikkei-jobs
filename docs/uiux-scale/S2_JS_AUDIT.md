# S2 Exhaustive JavaScript, TypeScript, and SVG Pixel Audit — Round UIUX-SCALE

- **Branch**: `feature/uiux-compact-scale` (Step 1 base `816a7d0`)
- **Scope**: Exhaustive audit of every JavaScript/TypeScript pixel constant, runtime pixel measurement, SVG coordinate/attribute, and inline `style={{...}}` pixel/font-size value across `frontend/src/` (excluding unit test fixtures), per `PROMPT_UISCALE_EN.txt` Decision **S2** and **S11**.
- **Step 1 Rule**: With root `font-size: 100%` (`1rem = 16px`) everywhere in Step 1, inline spacing `px` strings are converted to exact `rem` equivalents (`px / 16`) so Step 1 produces `0px` visual difference while enabling automatic proportional scaling under Step 2 (`S1` `87.5%` desktop root). Viewport-coordinate constants, breakpoints, `<BrandMark />` / `<Icon />` pixel attributes, and SVG `viewBox` user-space coordinates remain in `px` / SVG user units.

## 1. Summary of Decisions

| Category | Audited Items | Step 1 Action |
|---|---:|---|
| Inline TSX `style={{...}}` spacing strings | 16 properties across 6 files | **CONVERT to `rem`** (`0.25rem`, `0.5rem`, `1rem`, `1.5rem`, `4rem`, `8.75rem`) |
| Inline TSX `style={{ fontSize }}` | 1 property (`ForgotPasswordPage.tsx:77`) | **DEFER to Step 2 (S3)** (`0.8125rem` -> `var(--rj-text-code)` with `12px` floor) |
| `Select.tsx` portal viewport constants | 4 constants (`8`, `4`, `280`, `200`) | **KEEP `px`** (compared against `getBoundingClientRect()` & `innerWidth`/`innerHeight` CSS px) |
| `SharedAppLayout.tsx` breakpoints & indicator | 2 breakpoints (`767`, `1280`) + runtime `offsetTop`/`offsetHeight` (`+4`, `-8`, `>=16`) | **KEEP `px`** (S2 keeps breakpoints in `px`; active indicator tracks runtime item CSS px) |
| `BrandMark.tsx` & `Icon.tsx` SVG dimensions | `BrandMark` (`size = 32`, `24`/`32`), `Icon` (`size = 24`, `13..48`) | **KEEP `px` attributes** (unit tests assert literal `px` / numeric SVG attributes) |
| `CompetencyRadarVisual.tsx` SVG coordinates | `viewBox="0 0 480 320"`, `CX=240`, `CY=155`, `MAX_R=105`, axes, `r="26"`, `r="14"`, `Icon size={14}` | **KEEP SVG user units** (no chart redesign; desktop rendered label size governed by S11) |
| `UsageChart.tsx` SVG coordinates | `viewBox="0 0 760 220"`, `x`/`y` scales (`44`, `680`, `180`, `140`, `724`, `208`, `r="4"`) | **KEEP SVG user units** (no chart redesign; desktop label `font-size` governed by S11) |
| `motion.ts` & `scrollLock.ts` runtime geometry | `getBoundingClientRect()`, `circle(...px)`, `SCROLL_BOUNDARY_TOLERANCE_PX = 1` | **KEEP `px`** (runtime DOM/viewport CSS pixel coordinates and 1px scroll tolerance) |
| Dynamic percentage / unitless inline styles | 5 occurrences (`EvaluationScoreItem`, `SkillItem`, `CandidateHomePage`, `ApplicationProgressStepper`) | **KEEP `%` / unitless** (no `px` dependency) |
| `scrollIntoView` & CSS `scroll-margin-top` hooks | 2 calls (`Select.tsx:565`, `MentorEvaluationWorkspace.tsx:850`) | **KEEP** (delegates clearance to CSS `scroll-margin-top` tokens in `rem` / `var(--rj-header-height)`) |

---

## 2. Detailed Line-by-Line Audit Matrix

### 2.1 Inline TSX `style={{...}}` Spacing & Typography (Converted or Deferred)

| # | File & Line | Original Code / Value | S2 Decision | Rationale & Contract Check |
|---|---|---|---|---|
| 1 | `features/identity/pages/ForgotPasswordPage.tsx:63` | `style={{ margin: '4px 0 0 0' }}` | **CONVERT to `rem`** (`'0.25rem 0 0 0'`) | Exact `4px` at 100% root; scales proportionally at `87.5%` in Step 2. |
| 2 | `features/identity/pages/ForgotPasswordPage.tsx:77` | `style={{ fontSize: '0.8125rem', color: 'var(--rj-color-text-secondary)', margin: 0 }}` | **DEFER to Step 2 (S3)** | Already `rem`; at `87.5%` root `0.8125rem` renders `11.375px < 12px`, so Step 2 updates it to `max(0.8125rem, 12px)` token while keeping Step 1 `0px` diff. |
| 3 | `features/identity/pages/ForgotPasswordPage.tsx:92` | `style={{ marginTop: '24px' }}` | **CONVERT to `rem`** (`'1.5rem'`) | Exact `24px` at 100% root; scales cleanly at `87.5%`. |
| 4 | `features/identity/pages/ForgotPasswordPage.tsx:147` | `style={{ textAlign: 'center', marginTop: '8px' }}` | **CONVERT to `rem`** (`'0.5rem'`) | Exact `8px` at 100% root; scales cleanly at `87.5%`. |
| 5 | `features/identity/pages/ForgotPasswordPage.tsx:151` | `style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}` | **CONVERT to `rem`** (`'0.25rem'`) | Exact `4px` at 100% root; scales cleanly at `87.5%`. |
| 6 | `features/identity/pages/ResetPasswordPage.tsx:83` | `style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}` | **CONVERT to `rem`** (`'0.25rem'`) | Exact `4px` at 100% root; scales cleanly at `87.5%`. |
| 7 | `features/identity/pages/ResetPasswordPage.tsx:108-109,116` | `width: '64px'`, `height: '64px'`, `margin: '0 auto 16px'` | **CONVERT to `rem`** (`'4rem'`, `'4rem'`, `'0 auto 1rem'`) | Exact `64px` icon circle & `16px` margin at 100% root; scales proportionally with `<Icon size={32} />` context. |
| 8 | `features/identity/pages/ResetPasswordPage.tsx:127` | `style={{ marginTop: '24px' }}` | **CONVERT to `rem`** (`'1.5rem'`) | Exact `24px` at 100% root. |
| 9 | `features/identity/pages/ResetPasswordPage.tsx:214,218` | `marginTop: '8px'`, `gap: '4px'` | **CONVERT to `rem`** (`'0.5rem'`, `'0.25rem'`) | Exact `8px` and `4px` at 100% root. |
| 10 | `features/identity/pages/SsoCallbackPage.tsx:114` | `margin: '0 auto 16px'` | **CONVERT to `rem`** (`'0 auto 1rem'`) | Exact `16px` at 100% root. |
| 11 | `features/identity/pages/SsoCallbackPage.tsx:174-175,182` | `width: '64px'`, `height: '64px'`, `margin: '0 auto 16px'` | **CONVERT to `rem`** (`'4rem'`, `'4rem'`, `'0 auto 1rem'`) | Exact `64px` error icon circle & `16px` bottom margin at 100% root. |
| 12 | `features/identity/pages/SsoCallbackPage.tsx:193` | `style={{ textAlign: 'left', marginTop: '16px' }}` | **CONVERT to `rem`** (`'1rem'`) | Exact `16px` at 100% root. |
| 13 | `features/identity/pages/SsoCallbackPage.tsx:241` | `style={{ marginTop: '24px' }}` | **CONVERT to `rem`** (`'1.5rem'`) | Exact `24px` at 100% root. |
| 14 | `features/identity/pages/SsoCallbackPage.tsx:254-255,262` | `width: '64px'`, `height: '64px'`, `margin: '0 auto 16px'` | **CONVERT to `rem`** (`'4rem'`, `'4rem'`, `'0 auto 1rem'`) | Exact `64px` success icon circle & `16px` bottom margin at 100% root. |
| 15 | `features/identity/pages/ChangePasswordPage.tsx:204-205` | `gap: '8px'`, `marginTop: '8px'` | **CONVERT to `rem`** (`'0.5rem'`, `'0.5rem'`) | Exact `8px` at 100% root. |
| 16 | `features/identity/components/EnterpriseLoginForm.tsx:107` | `style={{ marginTop: '16px', textAlign: 'center' }}` | **CONVERT to `rem`** (`'1rem'`) | Exact `16px` at 100% root. |
| 17 | `features/identity/components/LockoutCountdown.tsx:42` | `style={{ fontWeight: 600, marginBottom: '4px' }}` | **CONVERT to `rem`** (`'0.25rem'`) | Exact `4px` at 100% root; `AuthRedesignM4.test.tsx` does not assert inline px here. |
| 18 | `features/identity/components/LockoutCountdown.tsx:48` | `style={{ minWidth: '140px', display: 'inline-flex', justifyContent: 'center' }}` | **CONVERT to `rem`** (`'8.75rem'`) | Matches `.rj-lockout-timer` (`8.75rem` in `identity.css`) at 100% root (`140px`) and scales cleanly with `1.5rem` monospace countdown timer under S1. |

### 2.2 Portal Positioning, Shell Breakpoints & Runtime Viewport Geometry (Kept in `px`)

| # | File & Line | Constant / Expression | Value | S2 Decision | Rationale & Contract Check |
|---|---|---|---|---|---|
| 19 | `shared/components/Select.tsx:56` | `VIEWPORT_PADDING` | `8` (`px`) | **KEEP `px`** | Viewport edge margin clamped against `documentElement.clientWidth` / `innerWidth` and `getBoundingClientRect()` (all CSS px). Tested literally in `Select.test.tsx:870-920` (`left >= 8`). |
| 20 | `shared/components/Select.tsx:57` | `PANEL_GAP` | `4` (`px`) | **KEEP `px`** | Gap between trigger `rect.bottom`/`rect.top` and portaled listbox in CSS px. Tested literally in `Select.test.tsx` (`top: '168px'`, `bottom: '84px'`). |
| 21 | `shared/components/Select.tsx:58` | `MAX_PANEL_HEIGHT` | `280` (`px`) | **KEEP `px`** | Maximum viewport-relative listbox panel cap in CSS px (`maxHeight <= 280` asserted in `Select.test.tsx`). |
| 22 | `shared/components/Select.tsx:59` | `MIN_SPACE_BELOW` | `200` (`px`) | **KEEP `px`** | Above/below flip threshold compared against `spaceBelow`/`spaceAbove` in CSS px (`Select.test.tsx` verifies flip boundary). |
| 23 | `shared/components/Select.tsx:466-500` | `computePosition()` (`rect.left`, `rect.width`, `top`, `bottom`, `maxHeight`) | CSS `px` | **KEEP `px`** | Dynamically reads live trigger `getBoundingClientRect()`, so when dense/airy control heights or root scale change trigger dimensions, portal width & vertical offset track automatically in CSS px. |
| 24 | `shared/components/Select.tsx:565` | `optionEl?.scrollIntoView?.({ block: 'nearest' })` | Scroll option | **KEEP** | Scrolls active option inside `.rj-select-listbox`; needs no pixel constant. |
| 25 | `features/identity/components/SharedAppLayout.tsx:49` | `MOBILE_BREAKPOINT_PX` | `767` (`px`) | **KEEP `px`** | S2 keeps media/JS breakpoints in `px`; synchronized with `@media (max-width: 767px)` in `identity.css` and tested in `SharedAppLayout.test.tsx`. |
| 26 | `features/identity/components/SharedAppLayout.tsx:50` | `DESKTOP_EXPANDED_MIN_PX` | `1280` (`px`) | **KEEP `px`** | S2 keeps breakpoints in `px`; controls default expanded vs collapsed sidebar at `1280px` (`SharedAppLayout.test.tsx`). |
| 27 | `features/identity/components/SharedAppLayout.tsx:374-378` | `nextTop = activeItem.offsetTop + 4`, `nextHeight = Math.max(16, activeItem.offsetHeight - 8)` | `4px`, `8px`, `16px` | **KEEP `px`** | Dynamic runtime measurement from rendered `activeItem.offsetTop`/`offsetHeight` (which follow `--rj-density-nav-item-min-h` in `rem`); stays vertically centered (`4px` inset top/bottom) at `44px`, `38.5px`, `36px`, and `31.5px` item heights. |
| 28 | `features/assessment/components/MentorEvaluationWorkspace.tsx:850` | `scrollTarget?.scrollIntoView?.({ block: 'start', behavior: 'instant' })` | Scroll option | **KEEP** | Relies on CSS `scroll-margin-top` (`mentorEvaluations.css:664,751,765`, `6rem` desktop / `14.5rem` mobile), which remains aligned with `--rj-header-height` (`3.5rem`). |
| 29 | `shared/utils/motion.ts:325-332,396` | `rect = triggerEl?.getBoundingClientRect()`, fallback `y = 28`, `clipPath: circle(... at ${x}px ${y}px)` | CSS `px` | **KEEP `px`** | Viewport-space circular View Transition reveal centered on `ThemeSwitch` button center (`28` is fallback `56 / 2` header center when trigger rect is absent). |
| 30 | `shared/utils/motion.ts:147,159,465-470` | `getBoundingClientRect()`, `window.innerHeight` | CSS `px` | **KEEP `px`** | FLIP layout delta and `observeInViewOnce` viewport intersection math in CSS px. |
| 31 | `shared/utils/scrollLock.ts:4,42-64,101-104` | `SCROLL_BOUNDARY_TOLERANCE_PX = 1` | `1` (`px`) | **KEEP `px`** | Sub-pixel scroll boundary tolerance for `scrollTop`/`scrollHeight` comparisons. |

### 2.3 BrandMark, Iconography & Scaled SVG Data Visualizations (Kept in `px` / User Units)

| # | File & Line | Attribute / Constant | Value | S2 Decision | Rationale & S11 Check |
|---|---|---|---|---|---|
| 32 | `shared/components/BrandMark.tsx:13,27-40` | `size = 32`, `viewBox="0 0 32 32"`, `width={size}`, `height={size}`, inline `width: ${size}px`, `height: ${size}px`, `rx="7"`, bars `32x32` user units | `32px` (Header / AuthEditorialLayout:86), `24px` (SharedAppLayout:475) | **KEEP `px`** | `BrandMark.test.tsx:22,38` explicitly asserts inline `style={{ width: '32px', height: '32px' }}` and `${size}px`. `24px` fits cleanly inside `49px` scaled desktop header (`3.5rem` at `87.5%`). |
| 33 | `shared/components/Icon.tsx:335,351-356` | `size = 24`, `viewBox="0 0 24 24"`, `width={size}`, `height={size}`, `strokeWidth="2"` (callers pass `13..48`) | `13..48` (`px` SVG attributes) | **KEEP numeric `px`** | `Icon.test.tsx:80` asserts numeric `width="32"` / `height="32"`. All icons (`13..24px`) fit comfortably inside `34px` dense controls and `38.5px` airy controls. |
| 34 | `features/identity/components/CompetencyRadarVisual.tsx:14-29,404,520-537` | `viewBox="0 0 480 320"`, `CX=240`, `CY=155`, `MAX_R=105`, `RADAR_AXES` coords, `<circle r="26" />`, `<circle r="14" />`, `<Icon size={14} />` | SVG user units | **KEEP user units** | S11 forbids chart redesign; SVG internal geometry stays `480x320`. Rendered `.rj-radar-label` CSS `font-size` (`identity.css:543`, `12px` in Step 1) scales with `svgWidth / 480` and will be evaluated live under S1/S11 in Step 2. |
| 35 | `features/ai/admin/UsageChart.tsx:18-19,41,48-68` | `viewBox="0 0 760 220"`, `x(i)=44 + i*680/(n-1)`, `y(c)=180 - (c/max)*140`, `x1=44`, `x2=724`, `text x=36/44/724 y=208`, `r="4"` | SVG user units | **KEEP user units** | S11 forbids chart redesign; SVG coordinate space stays `760x220`. `.ai-usage-chart text` CSS `font-size` (`aiAdmin.css:174`, `12px` in Step 1) will be tuned for S1/S11 in Step 2. |

### 2.4 Dynamic Percentage & CSS Custom Property Inline Styles (No `px` Conversion Needed)

| # | File & Line | Inline Style Expression | Unit | S2 Decision | Rationale |
|---|---|---|---|---|---|
| 36 | `features/candidate/components/EvaluationScoreItem.tsx:57` | ``style={{ width: `${percentage}%` }}`` | `%` | **KEEP `%`** | Percentage fill bar inside `.ce-progress-track`. |
| 37 | `features/candidate/components/SkillItem.tsx:43` | ``style={{ width: `${shownScore ?? 0}%` }}`` | `%` | **KEEP `%`** | Percentage fill bar inside `.sp-meter`. |
| 38 | `features/identity/pages/role-homes/CandidateHomePage.tsx:87` | ``style={{ transform: `scaleX(${scale})` }}`` | Unitless | **KEEP unitless** | Compositor-only `scaleX` progress transform (`0..1`). |
| 39 | `features/recruitment/components/ApplicationProgressStepper.tsx:68,95` | `'--rec-stepper-ratio': String(ratio)`, `'--rec-step-index': String(index)` | Unitless | **KEEP unitless** | Drives CSS `scaleX(var(--rec-stepper-ratio))` and stagger delay index. |
| 40 | `ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx`, `SsoCallbackPage.tsx`, `ChangePasswordPage.tsx`, `EnterpriseLoginForm.tsx` | `'--stagger-index': <n>` | Unitless | **KEEP unitless** | Animation stagger multiplier (`calc(100ms + var(--stagger-index, 0) * 60ms)`). |
