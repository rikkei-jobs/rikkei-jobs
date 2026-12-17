import React, { useEffect, useState } from 'react';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { Pagination } from '../../../shared/components/Pagination';
import {
  formatApplicationDateTime,
  getContactAccessViaLabel,
  isAbortError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import { TruncatedCellText } from '../components/TruncatedCellText';
import type { CandidateContactAccessLogResponse, PageResponse } from '../types';
import '../styles/recruitment.css';

const PAGE_SIZE = 20;

export const CandidateContactLogsPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [retryCount, setRetryCount] = useState(0);

  const currentQueryKey = `${page}::${retryCount}`;
  const [loadedKey, setLoadedKey] = useState('');
  const [errorState, setErrorState] = useState<{
    readonly key: string;
    readonly message: string;
  } | null>(null);
  const [data, setData] = useState<PageResponse<CandidateContactAccessLogResponse> | null>(null);

  const loading = loadedKey !== currentQueryKey && errorState?.key !== currentQueryKey;
  const loadError = errorState?.key === currentQueryKey ? errorState.message : null;

  useEffect(() => {
    const controller = new AbortController();

    recruitmentApi
      .getMyContactAccessLogs(page, PAGE_SIZE, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
          setErrorState(null);
          setLoadedKey(currentQueryKey);
        }
      })
      .catch((err: unknown) => {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setData(null);
          setErrorState({
            key: currentQueryKey,
            message: mapRecruitmentError(err, 'contact'),
          });
        }
      });

    return () => controller.abort();
  }, [page, currentQueryKey]);

  const items = data?.items ?? [];

  return (
    <section className="rj-page rj-stack-lg" aria-label="Lịch sử xem liên hệ của tôi">
      <PageHeader
        headingLevel={1}
        kicker="Quyền riêng tư cá nhân"
        title="Lịch sử xem liên hệ của tôi"
        subtitle={
          data
            ? `${data.totalItems} lượt doanh nghiệp đã xem thông tin liên hệ của bạn.`
            : 'Theo dõi minh bạch các doanh nghiệp đã mở và xem thông tin liên hệ của bạn.'
        }
        actions={
          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            disabled={loading}
            onClick={() => setRetryCount((prev) => prev + 1)}
          >
            <Icon name="refresh" size={16} />
            <span>Làm mới</span>
          </button>
        }
      />

      <section
        className="rj-docked-panel rec-table-card"
        aria-label="Danh sách doanh nghiệp đã xem liên hệ"
      >
        <div className="rj-docked-panel-head">
          <h2 className="rj-docked-panel-title">Doanh nghiệp đã xem liên hệ</h2>
          <span className="rj-badge rj-badge-info">
            <Icon name="shield-check" size={14} />
            <span>Bảo vệ quyền riêng tư</span>
          </span>
        </div>

        <div className="rj-docked-panel-body">
          {loading ? (
            <ListSkeleton
              variant="table-row"
              count={5}
              columns={4}
              label="Đang tải lịch sử xem liên hệ..."
            />
          ) : loadError ? (
            <ErrorState
              headingLevel={2}
              title="Không thể tải lịch sử xem liên hệ"
              message={loadError}
              onRetry={() => setRetryCount((prev) => prev + 1)}
            />
          ) : items.length === 0 ? (
            <EmptyState
              headingLevel={2}
              icon="shield-check"
              title="Chưa có doanh nghiệp nào xem thông tin liên hệ của bạn"
              description="Thông tin email và số điện thoại của bạn luôn được ẩn với doanh nghiệp chưa đủ điều kiện. Khi có HR xem liên hệ, lượt truy cập sẽ được ghi nhận tại đây."
            />
          ) : (
            <div className="rj-table-wrap">
              <table className="rj-data-table">
                <thead>
                  <tr>
                    <th scope="col">Doanh nghiệp</th>
                    <th scope="col">Địa điểm</th>
                    <th scope="col">Hình thức truy cập</th>
                    <th scope="col">Thời gian xem</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>
                          <TruncatedCellText
                            text={item.companyName || `Doanh nghiệp #${item.companyId}`}
                            className="rec-cell-subtext rec-cell-ellipsis"
                          />
                        </strong>
                      </td>
                      <td>{item.companyCity || '—'}</td>
                      <td>
                        <span
                          className={`rj-badge ${
                            item.via === 'APPLICATION' ? 'rj-badge-brand' : 'rj-badge-success'
                          }`}
                        >
                          <Icon
                            name={item.via === 'APPLICATION' ? 'briefcase' : 'check-circle'}
                            size={14}
                          />
                          <span>{getContactAccessViaLabel(item.via)}</span>
                        </span>
                      </td>
                      <td className="rj-tabular-nums">
                        {formatApplicationDateTime(item.createdAt)}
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
    </section>
  );
};

export default CandidateContactLogsPage;
