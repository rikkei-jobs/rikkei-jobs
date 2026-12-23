import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../../../shared/components/EmptyState';
import { ErrorState } from '../../../../shared/components/ErrorState';
import { Icon } from '../../../../shared/components/Icon';
import { ListSkeleton } from '../../../../shared/components/ListSkeleton';
import { hasPlayedMotionOnce, markMotionPlayed } from '../../../../shared/utils/motion';
import {
  FEATURE_LABELS,
  getAiConfig,
  getAiUsage,
  type AiConfig,
  type AiProvider,
  type AiUsageSummary,
} from '../../../ai';
import { useAuth } from '../../context/useAuth';
import { RoleHomeLayout } from './RoleHomeLayout';

const PROVIDER_LABELS: Readonly<Record<AiProvider, string>> = {
  MOCK: 'Mô phỏng nội bộ',
  OPENAI: 'OpenAI',
  GEMINI: 'Google Gemini',
  CLAUDE: 'Anthropic Claude',
};

function getLast30DaysRange(): { readonly from: string; readonly to: string } {
  const today = new Date();
  const from = new Date(today);
  from.setUTCDate(from.getUTCDate() - 29);
  return {
    from: from.toISOString().slice(0, 10),
    to: today.toISOString().slice(0, 10),
  };
}

function isValidAiConfig(data: unknown): data is AiConfig {
  return (
    Boolean(data) &&
    typeof data === 'object' &&
    typeof (data as AiConfig).provider === 'string' &&
    typeof (data as AiConfig).model === 'string' &&
    typeof (data as AiConfig).enabled === 'boolean'
  );
}

function isValidAiUsage(data: unknown): data is AiUsageSummary {
  return (
    Boolean(data) &&
    typeof data === 'object' &&
    Array.isArray((data as AiUsageSummary).byFeature) &&
    Array.isArray((data as AiUsageSummary).daily)
  );
}

export const AdminHomePage: React.FC = () => {
  const { user, accessToken } = useAuth();

  const [playEntrance] = useState<boolean>(() => !hasPlayedMotionOnce('admin-home-entrance'));
  useEffect(() => {
    markMotionPlayed('admin-home-entrance');
  }, []);

  const canFetchLiveData = Boolean(
    accessToken && accessToken !== 'dev-preview-token' && user?.role === 'ADMIN',
  );

  const [isConfigLoading, setIsConfigLoading] = useState<boolean>(canFetchLiveData);
  const [config, setConfig] = useState<AiConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  const [isUsageLoading, setIsUsageLoading] = useState<boolean>(canFetchLiveData);
  const [usage, setUsage] = useState<AiUsageSummary | null>(null);
  const [usageError, setUsageError] = useState<string | null>(null);

  const [reloadSeq, setReloadSeq] = useState(0);
  const reload = () => {
    setIsConfigLoading(true);
    setIsUsageLoading(true);
    setReloadSeq((seq) => seq + 1);
  };

  useEffect(() => {
    if (!canFetchLiveData) {
      return undefined;
    }

    let cancelled = false;
    const controller = new AbortController();
    const { from, to } = getLast30DaysRange();

    const loadConfig = async () => {
      try {
        const data = await getAiConfig(controller.signal);
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setConfig(isValidAiConfig(data) ? data : null);
        setConfigError(null);
      } catch {
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setConfig(null);
        setConfigError('Chưa thể tải cấu hình trợ lý AI lúc này.');
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setIsConfigLoading(false);
        }
      }
    };

    const loadUsage = async () => {
      try {
        const data = await getAiUsage(from, to, controller.signal);
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setUsage(isValidAiUsage(data) ? data : null);
        setUsageError(null);
      } catch {
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setUsage(null);
        setUsageError('Chưa thể tải thống kê lượt gọi AI trong 30 ngày qua.');
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setIsUsageLoading(false);
        }
      }
    };

    void Promise.allSettled([loadConfig(), loadUsage()]);

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [canFetchLiveData, reloadSeq]);

  const usageTotals = useMemo(() => {
    if (!usage) {
      return null;
    }
    let calls = 0;
    let ok = 0;
    for (const bucket of usage.byFeature) {
      calls += bucket.calls;
      ok += bucket.ok;
    }
    return {
      calls,
      ok,
      successRateLabel: calls > 0 ? `${Math.round((ok / calls) * 100)}%` : '—',
    };
  }, [usage]);

  const activeProviderLabel = config
    ? config.enabled
      ? (PROVIDER_LABELS[config.provider] ?? config.provider)
      : 'Đang tạm tắt'
    : '—';

  return (
    <RoleHomeLayout
      roleTitle="Quản trị viên"
      roleBadgeClass="rj-role-admin"
      roleIcon="shield"
      description="Quản lý danh mục kỹ năng, trọng số đánh giá, xử lý báo sai bằng chứng và nhật ký hệ thống."
      density="dense"
      isLoading={isConfigLoading || isUsageLoading}
    >
      <div className={`rj-role-home rj-stack-md${playEntrance ? ' is-entering' : ''}`}>
        <header className="rj-cmd-header" aria-labelledby="admin-hero-heading">
          <div className="rj-cmd-header-main">
            <div className="rj-cmd-kicker">
              <span className="rj-role-badge rj-role-admin">
                <Icon name="shield" size={14} />
                <span>Không gian quản trị</span>
              </span>
            </div>
            <h1 id="admin-hero-heading" className="rj-cmd-title">
              Quản trị hệ thống &amp; Trợ lý AI
            </h1>
            <p className="rj-cmd-sub">
              {user?.fullName || 'Người dùng'} • Quản lý danh mục kỹ năng, trọng số đánh giá, xử lý
              báo sai bằng chứng và nhật ký hệ thống.
            </p>
          </div>

          <div className="rj-cmd-actions">
            <Link className="rj-btn rj-btn-primary" to="/admin/ai-config">
              <Icon name="sliders" size={16} />
              <span>Mở cấu hình AI</span>
            </Link>
          </div>
        </header>

        <section className="rj-kpi-ribbon" aria-label="Chỉ số vận hành AI">
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Provider AI đang bật</span>
            <strong className="rj-kpi-val">{activeProviderLabel}</strong>
            <span className="rj-kpi-meta">
              {config
                ? config.enabled
                  ? 'Đang hoạt động'
                  : 'Đang tạm tắt'
                : 'Đang kiểm tra cấu hình'}
            </span>
          </div>
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Tổng lượt gọi 30 ngày</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {usageTotals ? usageTotals.calls.toLocaleString('vi-VN') : '—'}
            </strong>
            <span className="rj-kpi-meta">Theo khung UTC</span>
          </div>
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Tỷ lệ thành công %</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {usageTotals ? usageTotals.successRateLabel : '—'}
            </strong>
            <span className="rj-kpi-meta">Tổng hợp theo các tính năng</span>
          </div>
        </section>

        <div className="rj-split-console rj-split-50-50">
          <section
            className="rj-docked-panel rj-role-async-slot rj-admin-config-slot"
            aria-labelledby="admin-ai-overview-heading"
          >
            <div className="rj-docked-panel-head">
              <div>
                <h2 id="admin-ai-overview-heading" className="rj-docked-panel-title">
                  Cấu hình &amp; bảo vệ dữ liệu cá nhân
                </h2>
                <p className="rj-cmd-sub">
                  Tóm tắt mô hình đang áp dụng và quy tắc che thông tin nhạy cảm trước khi gửi.
                </p>
              </div>
              <Link className="rj-btn rj-btn-secondary rj-btn-sm" to="/admin/ai-logs">
                <Icon name="clock" size={16} />
                <span>Nhật ký AI</span>
              </Link>
            </div>

            <div className="rj-docked-panel-body rj-stack-md">
              {isConfigLoading ? (
                <ListSkeleton variant="card" count={2} label="Đang tải cấu hình AI" />
              ) : configError ? (
                <ErrorState
                  title="Không thể tải cấu hình AI"
                  headingLevel={3}
                  message={configError}
                  onRetry={reload}
                />
              ) : !config ? (
                <EmptyState
                  compact
                  headingLevel={3}
                  icon="shield-check"
                  title="Chưa có dữ liệu cấu hình AI"
                  description="Mở trang Cấu hình AI để thiết lập nhà cung cấp, mô hình và hạn mức mỗi tài khoản."
                />
              ) : (
                <table className="rj-info-table rj-density-dense">
                  <tbody>
                    <tr>
                      <th>Nhà cung cấp</th>
                      <td>{PROVIDER_LABELS[config.provider] ?? config.provider}</td>
                    </tr>
                    <tr>
                      <th>Mô hình</th>
                      <td className="rj-mono">{config.model}</td>
                    </tr>
                    <tr>
                      <th>Trạng thái phục vụ</th>
                      <td>
                        <span
                          className={`rj-badge ${
                            config.enabled ? 'rj-badge-success' : 'rj-badge-warning'
                          }`}
                        >
                          <Icon name={config.enabled ? 'check-circle' : 'alert-circle'} size={14} />
                          <span>{config.enabled ? 'Đang bật' : 'Đang tạm tắt'}</span>
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <th>Hạn mức / ngày</th>
                      <td className="rj-tabular-nums">
                        {config.dailyLimitPerUser.toLocaleString('vi-VN')} lượt / tài khoản
                      </td>
                    </tr>
                    <tr>
                      <th>Nhiệt độ / Token tối đa</th>
                      <td className="rj-tabular-nums">
                        {config.temperature} · {config.maxTokens.toLocaleString('vi-VN')} token
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}

              <div className="rj-surface-card--inset rj-accent-left rj-stack-xs">
                <strong className="rj-cand-skill">Quy tắc bảo vệ dữ liệu cá nhân</strong>
                <p className="rj-role-card-desc">
                  Email, số điện thoại Việt Nam và số căn cước được thay thế tự động trước khi gửi
                  tới mô hình; nhật ký AI chỉ lưu nội dung đã che.
                </p>
              </div>

              <div className="rj-row-between rj-divider-top">
                <span className="rj-cand-meta">
                  <span>Danh mục kỹ năng &amp; trọng số</span> · Xử lý báo sai bằng chứng
                </span>
                <span className="rj-card-soon-badge">Sắp ra mắt</span>
              </div>
            </div>
          </section>

          <aside
            className="rj-docked-panel rj-role-async-slot rj-admin-usage-slot"
            aria-labelledby="admin-ai-usage-heading"
          >
            <div className="rj-docked-panel-head">
              <div>
                <h2 id="admin-ai-usage-heading" className="rj-docked-panel-title">
                  Lượt gọi theo tính năng
                </h2>
                <p className="rj-cmd-sub">Tổng hợp 30 ngày gần nhất theo từng nhóm tính năng AI.</p>
              </div>
            </div>

            <div className="rj-docked-panel-body">
              {isUsageLoading ? (
                <ListSkeleton variant="card" count={2} label="Đang tải thống kê lượt gọi AI" />
              ) : usageError ? (
                <ErrorState
                  title="Không thể tải thống kê AI"
                  headingLevel={3}
                  message={usageError}
                  onRetry={reload}
                />
              ) : !usage || usage.byFeature.length === 0 ? (
                <EmptyState
                  compact
                  headingLevel={3}
                  icon="sparkles"
                  title="Chưa có lượt gọi AI trong 30 ngày qua"
                  description="Số liệu theo từng tính năng sẽ hiển thị tại đây khi phát sinh lượt gọi mới."
                />
              ) : (
                <ul className="rj-list-reset rj-stack-sm">
                  {usage.byFeature.map((bucket, idx) => (
                    <li
                      key={bucket.feature ?? `bucket-${idx}`}
                      className="rj-cand-tile rj-stack-xs"
                    >
                      <div className="rj-row-between">
                        <strong className="rj-cand-skill">
                          {bucket.feature
                            ? (FEATURE_LABELS[bucket.feature] ?? bucket.feature)
                            : 'Tổng'}
                        </strong>
                        <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                          {bucket.calls.toLocaleString('vi-VN')} lượt
                        </span>
                      </div>
                      <p className="rj-cand-meta rj-tabular-nums">
                        Thành công: {bucket.ok} · Lỗi: {bucket.errors} · Bị chặn: {bucket.blocked}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      </div>
    </RoleHomeLayout>
  );
};

export default AdminHomePage;
