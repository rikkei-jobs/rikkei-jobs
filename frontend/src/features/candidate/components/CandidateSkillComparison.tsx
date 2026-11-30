import React, { useEffect, useState } from 'react';

import { fetchSkillComparison } from '../api/skillComparison';
import type { SkillComparisonFlag, SkillComparisonItem } from '../types/skillComparison';

interface CandidateSkillComparisonProps {
  readonly refreshKey: number;
}

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | {
      readonly kind: 'ready';
      readonly items: readonly SkillComparisonItem[];
    };

const getFlagLabel = (flag: SkillComparisonFlag): string => {
  switch (flag) {
    case 'OVER':
      return 'Tự đánh giá cao hơn thực tế';

    case 'UNDER':
      return 'Tự đánh giá thấp hơn thực tế';

    case 'MATCH':
      return 'Tương đối khớp';

    default:
      return 'Chưa đủ dữ liệu để so sánh';
  }
};

export const CandidateSkillComparison: React.FC<CandidateSkillComparisonProps> = ({
  refreshKey,
}) => {
  const [state, setState] = useState<LoadState>({
    kind: 'loading',
  });

  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      setState({ kind: 'loading' });

      try {
        const items = await fetchSkillComparison(controller.signal);

        if (!controller.signal.aborted) {
          setState({
            kind: 'ready',
            items,
          });
        }
      } catch (error: unknown) {
        if (controller.signal.aborted) {
          return;
        }

        setState({
          kind: 'error',
          message: error instanceof Error ? error.message : 'Không thể tải dữ liệu so sánh.',
        });
      }
    };

    void load();

    return () => controller.abort();
  }, [refreshKey, retryCount]);

  if (state.kind === 'loading') {
    return (
      <div className="csa-status" role="status">
        Đang tải dữ liệu so sánh...
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <div className="csa-status csa-status-error" role="alert">
        <p>{state.message}</p>

        <button
          type="button"
          className="csa-button"
          onClick={() => setRetryCount((count) => count + 1)}
        >
          Thử lại
        </button>
      </div>
    );
  }

  if (state.items.length === 0) {
    return (
      <div className="csa-empty">
        <h3>Chưa có dữ liệu so sánh</h3>
        <p>
          Hãy thực hiện tự đánh giá và chờ hệ thống ghi nhận kết quả đo để xem mức độ chênh lệch.
        </p>
      </div>
    );
  }

  return (
    <div className="csa-comparison">
      <div className="csa-legend">
        <span className="csa-legend-item">
          <span className="csa-legend-bar" />
          Kết quả đo thực tế
        </span>

        <span className="csa-legend-item">
          <span className="csa-legend-marker" />
          Điểm tự đánh giá
        </span>
      </div>

      <div className="csa-skill-list">
        {state.items.map((item) => {
          const measured = item.measured;
          const self = item.self;

          return (
            <article className="csa-comparison-card" key={item.skillId}>
              <div className="csa-comparison-header">
                <h3 className="csa-skill-name">{item.skill ?? `Kỹ năng ${item.skillId}`}</h3>

                {item.flag && (
                  <span className={`csa-flag csa-flag-${item.flag.toLowerCase()}`}>
                    {item.flag === 'OVER'
                      ? 'Cao hơn thực tế'
                      : item.flag === 'UNDER'
                        ? 'Thấp hơn thực tế'
                        : 'Tương đối khớp'}
                  </span>
                )}
              </div>

              {measured === null ? (
                <div className="csa-no-measured">
                  <p>Chưa có dữ liệu đo</p>

                  {self !== null && (
                    <p>
                      Điểm tự đánh giá: <strong>{self}/100</strong>
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <div className="csa-score-details">
                    <span>
                      Kết quả đo: <strong>{measured}/100</strong>
                    </span>

                    <span>
                      Tự đánh giá: <strong>{self === null ? 'Chưa có' : `${self}/100`}</strong>
                    </span>
                  </div>

                  <div
                    className="csa-score-chart"
                    role="img"
                    aria-label={`Kết quả đo ${measured}/100, tự đánh giá ${
                      self === null ? 'chưa có' : `${self}/100`
                    }`}
                  >
                    <div className="csa-score-track">
                      <div className="csa-score-measured" style={{ width: `${measured}%` }} />
                    </div>

                    {self !== null && (
                      <div className="csa-score-self-marker" style={{ left: `${self}%` }} />
                    )}
                  </div>

                  <div className="csa-score-scale">
                    <span>0</span>
                    <span>50</span>
                    <span>100</span>
                  </div>
                </>
              )}

              <p className="csa-comparison-message">
                {measured === null
                  ? 'Chưa có dữ liệu đo'
                  : self === null
                    ? 'Chưa có dữ liệu tự đánh giá'
                    : getFlagLabel(item.flag)}
              </p>
            </article>
          );
        })}
      </div>
    </div>
  );
};
