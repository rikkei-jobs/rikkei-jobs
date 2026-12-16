import React, { useEffect, useState } from 'react';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PageResponse<CandidateContactAccessLogResponse> | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const loadLogs = async () => {
      try {
        setLoading(true);
        setError(null);
        const result = await recruitmentApi.getMyContactAccessLogs(
          page,
          PAGE_SIZE,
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
  }, [page, retryCount]);

  const items = data?.items ?? [];

  return (
    <RoleHomeLayout
      roleTitle="Ứng viên"
      roleBadgeClass="rj-role-candidate"
      roleIcon="user"
      description="Theo dõi minh bạch các doanh nghiệp đã mở và xem thông tin liên hệ (email, số điện thoại) của bạn."
    >
      <div className="rj-stack-lg">
        <div className="rj-row-between rj-wrap">
          <div className="rj-stack-xs">
            <h1 className="rj-page-title">Lịch sử xem liên hệ của tôi</h1>
            <p className="rec-total-summary">
              {data
                ? `${data.totalItems} lượt doanh nghiệp đã xem thông tin liên hệ của bạn.`
                : 'Nhật ký bảo vệ thông tin cá nhân UT-03.'}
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
          className="rj-docked-panel rec-table-card"
          aria-label="Danh sách doanh nghiệp đã xem liên hệ"
        >
          <div className="rj-docked-panel-head">
            <h2 className="rj-docked-panel-title">Doanh nghiệp đã xem liên hệ</h2>
            <span className="rj-badge rj-badge-info">
              <Icon name="shield-check" size={14} />
              <span>Bảo vệ bởi UT-03</span>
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
            ) : error ? (
              <ErrorState
                title="Không thể tải lịch sử xem liên hệ"
                message={error}
                onRetry={() => setRetryCount((prev) => prev + 1)}
              />
            ) : items.length === 0 ? (
              <EmptyState
                icon="shield-check"
                title="Chưa có doanh nghiệp nào xem thông tin liên hệ của bạn"
                description="Thông tin email và số điện thoại của bạn luôn được ẩn với doanh nghiệp chưa đủ điều kiện. Khi có HR xem liên hệ, lượt truy cập sẽ được ghi nhận tại đây."
              />
            ) : (
              <div className="rj-table-wrap">
                <table className="rj-table">
                  <thead>
                    <tr>
                      <th>Doanh nghiệp</th>
                      <th>Địa điểm</th>
                      <th>Hình thức truy cập</th>
                      <th>Thời gian xem</th>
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
      </div>
    </RoleHomeLayout>
  );
};

export default CandidateContactLogsPage;
