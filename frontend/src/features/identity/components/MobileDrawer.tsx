import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { UserAvatar } from '../../../shared/components/Avatar';
import { Icon, type IconName } from '../../../shared/components/Icon';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { getRoleLabel } from '../../../shared/i18n/enumLabels';
import type { RoleMenuItem } from '../config/roleMenuConfig';
import type { UserDto } from '../types';

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = container.querySelectorAll<HTMLElement>(
    'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
  );
  return Array.from(candidates).filter(
    (el) =>
      !el.hasAttribute('hidden') &&
      !el.closest('[hidden]') &&
      el.getAttribute('aria-disabled') !== 'true',
  );
}

export interface MobileDrawerProps {
  readonly id: string;
  readonly isOpen: boolean;
  readonly user: UserDto | null;
  readonly roleBadgeClass: string;
  readonly roleIcon: IconName;
  readonly items: readonly RoleMenuItem[];
  readonly activeItemId: string | null;
  readonly returnFocusRef: React.RefObject<HTMLButtonElement | null>;
  readonly onClose: () => void;
  readonly onNavigate: (
    event: React.MouseEvent<HTMLAnchorElement>,
    targetPath: string,
    afterNavigate?: () => void,
  ) => void;
  readonly onPreload: (targetPath: string) => void;
  readonly onLogout: () => void;
}

export const MobileDrawer: React.FC<MobileDrawerProps> = ({
  id,
  isOpen,
  user,
  roleBadgeClass,
  roleIcon,
  items,
  activeItemId,
  returnFocusRef,
  onClose,
  onNavigate,
  onPreload,
  onLogout,
}) => {
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);

  useScrollLock(isOpen);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      if (closeButtonRef.current) {
        closeButtonRef.current.focus();
      } else if (drawerRef.current) {
        getFocusableElements(drawerRef.current)[0]?.focus();
      }
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') {
      return undefined;
    }

    const handleDrawerKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key !== 'Escape' && event.key !== 'Tab') {
        return;
      }

      // Yield Escape/Tab to any higher-layer portaled modal dialog open outside the drawer.
      const hasExternalModalDialog = Array.from(
        document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]'),
      ).some(
        (dialogEl) => dialogEl !== drawerRef.current && !drawerRef.current?.contains(dialogEl),
      );
      if (hasExternalModalDialog) {
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        returnFocusRef.current?.focus();
        return;
      }

      if (event.key === 'Tab' && drawerRef.current) {
        const focusableElements = getFocusableElements(drawerRef.current);
        if (focusableElements.length === 0) {
          event.preventDefault();
          return;
        }
        const first = focusableElements[0];
        const last = focusableElements[focusableElements.length - 1];
        const activeElement = document.activeElement as HTMLElement | null;
        const isInsideDrawer = activeElement !== null && drawerRef.current.contains(activeElement);

        if (event.shiftKey) {
          if (!isInsideDrawer || activeElement === first) {
            event.preventDefault();
            last.focus();
          }
        } else if (!isInsideDrawer || activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleDrawerKeyDown);
    return () => document.removeEventListener('keydown', handleDrawerKeyDown);
  }, [isOpen, onClose, returnFocusRef]);

  const handleCloseWithFocusReturn = () => {
    onClose();
    returnFocusRef.current?.focus();
  };

  const drawerContent = (
    <>
      {isOpen && (
        <div
          className="rj-drawer-backdrop rj-mobile-drawer-backdrop is-open"
          aria-hidden="true"
          onClick={handleCloseWithFocusReturn}
        />
      )}

      <div
        id={id}
        ref={drawerRef}
        className={`rj-drawer rj-mobile-drawer${isOpen ? ' is-open' : ''}`}
        hidden={!isOpen}
        role={isOpen ? 'dialog' : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-label={isOpen ? 'Menu mở rộng' : undefined}
      >
        <div className="rj-row-between rj-mobile-drawer-header">
          {user && (
            <div className="rj-row rj-min-w-0">
              <UserAvatar name={user.fullName || 'Người dùng'} size="md" />
              <div className="rj-stack-xs rj-min-w-0">
                <span className="rj-mobile-drawer-user-name">{user.fullName || 'Người dùng'}</span>
                <span className={`rj-role-badge ${roleBadgeClass}`}>
                  <Icon name={roleIcon} size={14} />
                  <span>{getRoleLabel(user.role)}</span>
                </span>
              </div>
            </div>
          )}

          <button
            ref={closeButtonRef}
            type="button"
            className="rj-btn rj-btn-secondary rj-btn-icon rj-mobile-drawer-close"
            aria-label="Đóng menu mở rộng"
            onClick={handleCloseWithFocusReturn}
          >
            <Icon name="x" size={20} />
          </button>
        </div>

        <nav aria-label="Menu bổ sung" className="rj-flex-1">
          <ul className="rj-stack-sm rj-list-reset">
            {items.map((item) => {
              if (item.disabled || !item.path) {
                return (
                  <li key={item.id} className="rj-mobile-drawer-item">
                    <span
                      role="link"
                      aria-disabled="true"
                      tabIndex={-1}
                      className="rj-role-nav-link is-disabled"
                    >
                      <Icon name={item.icon} size={18} />
                      <span className="rj-role-nav-label">{item.label}</span>
                      {item.comingSoonLabel && (
                        <span className="rj-role-nav-soon">{item.comingSoonLabel}</span>
                      )}
                    </span>
                  </li>
                );
              }

              const isActive = item.id === activeItemId;

              return (
                <li key={item.id} className="rj-mobile-drawer-item">
                  <Link
                    to={item.path}
                    className={`rj-role-nav-link${isActive ? ' is-active' : ''}`}
                    data-unsaved-guard-handled="true"
                    aria-current={isActive ? 'page' : undefined}
                    onMouseEnter={() => onPreload(item.path!)}
                    onFocus={() => onPreload(item.path!)}
                    onClick={(event) => onNavigate(event, item.path!, onClose)}
                  >
                    <Icon name={item.icon} size={18} />
                    <span className="rj-role-nav-label">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="rj-mobile-drawer-footer">
          <button
            type="button"
            className="rj-btn rj-btn-destructive rj-btn-block"
            onClick={() => {
              onClose();
              onLogout();
            }}
          >
            <Icon name="logout" size={18} />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>
    </>
  );

  if (typeof document === 'undefined') {
    return drawerContent;
  }

  return createPortal(drawerContent, document.body);
};

export default MobileDrawer;
