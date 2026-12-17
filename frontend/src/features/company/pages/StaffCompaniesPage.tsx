import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { fetchStaffCompanies } from '../api/staffCompaniesApi';
import { CompanyStatusBadge } from '../components/CompanyStatusBadge';
import type { CompanyProfile, CompanyStatus } from '../types/company.types';

const PAGE_SIZE = 20;

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message.trim().length > 0) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export const StaffCompaniesPage: React.FC = () => {
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedQuery, setAppliedQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<CompanyStatus | ''>('');
  const [page, setPage] = useState<number>(1);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  const currentQueryKey = `${appliedQuery}::${statusFilter}::${page}::${reloadNonce}`;
  const [loadedKey, setLoadedKey] = useState<string>('');
  const [errorState, setErrorState] = useState<{
    readonly key: string;
    readonly message: string;
  } | null>(null);

  const [companies, setCompanies] = useState<readonly CompanyProfile[]>([]);
  const [totalItems, setTotalItems] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);

  const loading = loadedKey !== currentQueryKey && errorState?.key !== currentQueryKey;
  const loadError = errorState?.key === currentQueryKey ? errorState.message : null;
  const hasActiveFilter = appliedQuery.length > 0 || statusFilter !== '';

  useEffect(() => {
    const controller = new AbortController();

    fetchStaffCompanies(
      { q: appliedQuery, status: statusFilter, page, size: PAGE_SIZE },
      controller.signal,
    )
      .then((res) => {
        setCompanies(res.items);
        setTotalItems(res.totalItems);
        setTotalPages(Math.max(1, res.totalPages));
        setErrorState(null);
        setLoadedKey(currentQueryKey);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        setErrorState({
          key: currentQueryKey,
          message: extractErrorMessage(error, 'Không thể tải danh sách doanh nghiệp.'),
        });
      });

    return () => {
      controller.abort();
    };
  }, [appliedQuery, statusFilter, page, currentQueryKey]);

  const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAppliedQuery(searchInput.trim());
    setPage(1);
  };

  const handleStatusChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    setStatusFilter(event.target.value as CompanyStatus | '');
    setPage(1);
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setAppliedQuery('');
    setStatusFilter('');
    setPage(1);
  };

  return (
    <RoleHomeLayout
      roleTitle="Nhân viên vận hành"
      roleBadgeClass="rj-role-staff"
      roleIcon="building"
      hideAccountCard
      density="dense"
      isLoading={loading}
    >
      <div className="rj-page rj-stack-md">
        <header className="rj-cmd-header">
          <div className="rj-cmd-header-main">
            <span className="rj-cmd-kicker">Vận hành doanh nghiệp</span>
            <h1 className="rj-cmd-title">Quản lý doanh nghiệp</h1>
            <p className="rj-cmd-sub">
              Tra cứu doanh nghiệp theo tên hoặc mã số thuế, theo dõi số lượng HR, tin tuyển dụng và
              quản lý tài khoản HR.
            </p>
          </div>
          <div className="rj-cmd-actions">
            <Link to="/staff" className="rj-btn rj-btn-secondary">
              <Icon name="arrow-left" size={16} />
              <span>Quay lại trung tâm</span>
            </Link>
          </div>
        </header>

        <section className="rj-docked-panel" aria-labelledby="staff-companies-heading">
          <form className="rj-docked-toolbar" onSubmit={handleSearchSubmit}>
            <div className="rj-form-group" style={{ flex: '1 1 18rem' }}>
              <label htmlFor="staff-companies-search" className="rj-label">
                Tìm theo tên công ty hoặc mã số thuế
              </label>
              <input
                id="staff-companies-search"
                type="search"
                className="rj-input"
                value={searchInput}
                placeholder="Nhập tên doanh nghiệp hoặc MST..."
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>

            <div className="rj-form-group" style={{ minWidth: '11rem' }}>
              <label htmlFor="staff-companies-status" className="rj-label">
                Trạng thái
              </label>
              <select
                id="staff-companies-status"
                className="rj-select"
                value={statusFilter}
                onChange={handleStatusChange}
              >
                <option value="">Tất cả</option>
                <option value="ACTIVE">Hoạt động</option>
                <option value="LOCKED">Đã khóa</option>
              </select>
            </div>

            <div className="rj-row" style={{ alignSelf: 'flex-end' }}>
              <button type="submit" className="rj-btn rj-btn-primary">
                <Icon name="search" size={16} />
                <span>Tìm kiếm</span>
              </button>
              {hasActiveFilter && (
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  onClick={handleResetFilters}
                >
                  Đặt lại
                </button>
              )}
            </div>
          </form>

          <div className="rj-docked-panel-head">
            <h2 id="staff-companies-heading" className="rj-docked-panel-title">
              Danh sách doanh nghiệp
            </h2>
            {!loading && !loadError && (
              <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                {totalItems} doanh nghiệp
              </span>
            )}
          </div>

          <div className="rj-docked-panel-body">
            {loading ? (
              <ListSkeleton
                variant="table-row"
                count={5}
                columns={6}
                label="Đang tải danh sách doanh nghiệp..."
              />
            ) : loadError ? (
              <ErrorState
                headingLevel={2}
                title="Không thể tải danh sách doanh nghiệp"
                message={loadError}
                onRetry={() => setReloadNonce((n) => n + 1)}
              />
            ) : companies.length === 0 ? (
              <EmptyState
                headingLevel={2}
                icon="building"
                title="Không tìm thấy doanh nghiệp phù hợp"
                description={
                  hasActiveFilter
                    ? 'Hãy thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái.'
                    : 'Hiện chưa có doanh nghiệp nào được ghi nhận trong hệ thống.'
                }
                action={
                  hasActiveFilter ? (
                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary"
                      onClick={handleResetFilters}
                    >
                      Xóa bộ lọc
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="rj-stack-md">
                <div className="rj-table-wrap">
                  <table className="rj-data-table">
                    <thead>
                      <tr>
                        <th scope="col">Doanh nghiệp</th>
                        <th scope="col">Mã số thuế</th>
                        <th scope="col" className="is-numeric">
                          Số HR
                        </th>
                        <th scope="col" className="is-numeric">
                          Số JD
                        </th>
                        <th scope="col">Trạng thái</th>
                        <th scope="col">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {companies.map((company) => (
                        <tr key={company.id}>
                          <td>
                            <div className="rj-stack-xs">
                              <strong>{company.name}</strong>
                              <span className="rj-cand-meta">
                                {[company.industry, company.city].filter(Boolean).join(' · ') ||
                                  'Chưa cập nhật lĩnh vực'}
                              </span>
                            </div>
                          </td>
                          <td className="rj-mono rj-tabular-nums">{company.taxCode}</td>
                          <td className="is-numeric rj-tabular-nums">{company.hrCount ?? 0}</td>
                          <td className="is-numeric rj-tabular-nums">{company.jobCount ?? 0}</td>
                          <td>
                            <CompanyStatusBadge status={company.status} />
                          </td>
                          <td>
                            <Link
                              to={`/staff/companies/${company.id}`}
                              className="rj-btn rj-btn-secondary rj-btn-sm"
                            >
                              <Icon name="eye" size={14} />
                              <span>Xem chi tiết</span>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  currentPage={page}
                  totalPages={totalPages}
                  totalItems={totalItems}
                  onPageChange={setPage}
                  ariaLabel="Phân trang danh sách doanh nghiệp"
                />
              </div>
            )}
          </div>
        </section>
      </div>
    </RoleHomeLayout>
  );
};

export default StaffCompaniesPage;
