# Multi-Breakpoint Screenshot Review Protocol (Direction A)

This protocol defines the verification procedure for inspecting visual fidelity, role-based shell geometry, and responsive integrity across all standardized viewports in both Light and Dark themes:

- `375 x 812 px` (Mobile Portrait — baseline before/after & touch target check)
- `768 x 1024 px` (Tablet Portrait)
- `1024 x 768 px` (Compact Desktop — `87.5%` scale engages; `ConsoleSidebar` collapsed by default, also test expanded)
- `1280 x 800 px` (Standard Desktop — `ConsoleSidebar` expanded by default)
- `1440 x 900 px` (Wide Screen)
- `1536 x 730 px` (Owner Primary Desktop Viewport — baseline before/after)
- `1920 x 1080 px` (Full HD Wide Desktop)

---

## 1. Mechanical Horizontal Overflow Invalidation Check

A view FAILS immediately if horizontal scrolling is detected at any breakpoint (`scrollWidth > clientWidth`).

```javascript
const scrollWidth = document.documentElement.scrollWidth;
const clientWidth = document.documentElement.clientWidth;
if (scrollWidth > clientWidth) {
  throw new Error(`FAIL: Horizontal scroll detected! scrollWidth (${scrollWidth}px) > clientWidth (${clientWidth}px)`);
}
```

---

## 2. Role-Specific Shell & Regression Checks

1. **Public & `CANDIDATE` Views**:
   - `>= 1024px`: Verify horizontal sticky `TopNav` renders cleanly in one row with zero `aside.rj-sidebar`, and `/login` tab `"Tài khoản doanh nghiệp"` fits on one line at `1536x730`.
   - `< 1024px` (`375x812`, `768x1024`): Verify `MobileBottomNav` (`56px`, 4 core tabs + `"Thêm"`) does not obscure focused elements (`scroll-padding-bottom`), `MobileDrawer` traps and restores focus, and all buttons/inputs are `>= 44px`.
2. **`HR`, `STAFF`, `MENTOR`, `ADMIN` Views**:
   - `1024px` (expanded & collapsed), `1280px`, `1440px`, `1536x730`, `1920px`: Verify `ConsoleSidebar` (`17.5rem` expanded) renders `"Ghép thực tập"` + `"Sắp ra mắt"` without ellipsis truncation, dense rows stay `36-38px` (`<= 44px` 2-line) with 0px inner table scroll at `1440px`/`1536px`, and `.rj-filter-bar` inputs remain horizontally aligned even when inline field validation errors are visible.

---

## 3. Manual / `/browser` Inspection Checklist

1. Inspect every routed screen and state (loading, empty, error, dialogs, drawers, select dropdowns, mobile menus) across Light and Dark modes at `375`, `768`, `1024` (sidebar expanded & collapsed), `1280`, `1440`, `1536x730`, and `1920px`.
2. Test real interactions: left click, right click, double click, full-page scroll, keyboard-only Tab/Shift+Tab/Enter/Space/Escape, hover states, form input (valid, invalid, empty, very long, pasted), back/forward/reload, and expired session.
3. Verify visual proofs in the designated evidence directory (`%TEMP%\uiux-redesign-evidence` or `docs/uiux-redesign/pr-screenshots/` when capturing PR proofs); report any unverified metric or uncaptured screenshot honestly as `NOT VERIFIED` / `NOT CAPTURED`.
