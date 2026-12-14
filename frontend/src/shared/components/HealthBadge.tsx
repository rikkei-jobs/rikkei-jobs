import React from 'react';
import type { BackendHealthStatus } from '../api/health';

interface HealthBadgeProps {
  status: BackendHealthStatus;
  details?: string;
  onRefresh?: () => void;
  isLoading?: boolean;
}

export const HealthBadge: React.FC<HealthBadgeProps> = ({
  status,
  details,
  onRefresh,
  isLoading = false,
}) => {
  const getBadgeClass = (s: BackendHealthStatus) => {
    switch (s) {
      case 'UP':
        return 'rj-badge rj-badge-success';
      case 'DOWN':
        return 'rj-badge rj-badge-error';
      case 'CONNECTING...':
      default:
        return 'rj-badge rj-badge-warning';
    }
  };

  return (
    <div className="rj-surface-card rj-stack-sm" data-testid="health-card">
      <div className="rj-row-between">
        <span className="rj-role-card-title">Trạng thái kết nối hệ thống:</span>
        <span
          className={getBadgeClass(status)}
          data-testid="backend-status-badge"
          aria-live="polite"
        >
          {status}
        </span>
      </div>
      {details && <p className="rj-role-card-desc">{details}</p>}
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="rj-btn rj-btn-primary rj-btn-sm"
          aria-label="Kiểm tra lại trạng thái hệ thống"
        >
          {isLoading ? 'Đang kiểm tra...' : 'Kiểm tra lại'}
        </button>
      )}
    </div>
  );
};
