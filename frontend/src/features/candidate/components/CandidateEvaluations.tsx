import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AuthContext } from '../../identity/context/authContextDef';
import { fetchCandidateEvaluations } from '../api/candidateEvaluations';
import type { CandidateEvaluationsData } from '../types';
import { EvaluationCard } from './EvaluationCard';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { SectionTitle } from '../../../shared/components/SectionTitle';
import '../styles/candidateEvaluations.css';

export interface CandidateEvaluationsProps {
  /** Target candidate user ID; defaults to authenticated user ID. */
  readonly userId?: number;
  /** Optional candidate full name for personalized header. */
  readonly candidateName?: string;
  /** Heading level for the section title; defaults to 2 when embedded in SkillProfilePage. */
  readonly headingLevel?: 1 | 2;
}

export const CandidateEvaluations: React.FC<CandidateEvaluationsProps> = ({
  userId: propUserId,
  candidateName,
  headingLevel = 2,
}) => {
  const authContext = useContext(AuthContext);
  const effectiveUserId = propUserId ?? authContext?.user?.id;

  const [data, setData] = useState<CandidateEvaluationsData | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(effectiveUserId));
  const [error, setError] = useState<string | null>(null);
  const [selectedEvaluationId, setSelectedEvaluationId] = useState<number | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!effectiveUserId) {
      return;
    }

    const controller = new AbortController();

    const loadEvaluations = async () => {
      try {
        setLoading(true);
        setError(null);

        const result = await fetchCandidateEvaluations(effectiveUserId, controller.signal);
        if (controller.signal.aborted) {
          return;
        }
        setData(result);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        setError(err instanceof Error ? err.message : 'Không thể tải danh sách đánh giá.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadEvaluations();

    return () => controller.abort();
  }, [effectiveUserId, retryCount]);

  const handleToggleEvaluation = useCallback((evaluationId: number) => {
    setSelectedEvaluationId((currentId) => (currentId === evaluationId ? null : evaluationId));
  }, []);

  const evaluations = useMemo(() => data?.evaluations ?? [], [data]);
  const interviewCount = useMemo(
    () => evaluations.filter((item) => item.context === 'INTERVIEW').length,
    [evaluations],
  );
  const internshipCount = useMemo(
    () => evaluations.filter((item) => item.context === 'INTERNSHIP').length,
    [evaluations],
  );

  const isReady = Boolean(effectiveUserId) && !loading && !error && evaluations.length > 0;
  const subtitle = candidateName
    ? `Theo dõi kết quả đánh giá và nhận xét từ mentor dành cho ứng viên ${candidateName}.`
    : 'Theo dõi kết quả đánh giá và nhận xét từ mentor trong quá trình phỏng vấn, thực tập.';

  return (
    <section className="rj-stack-lg rj-page" aria-label="Đánh giá từ mentor">
      {headingLevel === 1 ? (
        <PageHeader title="Đánh giá từ mentor" subtitle={subtitle} className="rj-mb-0" />
      ) : (
        <SectionTitle
          title="Đánh giá từ mentor"
          count={isReady ? evaluations.length : undefined}
          subtitle={subtitle}
          headingLevel={2}
        />
      )}

      {isReady && (
        <div className="rj-metrics-strip" aria-label="Thống kê phiếu đánh giá">
          <div className="rj-cand-tile rj-stack-xs">
            <span className="rj-page-header-kicker">Tổng phiếu</span>
            <strong className="rj-cand-metric-val rj-tabular-nums" data-testid="evaluations-count">
              {evaluations.length}
            </strong>
          </div>
          <div className="rj-cand-tile rj-stack-xs">
            <span className="rj-page-header-kicker">Phiếu phỏng vấn</span>
            <strong className="rj-cand-metric-val rj-tabular-nums">{interviewCount}</strong>
          </div>
          <div className="rj-cand-tile rj-stack-xs">
            <span className="rj-page-header-kicker">Phiếu thực tập</span>
            <strong className="rj-cand-metric-val rj-tabular-nums">{internshipCount}</strong>
          </div>
        </div>
      )}

      {!effectiveUserId && (
        <EmptyState
          icon="user"
          headingLevel={headingLevel === 1 ? 2 : 3}
          title="Không tìm thấy tài khoản"
          description="Không tìm thấy thông tin tài khoản ứng viên. Vui lòng đăng nhập lại."
        />
      )}

      {effectiveUserId && loading && (
        <div className="rj-stack-sm" role="status" aria-live="polite" aria-busy="true">
          <p className="rj-sr-only">Đang tải đánh giá</p>
          <p className="rj-sr-only">Vui lòng chờ trong giây lát...</p>
          <div aria-hidden="true">
            <ListSkeleton variant="card" count={2} />
          </div>
        </div>
      )}

      {effectiveUserId && !loading && error && (
        <ErrorState
          title="Không thể tải dữ liệu"
          headingLevel={headingLevel === 1 ? 2 : 3}
          message={error}
          onRetry={() => setRetryCount((count) => count + 1)}
        />
      )}

      {effectiveUserId && !loading && !error && evaluations.length === 0 && (
        <EmptyState
          icon="file-check"
          headingLevel={headingLevel === 1 ? 2 : 3}
          title="Chưa có đánh giá nào từ mentor"
          description="Các phiếu đánh giá từ mentor sẽ xuất hiện tại đây sau khi được gửi."
        />
      )}

      {isReady && (
        <div className="ce-list">
          {evaluations.map((evaluation) => (
            <EvaluationCard
              key={evaluation.id}
              evaluation={evaluation}
              expanded={selectedEvaluationId === evaluation.id}
              onToggle={handleToggleEvaluation}
              baseHeadingLevel={headingLevel}
            />
          ))}
        </div>
      )}
    </section>
  );
};

export default CandidateEvaluations;
