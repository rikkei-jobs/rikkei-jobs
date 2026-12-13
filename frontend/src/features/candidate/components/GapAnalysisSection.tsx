import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { SectionTitle } from '../../../shared/components/SectionTitle';
import { Select } from '../../../shared/components/Select';
import {
  fetchGapAnalysis,
  fetchMyTarget,
  fetchTargetPositions,
  setMyTarget,
} from '../api/gapAnalysis';
import type { GapAnalysisResponse, GapTarget, TargetPosition } from '../types';
import { GapSkillsTable } from './GapSkillsTable';
import { describeGapError } from '../gapUtils';
import { formatScore } from '../skillLabels';
import '../gapAnalysis.css';

export interface GapAnalysisSectionProps {
  /** Heading level for the section title; defaults to 2 for embedded use. */
  readonly headingLevel?: 1 | 2;
}

export const GapAnalysisSection: React.FC<GapAnalysisSectionProps> = ({ headingLevel = 2 }) => {
  const [positions, setPositions] = useState<TargetPosition[]>([]);
  const [selectedPosition, setSelectedPosition] = useState<number | ''>('');
  const [target, setTarget] = useState<GapTarget | null>(null);
  const [analysis, setAnalysis] = useState<GapAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [failedPositionId, setFailedPositionId] = useState<number | null>(null);
  const analyzeControllerRef = useRef<AbortController | null>(null);
  const analyzeSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      analyzeControllerRef.current?.abort();
      analyzeSeqRef.current += 1;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const load = async () => {
      try {
        const positionList = await fetchTargetPositions(controller.signal);
        if (!active) {
          return;
        }
        setPositions(positionList);

        let myTarget: GapTarget | null = null;
        try {
          myTarget = await fetchMyTarget(controller.signal);
        } catch (err: unknown) {
          if (!(err instanceof ApiError && err.status === 404)) {
            throw err;
          }
        }
        if (!active) {
          return;
        }

        if (myTarget) {
          setTarget(myTarget);
          if (myTarget.type === 'POSITION') {
            setSelectedPosition(myTarget.id);
          }
          setAnalysis(await fetchGapAnalysis(undefined, controller.signal));
        }
      } catch (err: unknown) {
        const message = describeGapError(err);
        if (active && message) {
          setFailedPositionId(null);
          setError(message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [retryCount]);

  const analyzePosition = useCallback(async (positionId: number) => {
    analyzeControllerRef.current?.abort();
    const controller = new AbortController();
    analyzeControllerRef.current = controller;
    const requestSeq = ++analyzeSeqRef.current;

    setSelectedPosition(positionId);
    setAnalyzing(true);
    setError(null);
    setFailedPositionId(null);
    try {
      const saved = await setMyTarget({ positionId });
      if (controller.signal.aborted || analyzeSeqRef.current !== requestSeq) {
        return;
      }
      setTarget(saved);
      const nextAnalysis = await fetchGapAnalysis(undefined, controller.signal);
      if (controller.signal.aborted || analyzeSeqRef.current !== requestSeq) {
        return;
      }
      setAnalysis(nextAnalysis);
    } catch (err: unknown) {
      if (controller.signal.aborted || analyzeSeqRef.current !== requestSeq) {
        return;
      }
      const message = describeGapError(err);
      if (message) {
        setFailedPositionId(positionId);
        setError(message);
      }
      setAnalysis(null);
    } finally {
      if (!controller.signal.aborted && analyzeSeqRef.current === requestSeq) {
        setAnalyzing(false);
      }
    }
  }, []);

  const handlePositionChange = async (event: React.ChangeEvent<HTMLSelectElement>) => {
    const value = Number(event.target.value);
    if (!value) {
      setSelectedPosition('');
      return;
    }

    await analyzePosition(value);
  };

  const handleRetry = () => {
    if (failedPositionId !== null) {
      void analyzePosition(failedPositionId);
      return;
    }
    setLoading(true);
    setError(null);
    setRetryCount((count) => count + 1);
  };

  const priorityCounts = useMemo(() => {
    const items = analysis?.items ?? [];
    let high = 0;
    let medium = 0;
    let low = 0;
    let maxGapItem = items[0] ?? null;

    for (const item of items) {
      if (item.priority === 'HIGH') high += 1;
      else if (item.priority === 'MEDIUM') medium += 1;
      else low += 1;

      if (maxGapItem === null || item.gap > maxGapItem.gap) {
        maxGapItem = item;
      }
    }

    return { high, medium, low, total: items.length, maxGapItem };
  }, [analysis]);

  const targetSelect = (
    <div className="rj-row" style={{ alignItems: 'flex-end' }}>
      <Select
        id="target-position-select"
        wrapperClassName="gap-field"
        label="Vị trí mục tiêu"
        placeholder="Chọn vị trí mục tiêu"
        value={selectedPosition}
        onChange={handlePositionChange}
        disabled={loading || analyzing || positions.length === 0}
      >
        {positions.map((position) => (
          <option key={position.id} value={position.id}>
            {position.name}
          </option>
        ))}
      </Select>
    </div>
  );

  const subHeadingLevel = headingLevel === 1 ? 2 : 3;
  const SubHeadingTag = subHeadingLevel === 2 ? 'h2' : 'h3';
  const readiness = analysis ? Math.max(0, Math.min(100, Math.round(analysis.readiness))) : 0;

  return (
    <section className="rj-stack-lg gap-section" aria-label="Phân tích khoảng thiếu hụt năng lực">
      {headingLevel === 1 ? (
        <PageHeader
          title="Phân tích khoảng thiếu hụt năng lực"
          subtitle="So sánh điểm kỹ năng đã xác thực với yêu cầu của vị trí mục tiêu hoặc JD."
          className="rj-mb-0"
          actions={targetSelect}
        />
      ) : (
        <SectionTitle
          title="Phân tích khoảng thiếu hụt năng lực"
          subtitle="So sánh điểm kỹ năng đã xác thực với yêu cầu của vị trí mục tiêu hoặc JD."
          headingLevel={2}
          actions={targetSelect}
        />
      )}

      {loading && (
        <ListSkeleton variant="table-row" count={4} columns={5} label="Đang tải dữ liệu mục tiêu" />
      )}

      {!loading && error && (
        <ErrorState message={error} headingLevel={subHeadingLevel} onRetry={handleRetry} />
      )}

      {!loading && !error && analyzing && (
        <ListSkeleton
          variant="table-row"
          count={4}
          columns={5}
          label="Đang tính toán khoảng thiếu hụt"
        />
      )}

      {!loading && !error && !analyzing && !target && (
        <section
          className="rj-docked-panel rj-docked-panel-body rj-stack-md"
          aria-label="Danh mục vị trí chuẩn hóa"
        >
          {positions.length === 0 ? (
            <EmptyState
              icon="sparkles"
              headingLevel={subHeadingLevel}
              title="Chưa chọn vị trí mục tiêu"
              description="Chọn một vị trí mục tiêu để xem khoảng thiếu hụt năng lực."
            />
          ) : (
            <>
              <div className="rj-row-between">
                <div className="rj-stack-xs">
                  <SubHeadingTag id="gap-empty-heading" className="rj-docked-panel-title">
                    Chưa chọn vị trí mục tiêu
                  </SubHeadingTag>
                  <p className="rj-cmd-sub">
                    Chọn một vị trí mục tiêu để xem khoảng thiếu hụt năng lực từ danh mục chuẩn hóa
                    bên dưới.
                  </p>
                </div>
                <span className="rj-badge rj-badge-brand rj-tabular-nums">
                  {positions.length} vị trí chuẩn sẵn có
                </span>
              </div>

              <div className="gap-positions-grid">
                {positions.map((position) => (
                  <button
                    key={position.id}
                    type="button"
                    className="gap-position-card"
                    onClick={() => void analyzePosition(position.id)}
                  >
                    <div className="rj-row-between">
                      <span className="gap-position-card-title">{position.name}</span>
                      <span className="rj-badge">Chọn mục tiêu</span>
                    </div>
                    <span className="gap-position-card-desc">
                      {position.description || position.code}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {!loading && !error && !analyzing && target && (
        <div className="rj-stack-lg">
          {/* Readiness Hero Strip */}
          <div className="rj-surface-card rj-surface-card--elevated rj-card-accent-top rj-stack-md">
            <div className="rj-row-between">
              <div className="rj-stack-xs gap-hero-info">
                <span className="rj-badge rj-badge-neutral gap-target-type">
                  <Icon name={target.type === 'POSITION' ? 'award' : 'briefcase'} size={14} />
                  <span>{target.type === 'POSITION' ? 'Vị trí mục tiêu' : 'JD mục tiêu'}</span>
                </span>
                <div className="gap-target-name">
                  {target.type === 'POSITION' ? 'Vị trí' : 'JD'}: {target.name}
                </div>
                {target.description && <p className="rj-role-card-desc">{target.description}</p>}
              </div>

              {analysis && (
                <span
                  className={`rj-badge ${readiness >= 70 ? 'rj-badge-success' : 'rj-badge-brand'} rj-tabular-nums gap-readiness`}
                  data-testid="gap-readiness"
                >
                  <Icon name="badge-check" size={14} />
                  <span>Sẵn sàng {analysis.readiness}%</span>
                </span>
              )}
            </div>

            {analysis && (
              <>
                <div
                  className="rj-progress-track"
                  role="progressbar"
                  aria-label={`Mức độ sẵn sàng ${target.name}: ${readiness}%`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={readiness}
                >
                  <span
                    className="rj-progress-fill"
                    style={{ transform: `scaleX(${(readiness / 100).toFixed(3)})` }}
                  />
                </div>

                <div className="rj-metrics-strip">
                  <div className="rj-cand-tile rj-stack-xs">
                    <span className="rj-page-header-kicker">Mức độ sẵn sàng</span>
                    <strong className="rj-cand-metric-val rj-tabular-nums">
                      {analysis.readiness}%
                    </strong>
                  </div>
                  <div className="rj-cand-tile rj-stack-xs">
                    <span className="rj-page-header-kicker">Kỹ năng cần bổ sung</span>
                    <strong className="rj-cand-metric-val rj-tabular-nums">
                      {priorityCounts.total}
                    </strong>
                  </div>
                  <div className="rj-cand-tile rj-stack-xs">
                    <span className="rj-page-header-kicker">Ưu tiên cao</span>
                    <strong className="rj-cand-metric-val rj-tabular-nums">
                      {priorityCounts.high}
                    </strong>
                  </div>
                </div>
              </>
            )}
          </div>

          {analysis && (
            <div className="rj-grid-8-4">
              <div className="rj-surface-card rj-stack-md gap-main-col">
                <SectionTitle
                  title="Bảng kỹ năng cần bổ sung"
                  count={analysis.items.length}
                  headingLevel={subHeadingLevel}
                />
                <GapSkillsTable items={analysis.items} headingLevel={headingLevel === 1 ? 3 : 4} />
              </div>

              <aside
                className="rj-surface-card rj-stack-md gap-aside-col"
                aria-label="Phân bổ mức độ ưu tiên"
              >
                <SectionTitle title="Phân bổ mức độ ưu tiên" headingLevel={subHeadingLevel} />
                <dl className="rj-stack-sm rj-mb-0">
                  <div className="gap-breakdown-row">
                    <dt>
                      <span className="rj-badge rj-badge-error">Cao</span>
                    </dt>
                    <dd className="rj-tabular-nums">{priorityCounts.high} kỹ năng</dd>
                  </div>
                  <div className="gap-breakdown-row">
                    <dt>
                      <span className="rj-badge rj-badge-warning">Trung bình</span>
                    </dt>
                    <dd className="rj-tabular-nums">{priorityCounts.medium} kỹ năng</dd>
                  </div>
                  <div className="gap-breakdown-row">
                    <dt>
                      <span className="rj-badge rj-badge-info">Thấp</span>
                    </dt>
                    <dd className="rj-tabular-nums">{priorityCounts.low} kỹ năng</dd>
                  </div>
                </dl>

                {priorityCounts.maxGapItem && (
                  <div className="rj-surface-card--inset rj-stack-xs">
                    <span className="rj-page-header-kicker">Khoảng cách lớn nhất</span>
                    <strong>{priorityCounts.maxGapItem.skillName}</strong>
                    <span className="gap-focus-delta rj-tabular-nums">
                      Thiếu {formatScore(priorityCounts.maxGapItem.gap)} điểm (cần{' '}
                      {formatScore(priorityCounts.maxGapItem.required)})
                    </span>
                  </div>
                )}
              </aside>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default GapAnalysisSection;
