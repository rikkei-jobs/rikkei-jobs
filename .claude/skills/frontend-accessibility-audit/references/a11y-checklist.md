# Rikkei Jobs Accessibility (a11y) Verification Checklist

Compliant with WCAG 2.2 Level AA Standards.

---

## 1. Contrast Ratios (WCAG 1.4.3 & 1.4.11)

- [ ] Regular body text (< 18pt or < 14pt bold) achieves minimum **4.5:1** contrast ratio against its background.
- [ ] Large headings (>= 18pt or >= 14pt bold) achieve minimum **3.0:1** contrast ratio.
- [ ] Essential UI controls (form borders, active tabs, toggle switches) achieve minimum **3.0:1** contrast ratio.
- [ ] Contrast compliance is independently verified in both Light Mode (`#F0F2F5` canvas) and Dark Mode (`#0A111E` canvas) via `node scripts/compute-contrast.mjs`.
- [ ] Non-color error & destructive cues: Error banners/fields combine Vermilion (`#B42318` / `#FCA5A5`) with `<Icon name="alert-circle" />`, explicit borders, and `"Lỗi:"` text; destructive buttons use Burgundy outline/subtle styling distinct from primary red CTAs.

## 2. Target Size & Minimum Type Floor (WCAG 2.2 SC 2.5.8 & 1.4.4)

- [ ] All interactive buttons, icon buttons, checkboxes, and links measure at least **44 x 44 CSS pixels** on mobile/touch (`< 1024px` or `pointer: coarse`, `100%` root).
- [ ] On desktop fine-pointer (`@media (min-width: 1024px) and (pointer: fine)`, `87.5%` percentage root), all interactive targets measure at least **24 x 24 CSS pixels** (`34px` Dense, `~38.5px` Airy, `28px` `.rec-table-action-btn` exception).
- [ ] Icons smaller than the target minimum utilize transparent padding or pseudo-elements (`::before`) to satisfy the hit area.
- [ ] No rendered text falls below **12px** at any width (`max(rem, 12px)` tokens; desktop `UsageChart` SVG labels `12-16px`), and percentage root scaling (`87.5%`) respects browser default font preferences and `200%` zoom.
- [ ] Body copy keeps `line-height >= 1.5` (`line-height: 1.25` permitted ONLY on dense table cells under `@media (min-width: 1024px) and (pointer: fine)`), and clipping text boxes (`overflow: hidden`/`clip`) include F1 headroom (`padding-top: 3px; margin-top: -3px`, plus `padding-bottom: 2px; margin-bottom: -2px` on 1-line ellipsis / `0` on 2-line clamp) so stacked Vietnamese diacritics (`ĐỖ THỊ MỸ`, `Ể Ỗ Ễ Ặ Ự Ỵ`, `gjpqy ỵ ặ`) never clip.

## 3. Keyboard Navigation & Tab Order (WCAG 2.1.1 & 2.4.3)

- [ ] 100% of interactive elements can be navigated sequentially using `Tab` and `Shift+Tab`.
- [ ] Logical DOM order matches the visual reading order.
- [ ] Standard keyboard triggers work properly: `Enter` and `Space` activate buttons; `Escape` dismisses modals and popovers.

## 4. Prominent Focus Indicators (WCAG 2.4.7 & 2.4.11)

- [ ] `outline: none` or `outline: 0` is strictly forbidden without an immediate `:focus-visible` replacement.
- [ ] High-contrast focus ring implemented: `outline: 2px solid var(--rj-color-focus-ring); outline-offset: 2px;` (Crimson `#C8161D` Light / Electric `#FF5C62` Dark, `CR >= 5.21:1`).
- [ ] Focus indicator contrast achieves >= 3.0:1 against adjacent backgrounds, and sticky `TopNav` / `MobileBottomNav` (`scroll-padding-bottom`) never obscures focused elements (WCAG 2.4.11).

## 5. Modal Focus Trapping & Restoration (WCAG 2.4.3)

- [ ] When a modal or drawer opens, focus is programmatically transferred to the first interactive element.
- [ ] Pressing `Tab` from the last element cycles back to the first element (focus does not leak into the covered page).
- [ ] Background content receives `aria-hidden="true"` or `inert`.
- [ ] Dismissing the modal restores focus directly to the trigger element that initiated it.

## 6. Form Field Accessibility (WCAG 1.3.1 & 4.1.2)

- [ ] Every `<input>`, `<select>`, and `<textarea>` is explicitly paired with a `<label>` via `htmlFor` and `id`.
- [ ] Placeholder text is NEVER used as a replacement for visible labels.
- [ ] Validation errors are programmatically linked to fields via `aria-describedby="error-id"` and set `aria-invalid="true"`.

## 7. Iconography & Non-Text Content (WCAG 1.1.1)

- [ ] Decorative icons define `aria-hidden="true"`.
- [ ] Standalone semantic icons define `role="img"` and a descriptive `aria-label`.
- [ ] Icon-only buttons provide an accessible name via `aria-label` or `<span className="sr-only">`.

## 8. Motion & Flashing Safety (WCAG 2.2.2 & 2.3.1)

- [ ] All non-essential animations respect `@media (prefers-reduced-motion: reduce)` with a 100ms cross-fade and 0.001ms duration.
- [ ] Animations lasting longer than 5 seconds provide an accessible Pause or Stop control (or an Owner-approved bounded auto-stop + interaction pause/hold/resume mechanism, as on `/login` hero `CompetencyRadarVisual`).
- [ ] Zero animations flash more than 3 times per second (> 3Hz).
