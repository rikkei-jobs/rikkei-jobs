import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { useScrollLock } from '../hooks/useScrollLock';
import { handleDialogTabTrap } from '../utils/dialogFocusUtils';
import { UnsavedChangesContext, type UnsavedChangesContextValue } from './useUnsavedChanges';
import '../styles/unsavedChangesDialog.css';

interface UnsavedLeaveDialogProps {
  readonly onStay: () => void;
  readonly onLeave: () => void;
}

const UnsavedLeaveDialog: React.FC<UnsavedLeaveDialogProps> = ({ onStay, onLeave }) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const stayButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useScrollLock(true);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    stayButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onStay();
        return;
      }
      handleDialogTabTrap(event, dialogRef.current);
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      const prev = previousFocusRef.current;
      if (prev && document.contains(prev)) {
        prev.focus();
      }
    };
  }, [onStay]);

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="rj-unsaved-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onStay();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-unsaved-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <div className="rj-unsaved-dialog-header">
          <span className="rj-unsaved-dialog-icon" aria-hidden="true">
            <Icon name="alert-circle" size={20} />
          </span>
          <div>
            <h2 id={titleId} className="rj-unsaved-dialog-title">
              Rời trang khi chưa lưu thay đổi?
            </h2>
            <p id={descId} className="rj-unsaved-dialog-desc">
              Bạn có thay đổi chưa được lưu. Nếu rời trang lúc này, các chỉnh sửa chưa lưu sẽ bị
              mất.
            </p>
          </div>
        </div>

        <div className="rj-unsaved-dialog-actions">
          <button
            ref={stayButtonRef}
            type="button"
            className="rj-btn rj-btn-secondary"
            onClick={onStay}
          >
            Ở lại
          </button>
          <button type="button" className="rj-btn rj-unsaved-leave-btn" onClick={onLeave}>
            Rời trang
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export interface UnsavedChangesProviderProps {
  readonly children: React.ReactNode;
}

function getHistoryIdx(state: unknown): number | null {
  if (typeof state === 'object' && state !== null && 'idx' in state) {
    const candidate = (state as { idx?: unknown }).idx;
    return typeof candidate === 'number' && Number.isFinite(candidate) ? candidate : null;
  }
  return null;
}

export const UnsavedChangesProvider: React.FC<UnsavedChangesProviderProps> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);

  const dirtySourcesRef = useRef<Set<string>>(new Set());
  const isDirtyRef = useRef(false);
  const bypassRef = useRef(false);
  const pendingActionRef = useRef<(() => void) | null>(null);
  const isRestoringRef = useRef(false);
  const pendingLeaveAfterRestoreRef = useRef<(() => void) | null>(null);
  const currentUrlRef = useRef(`${location.pathname}${location.search}${location.hash}`);
  const lastHistoryStateRef = useRef<unknown>(
    typeof window !== 'undefined' ? window.history.state : null,
  );
  const lastIdxRef = useRef<number | null>(
    typeof window !== 'undefined' ? getHistoryIdx(window.history.state) : null,
  );

  const [isDirty, setIsDirty] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useLayoutEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useLayoutEffect(() => {
    currentUrlRef.current = `${location.pathname}${location.search}${location.hash}`;
    if (typeof window !== 'undefined') {
      lastHistoryStateRef.current = window.history.state;
      lastIdxRef.current = getHistoryIdx(window.history.state);
    }
    bypassRef.current = false;
  }, [location.pathname, location.search, location.hash, location.key]);

  const setSourceDirty = useCallback((sourceId: string, dirty: boolean) => {
    const nextSet = dirtySourcesRef.current;
    const hadSource = nextSet.has(sourceId);
    if (dirty === hadSource) {
      return;
    }
    if (dirty) {
      nextSet.add(sourceId);
    } else {
      nextSet.delete(sourceId);
    }
    const nextIsDirty = nextSet.size > 0;
    isDirtyRef.current = nextIsDirty;
    setIsDirty(nextIsDirty);
  }, []);

  const requestNavigation = useCallback((proceed: () => void) => {
    if (!isDirtyRef.current || bypassRef.current) {
      proceed();
      return;
    }
    pendingActionRef.current = proceed;
    setConfirmOpen(true);
  }, []);

  const handleStay = useCallback(() => {
    pendingActionRef.current = null;
    pendingLeaveAfterRestoreRef.current = null;
    setConfirmOpen(false);
  }, []);

  const handleLeave = useCallback(() => {
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    bypassRef.current = true;
    dirtySourcesRef.current.clear();
    isDirtyRef.current = false;
    setIsDirty(false);
    setConfirmOpen(false);
    action?.();
  }, []);

  // Guard browser reload and tab close via native beforeunload
  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!isDirtyRef.current || bypassRef.current) {
        return;
      }
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  // Register in useLayoutEffect([]) so our listener sits BEFORE BrowserRouter's useLayoutEffect
  // and never unsubscribes/re-subscribes on route changes (Chromium AT_TARGET fires in registration order).
  useLayoutEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }
    const handlePopState = (event: PopStateEvent) => {
      if (isRestoringRef.current) {
        isRestoringRef.current = false;
        event.stopImmediatePropagation();
        const queuedLeave = pendingLeaveAfterRestoreRef.current;
        pendingLeaveAfterRestoreRef.current = null;
        queuedLeave?.();
        return;
      }

      if (!isDirtyRef.current || bypassRef.current) {
        return;
      }

      event.stopImmediatePropagation();

      const nextUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const stayUrl = currentUrlRef.current;
      const currentIdx = lastIdxRef.current;
      const targetIdx = getHistoryIdx(event.state ?? window.history.state);
      const delta = currentIdx !== null && targetIdx !== null ? targetIdx - currentIdx : null;

      if (event.isTrusted && delta !== null && delta !== 0) {
        isRestoringRef.current = true;
        pendingLeaveAfterRestoreRef.current = null;
        try {
          window.history.go(-delta);
        } catch {
          isRestoringRef.current = false;
        }

        pendingActionRef.current = () => {
          if (isRestoringRef.current) {
            pendingLeaveAfterRestoreRef.current = () => {
              navigateRef.current(delta);
            };
          } else {
            navigateRef.current(delta);
          }
        };
        setConfirmOpen(true);
        return;
      }

      if (nextUrl !== stayUrl) {
        try {
          window.history.pushState(lastHistoryStateRef.current, '', stayUrl);
        } catch {
          // Ignore pushState errors in restricted environments
        }
      }

      pendingActionRef.current = () => {
        if (nextUrl !== stayUrl) {
          navigateRef.current(nextUrl);
        } else {
          navigateRef.current(-1);
        }
      };
      setConfirmOpen(true);
    };

    window.addEventListener('popstate', handlePopState, { capture: true });
    return () => {
      isRestoringRef.current = false;
      pendingLeaveAfterRestoreRef.current = null;
      window.removeEventListener('popstate', handlePopState, { capture: true });
    };
  }, []);

  // Capture-phase guard for any internal anchor clicks not already handled by layout navigation
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return undefined;
    }
    const handleDocumentClick = (event: MouseEvent) => {
      if (!isDirtyRef.current || bypassRef.current) {
        return;
      }
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      const anchor = target.closest('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) {
        return;
      }
      if (anchor.dataset.unsavedGuardHandled === 'true') {
        return;
      }
      if (anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')) {
        return;
      }
      const hrefAttr = anchor.getAttribute('href') ?? '';
      if (!hrefAttr || hrefAttr.startsWith('#')) {
        return;
      }
      let resolvedUrl: URL;
      try {
        resolvedUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (resolvedUrl.origin !== window.location.origin) {
        return;
      }
      const targetRelative = `${resolvedUrl.pathname}${resolvedUrl.search}${resolvedUrl.hash}`;
      if (targetRelative === currentUrlRef.current) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      pendingActionRef.current = () => {
        navigateRef.current(targetRelative);
      };
      setConfirmOpen(true);
    };

    document.addEventListener('click', handleDocumentClick, { capture: true });
    return () => {
      document.removeEventListener('click', handleDocumentClick, { capture: true });
    };
  }, []);

  const contextValue = useMemo<UnsavedChangesContextValue>(
    () => ({
      isDirty,
      hasProvider: true,
      setSourceDirty,
      requestNavigation,
    }),
    [isDirty, setSourceDirty, requestNavigation],
  );

  return (
    <UnsavedChangesContext.Provider value={contextValue}>
      {children}
      {confirmOpen && <UnsavedLeaveDialog onStay={handleStay} onLeave={handleLeave} />}
    </UnsavedChangesContext.Provider>
  );
};
