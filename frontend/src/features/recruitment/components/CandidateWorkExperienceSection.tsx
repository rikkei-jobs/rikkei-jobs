import React, { useEffect, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { SectionTitle } from '../../../shared/components/SectionTitle';
import { formatDisplayDate } from '../../../shared/utils/dateFormat';
import { isAbortError, mapRecruitmentError, recruitmentApi } from '../api/recruitmentApi';
import type { EmploymentRecordResponse } from '../types';

export const CandidateWorkExperienceSection: React.FC = () => {
  const inRouter = useInRouterContext();
  const [records, setRecords] = useState<readonly EmploymentRecordResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await recruitmentApi.getMyEmploymentRecords(controller.signal);
        if (!controller.signal.aborted) {
          setRecords(Array.isArray(data) ? data : []);
        }
      } catch (err: unknown) {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setError(mapRecruitmentError(err, 'offer'));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };
    void run();
    return () => controller.abort();
  }, [reloadCount]);

  const manageOfferAction = inRouter ? (
    <Link to="/candidate/offers" className="rj-btn rj-btn-secondary rj-btn-sm">
      <Icon name="mail" size={16} />
      <span>Quản lý Offer</span>
    </Link>
  ) : (
    <a href="/candidate/offers" className="rj-btn rj-btn-secondary rj-btn-sm">
      <Icon name="mail" size={16} />
      <span>Quản lý Offer</span>
    </a>
  );

  return (
    <section className="rj-surface-card rj-stack-md" aria-labelledby="work-experience-heading">
      <SectionTitle
        headingLevel={2}
        id="work-experience-heading"
        title="Kinh nghiệm làm việc"
        count={!loading && !error ? records.length : undefined}
        actions={manageOfferAction}
      />

      {loading && (
        <div role="status" aria-live="polite" aria-label="Đang tải kinh nghiệm làm việc">
          <span className="rj-sr-only">Đang tải kinh nghiệm làm việc...</span>
          <div aria-hidden="true">
            <ListSkeleton variant="card" count={1} />
          </div>
        </div>
      )}

      {!loading && error && (
        <ErrorState
          headingLevel={3}
          message={error}
          onRetry={() => setReloadCount((count) => count + 1)}
        />
      )}

      {!loading && !error && records.length === 0 && (
        <EmptyState
          compact
          icon="briefcase"
          headingLevel={3}
          title="Chưa có kinh nghiệm làm việc được ghi nhận"
          description="Khi bạn nhận Offer trên hệ thống, vị trí công việc mới sẽ tự động hiển thị tại đây."
        />
      )}

      {!loading && !error && records.length > 0 && (
        <ul className="rj-stack-sm rj-list-reset">
          {records.map((rec) => {
            const companyLabel = rec.companyName || `Doanh nghiệp #${rec.companyId}`;
            return (
              <li key={rec.id} className="rj-surface-card--inset rj-row-between rj-items-start">
                <div className="rj-stack-xs rj-flex-1 rj-min-w-0">
                  <strong className="rec-section-heading">
                    Kinh nghiệm: {rec.position} tại {companyLabel}
                  </strong>
                  <p className="rj-cmd-sub rj-tabular-nums">
                    Ngày bắt đầu làm việc: {formatDisplayDate(rec.startDate)}
                  </p>
                  <p className="rj-form-hint rj-tabular-nums">
                    {rec.confirmedAt
                      ? `Đã xác nhận đi làm ngày ${formatDisplayDate(rec.confirmedAt)}`
                      : 'Đã nhận Offer · Chờ HR xác nhận đi làm'}
                  </p>
                </div>

                <div className="rj-row">
                  {rec.confirmedAt ? (
                    <span className="rj-badge rj-badge-success">
                      <Icon name="badge-check" size={14} />
                      <span>Đã xác nhận đi làm</span>
                    </span>
                  ) : (
                    <span className="rj-badge rj-badge-info">
                      <Icon name="clock" size={14} />
                      <span>Chờ xác nhận đi làm</span>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
