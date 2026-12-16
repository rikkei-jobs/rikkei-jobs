import React, { useEffect, useId, useState } from 'react';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { Select } from '../../../shared/components/Select';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  formatApplicationDateTime,
  getContactAccessViaLabel,
  isAbortError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import { TruncatedCellText } from '../components/TruncatedCellText';
import type { CompanySummaryOption, PageResponse, StaffContactAccessLogResponse } from '../types';
import '../styles/recruitment.css';

const PAGE_SIZE = 20;

export const StaffContactLogsPage: React.FC = () => {
  const companyFieldId = useId();
  const userFieldId = useId();
  const fromFieldId = useId();
  const toFieldId = useId();

  const [companies, setCompanies] = useState<readonly CompanySummaryOption[]>([]);
  const [companyIdInput, setCompanyIdInput] = useState('');
  const [userIdInput, setUserIdInput] = useState('');
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');

  const [appliedFilters, setAppliedFilters] = useState<{
    readonly companyId?: number;
    readonly userId?: number;
    readonly from?: string;
    readonly to?: string;
  }>({});
  const [filterError, setFilterError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [retryCount, setRetryCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PageResponse<StaffContactAccessLogResponse> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const loadCompanies = async () => {
      try {
        const list = await recruitmentApi.getStaffCompanies(controller.signal);
        if (!controller.signal.aborted) {
          setCompanies(list);
        }
      } catch {
        // Non-blocking: filter dropdown degrades cleanly to "All companies"
      }
    };
    void loadCompanies();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    const loadLogs = async () => {
      try {
        setLoading(true);
        setError(null);
        const result = await recruitmentApi.listStaffContactAccessLogs(
          {
            companyId: appliedFilters.companyId,
            userId: appliedFilters.userId,
            from: appliedFilters.from,
            to: appliedFilters.to,
            page,
            size: PAGE_SIZE,
          },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setData(result);
        }
      } catch (err: unknown) {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setError(mapRecruitmentError(err, 'contact'));
          setData(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadLogs();
    return () => controller.abort();
  }, [appliedFilters, page, retryCount]);

  const handleApplyFilters = (event: React.FormEvent) => {
    event.preventDefault();
    setFilterError(null);

    const parsedUserId = userIdInput.trim() ? Number(userIdInput.trim()) : undefined;
    if (parsedUserId !== undefined && (!Number.isInteger(parsedUserId) || parsedUserId <= 0)) {
      setFilterError('ID ứng viên phải là số nguyên dương.');
      return;
    }

    if (fromInput && toInput && fromInput > toInput) {
      setFilterError('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.');
      return;
    }

    const parsedCompanyId = companyIdInput ? Number(companyIdInput) : undefined;
    setPage(1);
    setAppliedFilters({
      companyId: parsedCompanyId,
      userId: parsedUserId,
      from: fromInput ? `${fromInput}T00:00:00+07:00` : undefined,
      to: toInput ? `${toInput}T23:59:59+07:00` : undefined,
    });
  };

  const handleResetFilters = () => {
    setCompanyIdInput('');
    setUserIdInput('');
    setFromInput('');
    setToInput('');
    setFilterError(null);
    setPage(1);
    setAppliedFilters({});
  };

  const items = data?.items ?? [];

  return (
    <RoleHomeLayout
      roleTitle="Cán bộ (Staff)"
      roleBadgeClass="rj-role-staff"
      roleIcon="briefcase"
      description="Theo dõi và kiểm tra nhật ký các lần HR truy cập xem thông tin liên hệ của ứng viên."
    >
      <div className="rj-stack-lg">
        <div className="rj-row-between rj-wrap">
          <div className="rj-stack-xs">
            <h1 className="rj-page-title">Nhật ký xem liên hệ ứng viên</h1>
            <p className="rec-total-summary">
              {data
                ? `${data.totalItems} lượt xem thông tin liên hệ được ghi nhận.`
                : 'Nhật ký kiểm soát quyền riêng tư UT-03.'}
            </p>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            disabled={loading}
            onClick={() => setRetryCount((prev) => prev + 1)}
          >
            <Icon name="refresh" size={16} />
            <span>Làm mới</span>
          </button>
        </div>

        <section
          className="rj-docked-panel rec-filter-card"
          aria-label="Bộ lọc nhật ký xem liên hệ"
        >
          <div className="rj-docked-panel-body">
            <form onSubmit={handleApplyFilters} className="rj-stack-md" noValidate>
              <div className="rj-row-gap-3 rj-wrap rec-toolbar">
                <div className="rj-stack-xs rec-filter-control">
                  <label htmlFor={companyFieldId} className="rj-field-label">
                    Doanh nghiệp
                  </label>
                  <Select
                    id={companyFieldId}
                    value={companyIdInput}
                    onChange={(event) => setCompanyIdInput(event.target.value)}
                  >
                    <option value="">Tất cả doanh nghiệp</option>
                    {companies.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="rj-stack-xs rec-filter-field">
                  <label htmlFor={userFieldId} className="rj-field-label">
                    ID ứng viên
                  </label>
                  <input
                    id={userFieldId}
                    type="number"
                    min={1}
                    className="rj-input"
                    value={userIdInput}
                    onChange={(event) => setUserIdInput(event.target.value)}
                    placeholder="Ví dụ: 2"
                  />
                </div>

                <div className="rj-stack-xs rec-filter-field">
                  <label htmlFor={fromFieldId} className="rj-field-label">
                    Từ ngày
                  </label>
                  <input
                    id={fromFieldId}
                    type="date"
                    className="rj-input"
                    value={fromInput}
                    onChange={(event) => setFromInput(event.target.value)}
                  />
                </div>

                <div className="rj-stack-xs rec-filter-field">
                  <label htmlFor={toFieldId} className="rj-field-label">
                    Đến ngày
                  </label>
                  <input
                    id={toFieldId}
                    type="date"
                    className="rj-input"
                    value={toInput}
                    onChange={(event) => setToInput(event.target.value)}
                  />
                </div>

                <div className="rj-row-gap-2 rec-filter-actions-col">
                  <button type="submit" className="rj-btn rj-btn-primary">
                    <Icon name="search" size={16} />
                    <span>Áp dụng lọc</span>
                  </button>
                  <button
                    type="button"
                    className="rj-btn rj-btn-ghost"
                    onClick={handleResetFilters}
                  >
                    <span>Đặt lại</span>
                  </button>
                </div>
              </div>

              {filterError && (
                <div className="rj-alert rj-alert-error" role="alert">
                  <Icon name="alert-circle" size={16} />
                  <span>{filterError}</span>
                </div>
              )}
            </form>
          </div>
        </section>

        <section className="rj-docked-panel rec-table-card" aria-label="Bảng nhật ký xem liên hệ">
          <div className="rj-docked-panel-head">
            <h2 className="rj-docked-panel-title">Chi tiết lượt xem liên hệ</h2>
          </div>
          <div className="rj-docked-panel-body">
            {loading ? (
              <ListSkeleton
                variant="table-row"
                count={5}
                columns={5}
                label="Đang tải nhật ký xem liên hệ..."
              />
            ) : error ? (
              <ErrorState
                title="Không thể tải nhật ký xem liên hệ"
                message={error}
                onRetry={() => setRetryCount((prev) => prev + 1)}
              />
            ) : items.length === 0 ? (
              <EmptyState
                icon="clock"
                title="Chưa ghi nhận lượt xem liên hệ nào"
                description="Không có dòng nhật ký phù hợp với bộ lọc hiện tại."
              />
            ) : (
              <div className="rj-table-wrap">
                <table className="rj-table">
                  <thead>
                    <tr>
                      <th>Thời gian truy cập</th>
                      <th>Doanh nghiệp</th>
                      <th>Tài khoản HR</th>
                      <th>Ứng viên</th>
                      <th>Hình thức truy cập</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((log) => (
                      <tr key={log.id}>
                        <td className="rj-tabular-nums">
                          {formatApplicationDateTime(log.createdAt)}
                        </td>
                        <td>
                          <TruncatedCellText
                            text={log.companyName || `Công ty #${log.companyId}`}
                            className="rec-cell-subtext rec-cell-ellipsis"
                          />
                        </td>
                        <td>
                          <TruncatedCellText
                            text={log.hrName || `HR #${log.hrId}`}
                            className="rec-cell-subtext rec-cell-ellipsis"
                          />
                        </td>
                        <td>
                          <strong>
                            <TruncatedCellText
                              text={log.candidateName || `Ứng viên #${log.userId}`}
                              className="rec-cell-subtext rec-cell-ellipsis"
                            />
                          </strong>
                          <span className="rj-cand-meta"> (#{log.userId})</span>
                        </td>
                        <td>
                          <span
                            className={`rj-badge ${
                              log.via === 'APPLICATION' ? 'rj-badge-brand' : 'rj-badge-success'
                            }`}
                          >
                            <Icon
                              name={log.via === 'APPLICATION' ? 'briefcase' : 'check-circle'}
                              size={14}
                            />
                            <span>
                              {log.via} ({getContactAccessViaLabel(log.via)})
                            </span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {data && data.totalPages > 1 && (
          <Pagination
            currentPage={data.page}
            totalPages={data.totalPages}
            totalItems={data.totalItems}
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        )}
      </div>
    </RoleHomeLayout>
  );
};

export default StaffContactLogsPage;
