import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getFocusableElements, handleDialogTabTrap, restoreDialogFocus } from '../dialogFocusUtils';

describe('dialogFocusUtils', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  describe('getFocusableElements and handleDialogTabTrap', () => {
    it('filters hidden/disabled elements and traps Tab navigation inside the dialog', () => {
      const dialog = document.createElement('div');
      const first = document.createElement('button');
      first.textContent = 'First';
      const disabledBtn = document.createElement('button');
      disabledBtn.disabled = true;
      disabledBtn.textContent = 'Disabled';
      const hiddenBtn = document.createElement('button');
      hiddenBtn.setAttribute('hidden', '');
      const last = document.createElement('button');
      last.textContent = 'Last';

      dialog.append(first, disabledBtn, hiddenBtn, last);
      document.body.appendChild(dialog);

      expect(getFocusableElements(dialog)).toEqual([first, last]);

      last.focus();
      const forwardEvent = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
      handleDialogTabTrap(forwardEvent, dialog);
      expect(forwardEvent.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(first);

      const backwardEvent = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey: true,
        cancelable: true,
      });
      handleDialogTabTrap(backwardEvent, dialog);
      expect(backwardEvent.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(last);
    });
  });

  describe('restoreDialogFocus', () => {
    it('focuses the trigger immediately when it is mounted and enabled', () => {
      const trigger = document.createElement('button');
      trigger.textContent = 'Thêm dự án';
      const fallback = document.createElement('button');
      fallback.textContent = 'Fallback';
      document.body.append(trigger, fallback);

      restoreDialogFocus(trigger, () => fallback);
      expect(document.activeElement).toBe(trigger);
    });

    it('immediately focuses fallback when trigger is null or detached from document', () => {
      const detached = document.createElement('button');
      const fallback = document.createElement('button');
      document.body.appendChild(fallback);

      restoreDialogFocus(detached, () => fallback);
      expect(document.activeElement).toBe(fallback);

      fallback.blur();
      restoreDialogFocus(null, () => fallback);
      expect(document.activeElement).toBe(fallback);
    });

    it('restores focus on the next tick when trigger was transiently disabled during submit/busy', () => {
      vi.useFakeTimers();
      const trigger = document.createElement('button');
      trigger.disabled = true;
      const fallback = document.createElement('button');
      document.body.append(trigger, fallback);

      restoreDialogFocus(trigger, () => fallback);
      expect(document.activeElement).toBe(document.body);

      trigger.disabled = false;
      vi.runAllTimers();
      expect(document.activeElement).toBe(trigger);
    });

    it('handles aria-disabled="true" transiently and falls back if still disabled on next tick', () => {
      vi.useFakeTimers();
      const trigger = document.createElement('button');
      trigger.setAttribute('aria-disabled', 'true');
      const fallback = document.createElement('button');
      document.body.append(trigger, fallback);

      restoreDialogFocus(trigger, () => fallback);
      expect(document.activeElement).toBe(document.body);

      vi.runAllTimers();
      expect(document.activeElement).toBe(fallback);
    });

    it('does NOT steal focus if another [role="dialog"] opens before the deferred tick runs', () => {
      vi.useFakeTimers();
      const trigger = document.createElement('button');
      trigger.disabled = true;
      const fallback = document.createElement('button');
      document.body.append(trigger, fallback);

      restoreDialogFocus(trigger, () => fallback);

      trigger.disabled = false;
      const newDialog = document.createElement('div');
      newDialog.setAttribute('role', 'dialog');
      const dialogBtn = document.createElement('button');
      newDialog.appendChild(dialogBtn);
      document.body.appendChild(newDialog);
      dialogBtn.focus();

      vi.runAllTimers();
      expect(document.activeElement).toBe(dialogBtn);
    });

    it('does NOT steal focus if the user/app already focused another control before tick 0', () => {
      vi.useFakeTimers();
      const trigger = document.createElement('button');
      trigger.disabled = true;
      const otherControl = document.createElement('button');
      document.body.append(trigger, otherControl);

      restoreDialogFocus(trigger);
      trigger.disabled = false;
      otherControl.focus();

      vi.runAllTimers();
      expect(document.activeElement).toBe(otherControl);
    });

    it('does NOT synchronously steal focus when another [role="dialog"] is already open (enabled trigger or detached fallback)', () => {
      const trigger = document.createElement('button');
      const fallback = document.createElement('button');
      const newDialog = document.createElement('div');
      newDialog.setAttribute('role', 'dialog');
      const dialogBtn = document.createElement('button');
      newDialog.appendChild(dialogBtn);
      document.body.append(trigger, fallback, newDialog);

      dialogBtn.focus();
      restoreDialogFocus(trigger, () => fallback);
      expect(document.activeElement).toBe(dialogBtn);

      const detached = document.createElement('button');
      restoreDialogFocus(detached, () => fallback);
      expect(document.activeElement).toBe(dialogBtn);

      // Even if the new dialog's focus has not landed on a child yet (still on body), do not steal focus away
      dialogBtn.blur();
      expect(document.activeElement).toBe(document.body);
      restoreDialogFocus(trigger, () => fallback);
      expect(document.activeElement).toBe(document.body);
      restoreDialogFocus(detached, () => fallback);
      expect(document.activeElement).toBe(document.body);
    });

    it('does NOT synchronously steal focus when another control already holds focus (enabled trigger or detached fallback)', () => {
      const trigger = document.createElement('button');
      const fallback = document.createElement('button');
      const otherControl = document.createElement('button');
      document.body.append(trigger, fallback, otherControl);

      otherControl.focus();
      restoreDialogFocus(trigger, () => fallback);
      expect(document.activeElement).toBe(otherControl);

      const detached = document.createElement('button');
      restoreDialogFocus(detached, () => fallback);
      expect(document.activeElement).toBe(otherControl);
    });
  });
});
