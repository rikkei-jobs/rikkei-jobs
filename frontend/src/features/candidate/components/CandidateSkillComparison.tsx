import React, { useEffect, useRef, useState } from 'react';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { mapAssessmentError } from '../api/selfAssessment';
import { fetchSkillComparison } from '../api/skillComparison';
import type { SkillComparisonFlag, SkillComparisonItem } from '../types/skillComparison';

export interface CandidateSkillComparisonProps {
  readonly refreshKey: number;
  readonly onGoToSelfAssessment: () => void;
  readonly headingRef?: React.RefObject<HTMLHeadingElement | null>;
  readonly headingLevel: 3 | 4;
}

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly items: readonly SkillComparisonItem[] };

const clampPct = (value: number): number => Math.min(100, Math.max(0, value));

const renderFlagBadge = (flag: SkillComparisonFlag): React.ReactNode => {
  switch (flag) {
    case 'OVER':
      return (
        <span className="rj-badge rj-badge-error">
          <Icon name="arrow-up" size={14} />
          <span>Tự đánh giá cao hơn thực tế</span>
        </span>
      );
    case 'UNDER':
      return (
        <span className="rj-badge rj-badge-warning">
          <Icon name="arrow-down" size={14} />
          <span>Tự đánh giá thấp hơn thực tế</span>
        </span>
      );
    case 'MATCH':
      return (
        <span className="rj-badge rj-badge-success">
          <Icon name="check" size={14} />
          <span>Tương đối khớp</span>
        </span>
      );
    default:
      return null;
  }
};

export const CandidateSkillComparison: React.FC<CandidateSkillComparisonProps> = ({
  refreshKey,
  onGoToSelfAssessment,
  headingRef,
  headingLevel,
}) => {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [retryCount, setRetryCount] = useState(0);
  const requestIdRef = useRef(0);

  const SubHeadingTag = headingLevel === 3 ? 'h3' : 'h4';
  const nestedHeadingLevel = headingLevel === 3 ? 4 : 'none';

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    const controller = new AbortController();

    const load = async () => {
      setState({ kind: 'loading' });
      try {
        const items = await fetchSkillComparison(controller.signal);
        if (!controller.signal.aborted && requestId === requestIdRef.current) {
          setState({ kind: 'ready', items });
        }
      } catch (err: unknown) {
        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }
        const message = mapAssessmentError(err, 'Không thể tải dữ liệu so sánh.');
        if (message) {
          setState({ kind: 'error', message });
        }
      }
    };

    void load();
    return () => controller.abort();
  }, [refreshKey, retryCount]);

  return (
    <div className="rj-stack-md">
      <SubHeadingTag ref={headingRef} tabIndex={-1} className="sp-cmp-heading">
        So sánh kết quả đo và tự đánh giá
      </SubHeadingTag>

      {state.kind === 'loading' && (
        <ListSkeleton variant="card" count={3} label="Đang tải dữ liệu so sánh..." />
      )}

      {state.kind === 'error' && (
        <ErrorState
          message={state.message}
          headingLevel={nestedHeadingLevel}
          onRetry={() => setRetryCount((count) => count + 1)}
        />
      )}

      {state.kind === 'ready' && state.items.length === 0 && (
        <EmptyState
          icon="sliders"
          headingLevel={nestedHeadingLevel}
          title="Chưa có dữ liệu so sánh"
          description="Hãy thực hiện tự đánh giá và chờ hệ thống ghi nhận kết quả đo để xem mức độ chênh lệch."
          action={
            <button
              type="button"
              className="rj-btn rj-btn-primary rj-btn-sm"
              onClick={onGoToSelfAssessment}
            >
              Tự đánh giá
            </button>
          }
        />
      )}

      {state.kind === 'ready' && state.items.length > 0 && (
        <div className="rj-stack-md">
          <div className="rj-sp-scale-legend" aria-label="Chú giải biểu đồ">
            <span className="rj-sp-legend-item">
              <span className="rj-sp-legend-dot rj-sp-legend-dot--verified" aria-hidden="true" />
              <span>Kết quả đo</span>
            </span>
            <span className="rj-sp-legend-item">
              <span className="sp-cmp-legend-line" aria-hidden="true" />
              <span>Tự đánh giá</span>
            </span>
          </div>

          <ul className="rj-stack-sm rj-list-reset">
            {state.items.map((item) => {
              const { measured, self, gap, flag } = item;
              return (
                <li key={item.skillId} className="rj-surface-card--inset sp-cmp-card">
                  <div className="sp-cmp-row-head">
                    <span className="sp-skill-name">
                      <span className="sp-skill-title">
                        {item.skill ?? `Kỹ năng ${item.skillId}`}
                      </span>
                      {item.skillCode ? (
                        <span className="sp-skill-code">{item.skillCode}</span>
                      ) : null}
                    </span>
                    {renderFlagBadge(flag)}
                  </div>

                  {measured === null ? (
                    <div className="sp-cmp-metrics">
                      <span className="rj-row">
                        <Icon name="info" size={16} />
                        <span>Chưa có dữ liệu đo</span>
                      </span>
                      {self !== null && <span className="rj-mono">Tự đánh giá {self}/100</span>}
                    </div>
                  ) : (
                    <>
                      <div className="sp-cmp-metrics">
                        <span className="rj-mono">Kết quả đo {measured}/100</span>
                        <span className="rj-mono">
                          Tự đánh giá {self === null ? 'Chưa có' : `${self}/100`}
                        </span>
                        {gap !== null && (
                          <span className="rj-mono">
                            Chênh lệch {gap > 0 ? `+${gap}` : gap}
                          </span>
                        )}
                        {self === null && <span>Chưa có điểm tự đánh giá</span>}
                      </div>

                      <div
                        className="sp-cmp-chart"
                        role="img"
                        aria-label={`Kết quả đo ${measured}/100, tự đánh giá ${
                          self === null ? 'chưa có' : `${self}/100`
                        }`}
                      >
                        <div className="sp-cmp-track">
                          <div
                            className="sp-cmp-fill"
                            style={{ width: `${clampPct(measured)}%` }}
                          />
                        </div>
                        {self !== null && (
                          <div className="sp-cmp-marker-rail">
                            <div
                              className="sp-cmp-marker"
                              style={{ left: `${clampPct(self)}%` }}
                            />
                          </div>
                        )}
                      </div>

                      <div className="sp-cmp-scale" aria-hidden="true">
                        <span>0</span>
                        <span>50</span>
                        <span>100</span>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
