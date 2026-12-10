import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { Select } from '../../../shared/components/Select';
import { getAiLogs, getAiUsage } from './api';
import type { AiFeature, AiLog, AiLogPage, AiStatus, AiUsageSummary, LogFilters } from './types';
import { FEATURE_LABELS, STATUS_LABELS } from './types';
import { UsageChart } from './UsageChart';
import { AiLogDetail } from './AiLogDetail';
import './aiAdmin.css';

function initialFilters(): LogFilters {
  const today = new Date();
  const from = new Date(today);
  from.setUTCDate(from.getUTCDate() - 29);
  return {
    feature: '',
    userId: '',
    status: '',
    from: from.toISOString().slice(0, 10),
    to: today.toISOString().slice(0, 10),
  };
}

export function AiLogsPage() {
  const [filters, setFilters] = useState<LogFilters>(initialFilters);
  const [query, setQuery] = useState(() => ({ filters, page: 0, refresh: 0 }));
  const [logs, setLogs] = useState<AiLogPage | null>(null);
  const [summary, setSummary] = useState<AiUsageSummary | null>(null);
  const [selected, setSelected] = useState<AiLog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dateError, setDateError] = useState('');
  const [chartExpanded, setChartExpanded] = useState(true);
  const chartPanelId = useId();

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getAiLogs(query.filters, query.page, controller.signal),
      getAiUsage(query.filters.from, query.filters.to, controller.signal),
    ])
      .then(([page, usage]) => {
        if (!controller.signal.aborted) {
          setLogs(page);
          setSummary(usage);
          setError('');
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted)
          setError(err instanceof Error ? err.message : 'Không tải được nhật ký AI.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [query]);

  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const span = (Date.parse(filters.to) - Date.parse(filters.from)) / 86_400_000;
    if (!Number.isFinite(span) || span < 0 || span > 365) {
      setDateError('Chọn khoảng ngày theo thứ tự, tối đa 366 ngày.');
      return;
    }
    setDateError('');
    setLoading(true);
    setQuery({ filters, page: 0, refresh: query.refresh + 1 });
  };

  const movePage = (page: number) => {
    setLoading(true);
    setQuery({ ...query, page });
  };

  const setFilter = <K extends keyof LogFilters>(key: K, value: LogFilters[K]) =>
    setFilters({ ...filters, [key]: value });

  const totalPages = logs ? Math.max(1, Math.ceil(logs.total / logs.size)) : 0;

  const usageTotals = useMemo(() => {
    if (!summary || loading || error) {
      return null;
    }
    let ok = 0;
    let errors = 0;
    let blocked = 0;
    for (const bucket of summary.byFeature) {
      ok += bucket.ok;
      errors += bucket.errors;
      blocked += bucket.blocked;
    }
    return { ok, errors, blocked };
  }, [summary, loading, error]);

  return (
    <div className="ai-admin rj-stack-md">
      <header className="rj-cmd-header">
        <div className="rj-cmd-header-main">
          <div className="rj-cmd-kicker">
            <Icon name="clock" size={14} />
            <span>Quản trị / Trợ lý nghề nghiệp</span>
          </div>
          <h1 className="rj-cmd-title">Nhật ký AI</h1>
          <p className="rj-cmd-sub">
            Đối chiếu nội dung đã che dữ liệu và theo dõi lượt dùng theo chuẩn UTC.
          </p>
        </div>

        <div className="rj-cmd-actions">
          {summary && !loading && !error && (
            <button
              type="button"
              className="rj-btn rj-btn-secondary"
              aria-expanded={chartExpanded}
              aria-controls={chartPanelId}
              onClick={() => setChartExpanded((prev) => !prev)}
            >
              <Icon
                name="chevron-down"
                size={16}
                className={chartExpanded ? 'rj-chevron is-open' : 'rj-chevron'}
              />
              <span>{chartExpanded ? 'Thu gọn biểu đồ' : 'Mở biểu đồ'}</span>
            </button>
          )}
          <Link to="/admin/ai-config" className="rj-btn rj-btn-secondary">
            <Icon name="shield-check" size={16} />
            <span>Cấu hình AI</span>
          </Link>
        </div>
      </header>

      <section
        className="rj-kpi-ribbon ai-logs-summary-bar"
        aria-label="Tổng hợp truy vấn nhật ký AI"
      >
        <div className="rj-kpi-cell">
          <span className="rj-kpi-label">Tổng bản ghi khớp</span>
          <strong className="rj-kpi-val rj-tabular-nums ai-kpi-count" role="status">
            {loading
              ? 'Đang tải nhật ký AI...'
              : !error && logs
                ? logs.totalCapped
                  ? `${logs.total.toLocaleString('vi-VN')}+ bản ghi phù hợp.`
                  : `${logs.total} bản ghi phù hợp.`
                : 'Chưa có thống kê bản ghi.'}
          </strong>
          <span className="rj-kpi-meta">Theo bộ lọc nhật ký đang áp dụng</span>
        </div>

        <div className="rj-kpi-cell">
          <span className="rj-kpi-label">Thành công / Lỗi / Chặn</span>
          <strong className="rj-kpi-val rj-tabular-nums">
            {usageTotals
              ? `${usageTotals.ok.toLocaleString('vi-VN')} / ${usageTotals.errors.toLocaleString('vi-VN')} / ${usageTotals.blocked.toLocaleString('vi-VN')}`
              : '—'}
          </strong>
          <span className="rj-kpi-meta">Tổng hợp tất cả tài khoản theo khung UTC</span>
        </div>

        <div className="rj-kpi-cell">
          <span className="rj-kpi-label">Khoảng UTC</span>
          <strong className="rj-kpi-val rj-mono rj-tabular-nums ai-kpi-range">
            {summary
              ? `${summary.from} → ${summary.to}`
              : `${query.filters.from} → ${query.filters.to}`}
          </strong>
          <span className="rj-kpi-meta">Múi giờ UTC · Tối đa 366 ngày</span>
        </div>
      </section>

      {error && (
        <ErrorState
          title="Không thể tải nhật ký AI"
          message={error}
          onRetry={() => {
            setLoading(true);
            setQuery({ ...query, refresh: query.refresh + 1 });
          }}
        />
      )}

      {summary && !loading && !error && (
        <UsageChart id={chartPanelId} hidden={!chartExpanded} summary={summary} />
      )}

      <section className="rj-docked-panel ai-logs-panel">
        <form
          className="rj-docked-toolbar ai-log-filters"
          onSubmit={apply}
          aria-label="Bộ lọc nhật ký"
        >
          <Select
            label="Tính năng"
            value={filters.feature}
            onChange={(e) => setFilter('feature', e.target.value as AiFeature | '')}
          >
            <option value="">Tất cả tính năng</option>
            {Object.entries(FEATURE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>

          <label className="ai-field">
            <span className="rj-label">Mã tài khoản</span>
            <input
              className="rj-input rj-tabular-nums"
              type="number"
              min="1"
              step="1"
              value={filters.userId}
              onChange={(e) => setFilter('userId', e.target.value)}
            />
          </label>

          <Select
            label="Trạng thái"
            value={filters.status}
            onChange={(e) => setFilter('status', e.target.value as AiStatus | '')}
          >
            <option value="">Tất cả trạng thái</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>

          <label className="ai-field">
            <span className="rj-label">Từ ngày (UTC)</span>
            <input
              className="rj-input rj-tabular-nums"
              type="date"
              required
              value={filters.from}
              onChange={(e) => setFilter('from', e.target.value)}
            />
          </label>

          <label className="ai-field">
            <span className="rj-label">Đến ngày (UTC)</span>
            <input
              className="rj-input rj-tabular-nums"
              type="date"
              required
              value={filters.to}
              onChange={(e) => setFilter('to', e.target.value)}
              aria-invalid={!!dateError}
              aria-describedby={dateError ? 'ai-date-error' : undefined}
            />
          </label>

          <div className="ai-log-filter-submit">
            <button type="submit" className="rj-btn rj-btn-primary" disabled={loading}>
              <Icon name="search" size={16} />
              <span>Áp dụng bộ lọc</span>
            </button>
          </div>

          {dateError && (
            <div id="ai-date-error" role="alert" className="rj-alert rj-alert-danger rj-mb-0">
              <Icon name="alert-circle" size={18} />
              <span>
                <span className="rj-error-state-prefix">Lỗi:</span> <span>{dateError}</span>
              </span>
            </div>
          )}
        </form>

        <div
          className="ai-logs-table-section"
          aria-busy={loading}
          aria-label="Danh sách nhật ký AI"
        >
          {loading ? (
            <div className="ai-logs-state">
              <ListSkeleton
                variant="table-row"
                count={5}
                columns={8}
                label="Đang tải nhật ký AI..."
              />
            </div>
          ) : !error && logs?.items.length === 0 ? (
            <div className="ai-logs-state">
              <EmptyState
                compact
                icon="clock"
                title="Không có nhật ký phù hợp"
                description="Không có nhật ký khớp bộ lọc. Thử đổi ngày hoặc trạng thái."
              />
            </div>
          ) : (
            !error &&
            logs && (
              <div
                className="rj-table-wrap ai-logs-table-wrap"
                role="region"
                aria-label="Bảng nhật ký AI"
                tabIndex={0}
              >
                <table className="rj-data-table rj-data-table--compact">
                  <caption>Nhật ký gọi AI · Mới nhất trước</caption>
                  <thead>
                    <tr>
                      <th scope="col">Thời gian</th>
                      <th scope="col">Tài khoản</th>
                      <th scope="col">Tính năng</th>
                      <th scope="col">Mô hình</th>
                      <th scope="col">Trạng thái</th>
                      <th scope="col" className="is-numeric">
                        Token vào / ra
                      </th>
                      <th scope="col" className="is-numeric">
                        Độ trễ
                      </th>
                      <th scope="col">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.items.map((log) => (
                      <tr key={log.id}>
                        <td className="rj-tabular-nums">
                          <time dateTime={log.createdAt}>
                            {new Date(log.createdAt).toLocaleString('vi-VN')}
                          </time>
                        </td>
                        <td className="rj-tabular-nums">#{log.userId}</td>
                        <td>{FEATURE_LABELS[log.feature]}</td>
                        <td>
                          {log.provider}
                          <br />
                          <small>{log.model}</small>
                        </td>
                        <td>
                          <span
                            className={`rj-badge ai-status ${
                              log.status === 'OK'
                                ? 'rj-badge-success'
                                : log.status === 'ERROR'
                                  ? 'rj-badge-error'
                                  : 'rj-badge-warning'
                            }`}
                          >
                            {STATUS_LABELS[log.status]}
                          </span>
                        </td>
                        <td className="is-numeric">
                          {log.tokensIn ?? '—'} / {log.tokensOut ?? '—'}
                        </td>
                        <td className="is-numeric">{log.latencyMs} ms</td>
                        <td>
                          <button
                            type="button"
                            className="rj-btn rj-btn-secondary rj-btn-sm"
                            onClick={() => setSelected(log)}
                            aria-label={`Xem chi tiết lượt gọi #${log.id}`}
                          >
                            <Icon name="eye" size={15} />
                            <span>Xem</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {logs && totalPages > 1 && (
            <div className="ai-logs-pagination">
              {logs.totalCapped ? (
                <div className="rj-row-between ai-pagination-capped-wrap">
                  <span className="rj-pagination-summary rj-tabular-nums">
                    Trang {query.page + 1} / {totalPages}+
                  </span>
                  <Pagination
                    className="ai-pagination-capped"
                    currentPage={query.page + 1}
                    totalPages={totalPages}
                    onPageChange={(nextPage) => movePage(nextPage - 1)}
                    disabled={loading}
                    ariaLabel="Phân trang nhật ký"
                  />
                </div>
              ) : (
                <Pagination
                  currentPage={query.page + 1}
                  totalPages={totalPages}
                  onPageChange={(nextPage) => movePage(nextPage - 1)}
                  disabled={loading}
                  ariaLabel="Phân trang nhật ký"
                />
              )}
            </div>
          )}
        </div>
      </section>

      {selected && <AiLogDetail log={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
