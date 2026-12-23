import React from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../../shared/components/Icon';
import type { RoleMenuItem } from '../config/roleMenuConfig';

export interface MobileBottomNavProps {
  readonly items: readonly RoleMenuItem[];
  readonly activeItemId: string | null;
  readonly isDrawerOpen: boolean;
  readonly hasActiveDrawerItem?: boolean;
  readonly drawerId: string;
  readonly moreButtonRef: React.RefObject<HTMLButtonElement | null>;
  readonly onToggleDrawer: () => void;
  readonly onNavigate: (event: React.MouseEvent<HTMLAnchorElement>, targetPath: string) => void;
  readonly onPreload: (targetPath: string) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  items,
  activeItemId,
  isDrawerOpen,
  hasActiveDrawerItem = false,
  drawerId,
  moreButtonRef,
  onToggleDrawer,
  onNavigate,
  onPreload,
}) => {
  return (
    <nav aria-label="Điều hướng theo vai trò" className="rj-mobile-bottom-nav">
      <ul className="rj-mobile-bottom-list">
        {items.map((item) => {
          if (!item.path) {
            return null;
          }
          const isActive = item.id === activeItemId;
          return (
            <li key={item.id} className="rj-mobile-bottom-cell">
              <Link
                to={item.path}
                className={`rj-mobile-bottom-item${isActive ? ' is-active' : ''}`}
                data-unsaved-guard-handled="true"
                aria-current={isActive ? 'page' : undefined}
                onMouseEnter={() => onPreload(item.path!)}
                onFocus={() => onPreload(item.path!)}
                onClick={(event) => onNavigate(event, item.path!)}
              >
                <Icon name={item.icon} size={20} />
                <span className="rj-mobile-bottom-label">{item.label}</span>
              </Link>
            </li>
          );
        })}

        <li className="rj-mobile-bottom-cell">
          <button
            ref={moreButtonRef}
            type="button"
            className={`rj-mobile-bottom-item rj-mobile-bottom-more${
              isDrawerOpen || hasActiveDrawerItem ? ' is-active' : ''
            }`}
            aria-expanded={isDrawerOpen}
            aria-controls={drawerId}
            aria-haspopup="dialog"
            onClick={onToggleDrawer}
          >
            <Icon name="more-horizontal" size={20} />
            <span className="rj-mobile-bottom-label">Thêm</span>
          </button>
        </li>
      </ul>
    </nav>
  );
};

export default MobileBottomNav;
