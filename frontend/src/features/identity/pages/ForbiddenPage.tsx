import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../../../shared/components/Icon';
import { getRoleLabel } from '../../../shared/i18n/enumLabels';
import { navigateWithTransition } from '../../../shared/utils/motion';
import { preloadRouteForPath } from '../../../shared/utils/routeLazy';
import { SharedAppLayout } from '../components/SharedAppLayout';
import { getRoleShellVisuals, useIsInsidePersistentShell } from '../context/RoleShellContext';
import { useAuth } from '../context/useAuth';
import { getRoleHomePath } from '../utils/roleUtils';

export const ForbiddenPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const insidePersistentShell = useIsInsidePersistentShell();
  const roleLabel = getRoleLabel(user?.role);
  const homePath = getRoleHomePath(user?.role);
  const { badgeClass, icon } = getRoleShellVisuals(user?.role);

  const handleNavigate = (event: React.MouseEvent<HTMLAnchorElement>, targetPath: string) => {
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
    event.preventDefault();
    void navigateWithTransition(
      () => navigate(targetPath),
      () => preloadRouteForPath(targetPath),
    );
  };

  const content = (
    <section className="rj-diagnostic-strip" aria-labelledby="forbidden-title">
      <div className="rj-diagnostic-head">
        <span className="rj-diagnostic-code" aria-label="Mã lỗi 403">
          403
        </span>
        <div className="rj-stack-xs rj-flex-1">
          <span className="rj-cmd-kicker">
            <Icon name="shield" size={15} />
            <span>Truy cập bị từ chối</span>
          </span>
          <h1 id="forbidden-title" className="rj-cmd-title">
            Bạn không có quyền truy cập trang này
          </h1>
          <p className="rj-cmd-sub">Tài khoản của bạn không được cấp quyền truy cập khu vực này.</p>
        </div>
      </div>

      <div className="rj-diagnostic-grid">
        <div className="rj-diagnostic-cell">
          <span className="rj-kpi-label">Vai trò hiện tại</span>
          <div>
            <span className={`rj-role-badge ${badgeClass}`}>{roleLabel}</span>
          </div>
        </div>

        <div className="rj-diagnostic-cell">
          <span className="rj-kpi-label">Không gian được cấp phép</span>
          <span className="rj-cmd-sub">
            Điều hướng qua thanh bên theo đúng vai trò tài khoản đang đăng nhập.
          </span>
        </div>

        <div className="rj-diagnostic-cell">
          <span className="rj-kpi-label">Nguyên nhân từ chối</span>
          <span className="rj-cmd-sub">
            Đường dẫn yêu cầu quyền truy cập thuộc nhóm vai trò khác trong hệ thống.
          </span>
        </div>
      </div>

      <div className="rj-diagnostic-foot">
        <span className="rj-cmd-sub">
          Nếu cần cấp quyền bổ sung, vui lòng liên hệ Quản trị viên hệ thống.
        </span>
        <div className="rj-row">
          <Link
            to="/jobs"
            className="rj-btn rj-btn-quiet"
            onMouseEnter={() => {
              void preloadRouteForPath('/jobs');
            }}
            onFocus={() => {
              void preloadRouteForPath('/jobs');
            }}
            onClick={(event) => handleNavigate(event, '/jobs')}
          >
            <Icon name="briefcase" size={18} />
            <span>Tìm việc công khai</span>
          </Link>

          <Link
            to={homePath}
            className="rj-btn rj-btn-primary"
            onMouseEnter={() => {
              void preloadRouteForPath(homePath);
            }}
            onFocus={() => {
              void preloadRouteForPath(homePath);
            }}
            onClick={(event) => handleNavigate(event, homePath)}
          >
            <Icon name="arrow-left" size={18} />
            <span>Quay lại trang chủ</span>
          </Link>
        </div>
      </div>
    </section>
  );

  if (insidePersistentShell) {
    return content;
  }

  return (
    <SharedAppLayout roleBadgeClass={badgeClass} roleIcon={icon}>
      {content}
    </SharedAppLayout>
  );
};

export default ForbiddenPage;
