import React, { useContext } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { BrandMark } from '../../../shared/components/BrandMark';
import { Icon } from '../../../shared/components/Icon';
import { ThemeSwitch } from '../../../shared/components/ThemeSwitch';
import { preloadRouteForPath } from '../../../shared/utils/routeLazy';
import { AuthContext } from '../../identity/context/authContextDef';

export interface PublicTopBarProps {
  readonly className?: string;
}

export const PublicTopBar: React.FC<PublicTopBarProps> = ({ className }) => {
  const auth = useContext(AuthContext);
  const location = useLocation();
  const isAuthenticated = Boolean(auth?.isAuthenticated && auth.user);
  const portalPath = auth?.user ? auth.getRoleHomePath(auth.user.role) : '/login';

  return (
    <header className={['rj-pub-topbar', className].filter(Boolean).join(' ')}>
      <div className="rj-pub-topbar-inner">
        <Link
          to="/"
          className="rj-pub-brand"
          aria-label="Rikkei Jobs — Trang chủ việc làm"
          onMouseEnter={() => preloadRouteForPath('/')}
          onFocus={() => preloadRouteForPath('/')}
        >
          <BrandMark size={30} sharedTransition decorative />
          <span className="rj-pub-brand-text">
            <span className="rj-pub-brand-name">Rikkei Jobs</span>
            <span className="rj-pub-brand-sub">Cơ hội nghề nghiệp</span>
          </span>
        </Link>

        <nav className="rj-pub-nav-links" aria-label="Điều hướng công khai">
          <NavLink
            to="/jobs"
            className={({ isActive }) => `rj-pub-nav-link${isActive ? ' is-active' : ''}`}
            onMouseEnter={() => preloadRouteForPath('/jobs')}
            onFocus={() => preloadRouteForPath('/jobs')}
          >
            <Icon name="briefcase" size={16} />
            <span>Việc làm</span>
          </NavLink>
        </nav>

        <div className="rj-pub-topbar-actions">
          <ThemeSwitch dismissKey={location.pathname} />
          {isAuthenticated ? (
            <Link
              to={portalPath}
              className="rj-btn rj-btn-primary rj-btn-sm rj-pub-login-btn"
              onMouseEnter={() => preloadRouteForPath(portalPath)}
              onFocus={() => preloadRouteForPath(portalPath)}
            >
              <Icon name="user" size={16} />
              <span>Trang cá nhân</span>
            </Link>
          ) : (
            <Link
              to="/login"
              className="rj-btn rj-btn-primary rj-btn-sm rj-pub-login-btn"
              onMouseEnter={() => preloadRouteForPath('/login')}
              onFocus={() => preloadRouteForPath('/login')}
            >
              <span>Đăng nhập</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
};

export default PublicTopBar;
