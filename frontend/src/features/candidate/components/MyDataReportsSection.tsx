import React, { useEffect, useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { fetchMyDataReports } from '../api/dataReports';
import type { DataReport } from '../api/dataReports';
import { formatDate } from '../skillLabels';

const STATUS_LABEL: Record<DataReport['status'], string> = {
  OPEN: 'Đang chờ xử lý',
  RESOLVED: 'Đã xử lý',
  REJECTED: 'Đã từ chối',
};

const STATUS_BADGE: Record<DataReport['status'], string> = {
  OPEN: 'rj-badge-warning',
  RESOLVED: 'rj-badge-success',
  REJECTED: 'rj-badge-error',
};

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

interface MyDataReportsSectionProps {
  readonly headingLevel?: 2 | 3;
  /** Incremented by the report dialog after a successful submit to reload the list. */
  readonly reloadNonce?: number;
}

/**
 * NT-12: the candidate's own data-wrongness reports with ADMIN resolution outcomes, shown on
 * the skills page under "Báo cáo của tôi".
 */
export const MyDataReportsSection: React.FC<MyDataReportsSectionProps> = ({
  headingLevel = 2,
  reloadNonce = 0,
}) => {
  const HeadingTag = headingLevel === 2 ? 'h2' : 'h3';
  const [reports, setReports] = useState<readonly DataReport[]>([]);
  const [loadedNonce, setLoadedNonce] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loading = loadedNonce !== reloadNonce && errorMessage === null;

  useEffect(() => {
    const controller = new AbortController();
    fetchMyDataReports(1, 20, controller.signal)
      .then((page) => {
        setReports(Array.isArray(page?.items) ? page.items : []);
        setErrorMessage(null);
        setLoadedNonce(reloadNonce);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        setErrorMessage(
          error instanceof ApiError && error.message.trim().length > 0
            ? error.message
            : 'Không thể tải danh sách báo cáo.',
        );
      });
    return () => controller.abort();
  }, [reloadNonce]);

  return (
    <section aria-labelledby="my-data-reports-heading">
      <HeadingTag id="my-data-reports-heading" className="sp-group-title">
        Báo cáo của tôi
      </HeadingTag>
      {loading ? (
        <ListSkeleton
          variant="table-row"
          count={2}
          columns={3}
          label="Đang tải danh sách báo cáo..."
        />
      ) : errorMessage ? (
        <ErrorState
          headingLevel={headingLevel}
          title="Không thể tải danh sách báo cáo"
          message={errorMessage}
          onRetry={() => {
            setErrorMessage(null);
            setLoadedNonce(null);
          }}
        />
      ) : reports.length === 0 ? (
        <EmptyState
          headingLevel={headingLevel}
          icon="file-text"
          title="Chưa có báo cáo nào"
          description="Khi phát hiện bằng chứng sai, bấm Báo dữ liệu sai cạnh bằng chứng để gửi báo cáo cho quản trị viên."
        />
      ) : (
        <ul className="rj-list-reset rj-stack-xs">
          {reports.map((report) => (
            <li key={report.id} className="rj-row" style={{ alignItems: 'start' }}>
              <span style={{ flex: '1 1 auto', minWidth: 0 }}>
                <strong>{report.content}</strong>
                <span className="rj-cand-meta">
                  {' · '}
                  {formatDate(report.createdAt)}
                  {report.resolution ? ` · Kết quả: ${report.resolution}` : ''}
                </span>
              </span>
              <span className={`rj-badge ${STATUS_BADGE[report.status]}`}>
                {STATUS_LABEL[report.status]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
