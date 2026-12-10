import type React from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) {
    return [];
  }
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true',
  );
}

export function handleDialogTabTrap(
  event: React.KeyboardEvent<HTMLElement> | KeyboardEvent,
  dialogEl: HTMLElement | null,
): void {
  if (event.key !== 'Tab' || !dialogEl) {
    return;
  }
  const focusable = getFocusableElements(dialogEl);
  if (focusable.length === 0) {
    event.preventDefault();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement as HTMLElement | null;

  if (event.shiftKey) {
    if (!active || active === first || !dialogEl.contains(active)) {
      event.preventDefault();
      last.focus();
    }
  } else if (!active || active === last || !dialogEl.contains(active)) {
    event.preventDefault();
    first.focus();
  }
}

function isElementDisabled(el: HTMLElement): boolean {
  return (
    ('disabled' in el && Boolean((el as HTMLButtonElement).disabled)) ||
    el.getAttribute('aria-disabled') === 'true'
  );
}

function focusFallback(resolveFallback?: () => HTMLElement | null): void {
  const fallback = resolveFallback?.() ?? null;
  if (fallback && document.contains(fallback) && !isElementDisabled(fallback)) {
    fallback.focus();
  }
}

function isFocusLostToPageRoot(triggerEl: HTMLElement | null): boolean {
  const active = document.activeElement;
  return (
    active === null ||
    active === document.body ||
    active === document.documentElement ||
    (triggerEl !== null && active === triggerEl)
  );
}

export function restoreDialogFocus(
  triggerEl: HTMLElement | null,
  resolveFallback?: () => HTMLElement | null,
): void {
  if (document.querySelector('[role="dialog"]') || !isFocusLostToPageRoot(triggerEl)) {
    return;
  }

  if (triggerEl && document.contains(triggerEl) && !isElementDisabled(triggerEl)) {
    triggerEl.focus();
    return;
  }

  if (triggerEl && document.contains(triggerEl)) {
    // Re-check on the next tick in case the trigger was transiently disabled during save/submit,
    // without stealing focus if another dialog or interactive control has already claimed focus.
    window.setTimeout(() => {
      if (document.querySelector('[role="dialog"]')) {
        return;
      }
      if (!isFocusLostToPageRoot(triggerEl)) {
        return;
      }
      if (document.contains(triggerEl) && !isElementDisabled(triggerEl)) {
        triggerEl.focus();
        return;
      }
      focusFallback(resolveFallback);
    }, 0);
    return;
  }

  focusFallback(resolveFallback);
}
