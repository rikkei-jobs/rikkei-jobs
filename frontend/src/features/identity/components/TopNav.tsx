import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../../shared/components/Icon';
import type { RoleMenuItem } from '../config/roleMenuConfig';

export interface TopNavProps {
  readonly items: readonly RoleMenuItem[];
  readonly activeItemId: string | null;
  readonly dismissKey?: string;
  readonly onNavigate: (event: React.MouseEvent<HTMLAnchorElement>, targetPath: string) => void;
  readonly onPreload: (targetPath: string) => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  items,
  activeItemId,
  dismissKey,
  onNavigate,
  onPreload,
}) => {
  const navRef = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const moreContainerRef = useRef<HTMLLIElement | null>(null);
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const lastNavWidthRef = useRef<number | null>(null);
  const moreMenuId = useId();

  const [visibleCount, setVisibleCount] = useState<number>(items.length);
  const [isMoreOpen, setIsMoreOpen] = useState<boolean>(false);
  const [measureEpoch, setMeasureEpoch] = useState<number>(0);
  const [prevItemsLength, setPrevItemsLength] = useState<number>(items.length);
  const [prevDismissKey, setPrevDismissKey] = useState<string | undefined>(dismissKey);

  if (prevItemsLength !== items.length) {
    setPrevItemsLength(items.length);
    setVisibleCount(items.length);
    setIsMoreOpen(false);
  }

  if (prevDismissKey !== dismissKey) {
    setPrevDismissKey(dismissKey);
    setIsMoreOpen(false);
  }

  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl || typeof window === 'undefined') {
      return undefined;
    }

    lastNavWidthRef.current = navEl.clientWidth;
    let cancelled = false;

    const handleContainerChange = (forceMeasure = false) => {
      if (cancelled) {
        return;
      }
      const nextWidth = navEl.clientWidth;
      if (
        forceMeasure ||
        lastNavWidthRef.current === null ||
        Math.abs(nextWidth - lastNavWidthRef.current) > 1
      ) {
        lastNavWidthRef.current = nextWidth;
        setIsMoreOpen(false);
        setVisibleCount(items.length);
        setMeasureEpoch((epoch) => epoch + 1);
      }
    };

    const handleWindowResize = () => {
      handleContainerChange(typeof ResizeObserver === 'undefined');
    };

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        handleContainerChange(false);
      });
      observer.observe(navEl);
    }

    window.addEventListener('resize', handleWindowResize);

    if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        handleContainerChange(true);
      });
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
      window.removeEventListener('resize', handleWindowResize);
    };
  }, [items.length]);

  useLayoutEffect(() => {
    const navEl = navRef.current;
    const listEl = listRef.current;
    if (!navEl || !listEl) {
      return;
    }

    const navClientWidth = navEl.clientWidth;
    const listClientWidth = listEl.clientWidth;
    const listScrollWidth = listEl.scrollWidth;

    // In jsdom or hidden containers without layout geometry, keep all items visible.
    if (navClientWidth === 0 && listClientWidth === 0 && listScrollWidth === 0) {
      return;
    }

    const overflowsList = listClientWidth > 0 && listScrollWidth > listClientWidth + 1;
    const overflowsNav = navClientWidth > 0 && listScrollWidth > navClientWidth + 1;

    if ((overflowsList || overflowsNav) && visibleCount > 1) {
      setVisibleCount((prev) => Math.max(1, prev - 1));
    }
  }, [visibleCount, items.length, measureEpoch]);

  useEffect(() => {
    if (!isMoreOpen || typeof document === 'undefined') {
      return undefined;
    }

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (moreContainerRef.current && target && !moreContainerRef.current.contains(target)) {
        setIsMoreOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsMoreOpen(false);
        moreButtonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMoreOpen]);

  const clampedVisibleCount = Math.min(visibleCount, items.length);
  const visibleItems = items.slice(0, clampedVisibleCount);
  const overflowItems = items.slice(clampedVisibleCount);
  const hasOverflow = overflowItems.length > 0;
  const hasActiveOverflowItem = overflowItems.some((item) => item.id === activeItemId);

  const focusMenuItemAt = (index: number) => {
    const menuEl = moreMenuRef.current;
    if (!menuEl) {
      return;
    }
    const focusable = Array.from(
      menuEl.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])'),
    );
    if (focusable.length === 0) {
      return;
    }
    const safeIndex = ((index % focusable.length) + focusable.length) % focusable.length;
    focusable[safeIndex]?.focus();
  };

  const handleMoreButtonKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isMoreOpen) {
        setIsMoreOpen(true);
        requestAnimationFrame(() => focusMenuItemAt(0));
      } else {
        focusMenuItemAt(0);
      }
    }
  };

  const handleMoreMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key !== 'ArrowDown' &&
      event.key !== 'ArrowUp' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }
    const menuEl = moreMenuRef.current;
    if (!menuEl) {
      return;
    }
    const focusable = Array.from(
      menuEl.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])'),
    );
    if (focusable.length === 0) {
      return;
    }
    event.preventDefault();
    const currentIndex = focusable.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Home') {
      focusMenuItemAt(0);
    } else if (event.key === 'End') {
      focusMenuItemAt(focusable.length - 1);
    } else if (event.key === 'ArrowDown') {
      focusMenuItemAt(currentIndex + 1);
    } else if (event.key === 'ArrowUp') {
      focusMenuItemAt(currentIndex <= 0 ? focusable.length - 1 : currentIndex - 1);
    }
  };

  return (
    <nav ref={navRef} aria-label="Điều hướng theo vai trò" className="rj-topnav">
      <ul ref={listRef} className="rj-topnav-list">
        {visibleItems.map((item) => {
          if (item.disabled || !item.path) {
            return (
              <li key={item.id} className="rj-topnav-item">
                <span
                  role="link"
                  aria-disabled="true"
                  tabIndex={-1}
                  className="rj-topnav-link is-disabled"
                >
                  <Icon name={item.icon} size={16} />
                  <span className="rj-topnav-label">{item.label}</span>
                  {item.comingSoonLabel && (
                    <span className="rj-role-nav-soon">{item.comingSoonLabel}</span>
                  )}
                </span>
              </li>
            );
          }

          const isActive = item.id === activeItemId;

          return (
            <li key={item.id} className="rj-topnav-item">
              <Link
                to={item.path}
                className={`rj-topnav-link${isActive ? ' is-active' : ''}`}
                data-unsaved-guard-handled="true"
                aria-current={isActive ? 'page' : undefined}
                onMouseEnter={() => onPreload(item.path!)}
                onFocus={() => onPreload(item.path!)}
                onClick={(event) => onNavigate(event, item.path!)}
              >
                <Icon name={item.icon} size={16} />
                <span className="rj-topnav-label">{item.label}</span>
              </Link>
            </li>
          );
        })}

        {hasOverflow && (
          <li ref={moreContainerRef} className="rj-topnav-item rj-topnav-more">
            <button
              ref={moreButtonRef}
              type="button"
              className={`rj-topnav-link rj-topnav-more-btn${hasActiveOverflowItem ? ' is-active' : ''}`}
              aria-haspopup="menu"
              aria-expanded={isMoreOpen}
              aria-controls={moreMenuId}
              onClick={() => setIsMoreOpen((prev) => !prev)}
              onKeyDown={handleMoreButtonKeyDown}
            >
              <span>Thêm</span>
              <Icon name="chevron-down" size={14} />
            </button>

            {isMoreOpen && (
              <div
                id={moreMenuId}
                ref={moreMenuRef}
                role="menu"
                aria-label="Mục điều hướng bổ sung"
                className="rj-topnav-more-menu"
                onKeyDown={handleMoreMenuKeyDown}
              >
                {overflowItems.map((item) => {
                  if (item.disabled || !item.path) {
                    return (
                      <span
                        key={item.id}
                        role="menuitem"
                        aria-disabled="true"
                        tabIndex={-1}
                        className="rj-topnav-more-link is-disabled"
                      >
                        <span className="rj-topnav-more-link-main">
                          <Icon name={item.icon} size={16} />
                          <span>{item.label}</span>
                        </span>
                        {item.comingSoonLabel && (
                          <span className="rj-role-nav-soon">{item.comingSoonLabel}</span>
                        )}
                      </span>
                    );
                  }

                  const isActive = item.id === activeItemId;
                  return (
                    <Link
                      key={item.id}
                      to={item.path}
                      role="menuitem"
                      className={`rj-topnav-more-link${isActive ? ' is-active' : ''}`}
                      data-unsaved-guard-handled="true"
                      aria-current={isActive ? 'page' : undefined}
                      onMouseEnter={() => onPreload(item.path!)}
                      onFocus={() => onPreload(item.path!)}
                      onClick={(event) => {
                        setIsMoreOpen(false);
                        onNavigate(event, item.path!);
                      }}
                    >
                      <span className="rj-topnav-more-link-main">
                        <Icon name={item.icon} size={16} />
                        <span>{item.label}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </li>
        )}
      </ul>
    </nav>
  );
};

export default TopNav;
