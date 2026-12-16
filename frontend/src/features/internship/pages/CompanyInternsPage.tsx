import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { formatDisplayDate } from '../../../shared/utils/dateFormat';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { fetchCompanyInterns, type CompanyIntern } from '../api/internshipPlacementApi';

const formatScore = (value: number | null): string =>
  value == null ? '—' : `${Number(value).toFixed(2)}/10`;

const stripErrorPrefix = (message: string): string => message.replace(/^Lỗi:\s*/i, '');

export const CompanyInternsPage: React.FC = () => {
  const [interns, setInterns] = useState<CompanyIntern[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const handleRefresh = () => {
    setLoading(true);
    setError(null);
    setRetryKey((key) => key + 1);
  };

  useEffect(() => {
    const controller = new AbortController();

    const loadInterns = async () => {
      try {
        const data = await fetchCompanyInterns(controller.signal);

        if (!controller.signal.aborted) {
          setInterns(Array.isArray(data) ? data : []);
          setError(null);
        }
      } catch (cause: unknown) {
        if (controller.signal.aborted || (cause instanceof Error && cause.name === 'AbortError')) {
          return;
        }
        const rawMessage =
          cause instanceof Error ? cause.message : 'Không thể tải danh sách thực tập sinh.';
        setError(stripErrorPrefix(rawMessage));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadInterns();

    return () => controller.abort();
  }, [retryKey]);

  return (
    <RoleHomeLayout
      roleTitle="HR"
      roleBadgeClass="rj-role-hr"
      roleIcon="building"
      density="dense"
      hideAccountCard
    >
      <div className="rj-page rj-stack-md">
        <header className="rj-cmd-header">
          <div className="rj-cmd-header-main">
            <h1 className="rj-cmd-title">Thực tập sinh của tôi</h1>
            <p className="rj-cmd-sub">
              Theo dõi đợt IOC, mentor, tiến độ nghiệm thu và kết quả đánh giá của thực tập sinh
              thuộc doanh nghiệp.
            </p>
          </div>

          <div className="rj-cmd-actions">
            <button
              type="button"
              className="rj-btn rj-btn-secondary rj-btn-sm"
              onClick={handleRefresh}
              disabled={loading}
            >
              <Icon name="refresh" size={16} />
              <span>Làm mới</span>
            </button>
          </div>
        </header>

        <section className="rj-docked-panel" aria-labelledby="company-interns-heading">
          <div className="rj-docked-panel-head">
            <div className="rj-row">
              <h2 id="company-interns-heading" className="rj-docked-panel-title">
                Danh sách thực tập sinh
              </h2>
              {!loading && !error && (
                <span className="rj-badge rj-badge-neutral rj-tabular-nums">{interns.length}</span>
              )}
            </div>
            <span className="rj-role-card-desc">Dữ liệu tiến độ đồng bộ từ hệ thống IOC</span>
          </div>

          <div className="rj-docked-panel-body">
            {loading ? (
              <ListSkeleton
                variant="table-row"
                count={5}
                columns={8}
                label="Đang tải danh sách thực tập sinh..."
              />
            ) : error ? (
              <ErrorState message={error} headingLevel={3} onRetry={handleRefresh} />
            ) : interns.length === 0 ? (
              <EmptyState
                icon="graduation-cap"
                headingLevel={3}
                title="Chưa có thực tập sinh được ghép"
                description="Danh sách sẽ xuất hiện sau khi cán bộ ghép ứng viên đã nhận việc vào đợt thực tập IOC."
              />
            ) : (
              <div className="rj-table-wrap">
                <table className="rj-data-table">
                  <thead>
                    <tr>
                      <th scope="col">Thực tập sinh</th>
                      <th scope="col">Vị trí</th>
                      <th scope="col">Đợt IOC</th>
                      <th scope="col">Mentor</th>
                      <th scope="col" className="is-numeric">
                        Task nghiệm thu
                      </th>
                      <th scope="col" className="is-numeric">
                        Điểm tạm
                      </th>
                      <th scope="col" className="is-numeric">
                        Điểm cuối kỳ
                      </th>
                      <th scope="col">Ngày ghép</th>
                    </tr>
                  </thead>

                  <tbody>
                    {interns.map((intern) => (
                      <tr key={intern.placementId}>
                        <td>
                          <Link to={`/hr/interns/${intern.userId}`} className="rj-link">
                            <strong>{intern.fullName || `Ứng viên #${intern.userId}`}</strong>
                          </Link>
                          <div className="rj-fact-label">{intern.email || 'Chưa có email'}</div>
                        </td>

                        <td>{intern.jobTitle || '—'}</td>

                        <td>
                          <strong>{intern.batchName || intern.batchId}</strong>
                          {intern.groupName && (
                            <div className="rj-fact-label">{intern.groupName}</div>
                          )}
                        </td>

                        <td>{intern.mentorEmail || 'Chưa phân công'}</td>

                        <td className="is-numeric">
                          <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                            {intern.acceptedTaskCount}
                          </span>
                        </td>

                        <td className="is-numeric">{formatScore(intern.progressScore)}</td>
                        <td className="is-numeric">
                          {intern.finalScore == null ? (
                            <span className="rj-badge rj-badge-info">Đang thực tập</span>
                          ) : (
                            formatScore(intern.finalScore)
                          )}
                        </td>
                        <td className="rj-tabular-nums">
                          {formatDisplayDate(intern.placedAt, 'Chưa cập nhật')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </RoleHomeLayout>
  );
};

export default CompanyInternsPage;
