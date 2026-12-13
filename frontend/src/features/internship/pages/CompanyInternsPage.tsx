import React, { useEffect, useState } from 'react';
import { Icon } from '../../../shared/components/Icon';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { fetchCompanyInterns, type CompanyIntern } from '../api/internshipPlacementApi';
import { Link } from 'react-router-dom';
import '../styles/internshipPlacement.css';

const formatScore = (value: number | null): string =>
  value == null ? '—' : `${Number(value).toFixed(2)}/10`;

export const CompanyInternsPage: React.FC = () => {
  const [interns, setInterns] = useState<CompanyIntern[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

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
        if (!controller.signal.aborted) {
          setError(
            cause instanceof Error ? cause.message : 'Không thể tải danh sách thực tập sinh.',
          );
        }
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
      <main className="ip-page">
        <header className="ip-page-header">
          <div>
            <h1 className="rj-page-title">Thực tập sinh của tôi</h1>
            <p className="rj-page-subtitle">
              Theo dõi đợt IOC, mentor và kết quả nghiệm thu của thực tập sinh thuộc doanh nghiệp.
            </p>
          </div>

          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            onClick={() => {
              setLoading(true);
              setError(null);
              setRetryKey((key) => key + 1);
            }}
            disabled={loading}
          >
            <Icon name="refresh" size={16} />
            <span>Làm mới</span>
          </button>
        </header>

        {error && (
          <div className="rj-alert rj-alert-danger" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="rj-btn rj-btn-secondary"
              onClick={() => {
                setLoading(true);
                setError(null);
                setRetryKey((key) => key + 1);
              }}
            >
              Thử lại
            </button>
          </div>
        )}

        <section className="ip-panel ip-table-panel">
          <div className="ip-panel-heading">
            <div>
              <h2>Danh sách thực tập sinh</h2>
              <p>Dữ liệu tiến độ được đồng bộ từ hệ thống IOC</p>
            </div>
            <span className="ip-count">{interns.length}</span>
          </div>

          {loading ? (
            <div className="ip-state" role="status">
              Đang tải danh sách thực tập sinh...
            </div>
          ) : error ? null : interns.length === 0 ? (
            <div className="ip-state">
              <Icon name="graduation-cap" size={24} />
              <strong>Chưa có thực tập sinh được ghép</strong>
              <span>Danh sách sẽ xuất hiện sau khi cán bộ ghép ứng viên vào đợt IOC.</span>
            </div>
          ) : (
            <div className="ip-table-wrap">
              <table className="ip-table">
                <thead>
                  <tr>
                    <th>Thực tập sinh</th>
                    <th>Vị trí</th>
                    <th>Đợt IOC</th>
                    <th>Mentor</th>
                    <th>Task nghiệm thu</th>
                    <th>Điểm tạm</th>
                    <th>Điểm cuối kỳ</th>
                  </tr>
                </thead>

                <tbody>
                  {interns.map((intern) => (
                    <tr key={intern.placementId}>
                      <td>
                        <Link to={`/hr/interns/${intern.userId}`} className="ip-intern-link">
                          <strong>{intern.fullName || `Ứng viên #${intern.userId}`}</strong>
                        </Link>
                        <small>{intern.email || 'Chưa có email'}</small>
                      </td>

                      <td>{intern.jobTitle || '—'}</td>

                      <td>
                        <strong>{intern.batchName || intern.batchId}</strong>
                        {intern.groupName && <small>{intern.groupName}</small>}
                      </td>

                      <td>{intern.mentorEmail || 'Chưa phân công'}</td>

                      <td>
                        <span className="ip-task-count">{intern.acceptedTaskCount}</span>
                      </td>

                      <td>{formatScore(intern.progressScore)}</td>
                      <td>
                        {intern.finalScore == null
                          ? 'Đang thực tập'
                          : formatScore(intern.finalScore)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </RoleHomeLayout>
  );
};

export default CompanyInternsPage;
