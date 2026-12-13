import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Select } from '../../../shared/components/Select';
import { navigateWithTransition } from '../../../shared/utils/motion';
import { preloadRouteForPath } from '../../../shared/utils/routeLazy';
import { fetchMentorEvaluationTasks } from '../api/mentorEvaluationsApi';
import type {
  EvaluationContext,
  MentorEvaluationTask,
  MentorEvaluationTasksResponse,
} from '../types';
import { MentorEvaluationRow } from './MentorEvaluationRow';
import { MentorEvaluationTabs } from './MentorEvaluationTabs';
import '../styles/mentorEvaluations.css';

export interface MentorEvaluationsProps {
  readonly headingLevel?: 1 | 2;
}

interface BatchOption {
  readonly id: string;
  readonly name: string;
}

function parseContextParam(raw: string | null): EvaluationContext {
  return raw === 'INTERVIEW' ? 'INTERVIEW' : 'INTERNSHIP';
}

export const MentorEvaluations: React.FC<MentorEvaluationsProps> = ({ headingLevel = 2 }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const context = parseContextParam(searchParams.get('context'));
  const selectedBatch = context === 'INTERNSHIP' ? (searchParams.get('batchId') ?? '') : '';

  const [data, setData] = useState<MentorEvaluationTasksResponse | null>(null);
  const [knownBatches, setKnownBatches] = useState<readonly BatchOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadTasks = async () => {
      try {
        setLoading(true);
        setError(null);

        const [filteredResult, allInternshipResult] = await Promise.all([
          fetchMentorEvaluationTasks(
            context,
            context === 'INTERNSHIP' && selectedBatch ? selectedBatch : undefined,
            controller.signal,
          ),
          context === 'INTERNSHIP' && selectedBatch
            ? fetchMentorEvaluationTasks('INTERNSHIP', undefined, controller.signal)
            : Promise.resolve(null),
        ]);

        if (controller.signal.aborted) {
          return;
        }

        if (context === 'INTERNSHIP') {
          const sourceItems = allInternshipResult
            ? allInternshipResult.items
            : filteredResult.items;
          const uniqueBatches = new Map<string, string>();
          sourceItems.forEach((item) => {
            if (item.batchId) {
              uniqueBatches.set(item.batchId, item.batchName || item.batchId);
            }
          });
          setKnownBatches(Array.from(uniqueBatches, ([id, name]) => ({ id, name })));

          if (selectedBatch && allInternshipResult && !uniqueBatches.has(selectedBatch)) {
            setData(allInternshipResult);
            setSearchParams(
              (prev) => {
                const next = new URLSearchParams(prev);
                next.delete('batchId');
                if (!next.get('context')) {
                  next.set('context', 'INTERNSHIP');
                }
                return next;
              },
              { replace: true },
            );
            return;
          }
        }

        setData(filteredResult);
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

    void loadTasks();

    return () => controller.abort();
  }, [context, selectedBatch, retryCount, setSearchParams]);

  const handleTabChange = useCallback(
    (nextContext: EvaluationContext) => {
      const nextParams = new URLSearchParams();
      nextParams.set('context', nextContext);
      setData(null);
      setSearchParams(nextParams, { replace: true });
    },
    [setSearchParams],
  );

  const handleBatchChange = useCallback(
    (nextBatchId: string) => {
      const nextParams = new URLSearchParams();
      nextParams.set('context', 'INTERNSHIP');
      if (nextBatchId) {
        nextParams.set('batchId', nextBatchId);
      }
      setSearchParams(nextParams, { replace: true });
    },
    [setSearchParams],
  );

  const currentListUrl = useMemo(() => {
    const params = new URLSearchParams({ context });
    if (context === 'INTERNSHIP' && selectedBatch) {
      params.set('batchId', selectedBatch);
    }
    return `/mentor/evaluations?${params.toString()}`;
  }, [context, selectedBatch]);

  const tasks = useMemo(() => {
    if (!data) {
      return [];
    }
    if (context !== 'INTERNSHIP' || !selectedBatch) {
      return data.items;
    }
    return data.items.filter((item) => item.batchId === selectedBatch);
  }, [data, context, selectedBatch]);

  const remainingCount = useMemo(() => {
    if (!data) {
      return 0;
    }
    if (context === 'INTERNSHIP' && selectedBatch) {
      return tasks.filter((task) => task.status !== 'SUBMITTED').length;
    }
    return typeof data.remainingCount === 'number'
      ? data.remainingCount
      : tasks.filter((task) => task.status !== 'SUBMITTED').length;
  }, [data, context, selectedBatch, tasks]);

  const navigateToForm = useCallback(
    (targetPath: string, task: MentorEvaluationTask) => {
      void navigateWithTransition(
        () => navigate(targetPath, { state: { task, returnTo: currentListUrl } }),
        () => preloadRouteForPath(targetPath),
      );
    },
    [currentListUrl, navigate],
  );

  const handleCreate = useCallback(
    (task: MentorEvaluationTask) => {
      const params = new URLSearchParams({
        context,
        userId: String(task.userId),
        returnTo: currentListUrl,
      });
      if (context === 'INTERNSHIP' && task.batchId) {
        params.set('batchId', task.batchId);
      }
      if (context === 'INTERVIEW' && task.interviewRoundId !== null) {
        params.set('interviewRoundId', String(task.interviewRoundId));
      }
      navigateToForm(`/mentor/evaluations/new?${params.toString()}`, task);
    },
    [context, currentListUrl, navigateToForm],
  );

  const handleEdit = useCallback(
    (task: MentorEvaluationTask) => {
      if (!task.evaluationId) {
        return;
      }
      const params = new URLSearchParams({ context, returnTo: currentListUrl });
      navigateToForm(`/mentor/evaluations/${task.evaluationId}?${params.toString()}`, task);
    },
    [context, currentListUrl, navigateToForm],
  );

  const handleView = useCallback(
    (task: MentorEvaluationTask) => {
      if (!task.evaluationId) {
        return;
      }
      const params = new URLSearchParams({ context, returnTo: currentListUrl });
      if (task.status === 'DRAFT') {
        params.set('mode', 'view');
      }
      navigateToForm(`/mentor/evaluations/${task.evaluationId}?${params.toString()}`, task);
    },
    [context, currentListUrl, navigateToForm],
  );

  const isReady = !loading && !error && data !== null && tasks.length > 0;
  const activeTabId = context === 'INTERNSHIP' ? 'me-tab-internship' : 'me-tab-interview';
  const HeadingTag = headingLevel === 1 ? 'h1' : 'h2';
  const effectiveTotalCount = data ? (selectedBatch ? tasks.length : data.total) : 0;
  const submittedCount = Math.max(0, effectiveTotalCount - remainingCount);

  return (
    <section className="me-page rj-stack-md" aria-label="Danh sách đánh giá của Mentor">
      <header className="rj-cmd-header">
        <div className="rj-cmd-header-main">
          <div className="rj-cmd-kicker">
            <Icon name="file-check" size={14} />
            <span>Mentor / Hộp thư đánh giá</span>
          </div>
          <HeadingTag className="rj-cmd-title">Cần đánh giá</HeadingTag>
          <p className="rj-cmd-sub">
            Thanh chọn đợt thực tập và vòng phỏng vấn gắn liền phía trên bảng nhiệm vụ chấm điểm.
          </p>
        </div>

        {!loading && !error && data && (
          <div className="rj-cmd-actions">
            <span
              className="rj-badge rj-badge-brand rj-tabular-nums me-remaining-badge"
              aria-label="Thống kê phiếu đánh giá còn lại"
            >
              <span>Phiếu còn lại:</span>
              <strong data-testid="remaining-evaluations-count">{remainingCount}</strong>
            </span>
          </div>
        )}
      </header>

      <section className="rj-kpi-ribbon" aria-label="Thống kê hàng đợi chấm điểm">
        <div className="rj-kpi-cell">
          <span className="rj-kpi-label">
            {context === 'INTERNSHIP' ? 'Phiếu thực tập còn lại' : 'Phiếu phỏng vấn còn lại'}
          </span>
          <strong className="rj-kpi-val rj-tabular-nums">
            {!loading && !error && data ? remainingCount : '—'}
          </strong>
          <span className="rj-kpi-meta">
            {context === 'INTERNSHIP'
              ? selectedBatch
                ? 'Trong đợt thực tập đã chọn'
                : 'Theo các đợt IOC được phân công'
              : 'Theo các vòng phỏng vấn được phân công'}
          </span>
        </div>

        <div className="rj-kpi-cell">
          <span className="rj-kpi-label">
            {context === 'INTERNSHIP' ? 'Tổng nhiệm vụ thực tập' : 'Tổng nhiệm vụ phỏng vấn'}
          </span>
          <strong className="rj-kpi-val rj-tabular-nums">
            {!loading && !error && data ? effectiveTotalCount : '—'}
          </strong>
          <span className="rj-kpi-meta rj-tabular-nums">
            {!loading && !error && data
              ? `Đã nộp ${submittedCount} phiếu`
              : 'Đang đồng bộ danh sách'}
          </span>
        </div>
      </section>

      <section className="rj-docked-panel me-inbox-panel">
        <MentorEvaluationTabs
          activeTab={context}
          onChange={handleTabChange}
          panelId="me-tabpanel"
        />

        <div id="me-tabpanel" role="tabpanel" aria-labelledby={activeTabId} className="me-tabpanel">
          {context === 'INTERNSHIP' && !error && (
            <div className="rj-docked-toolbar me-docked-toolbar">
              <div className="me-filter">
                <Select
                  id="me-batch-filter"
                  label="Đợt thực tập"
                  value={selectedBatch}
                  disabled={loading && knownBatches.length === 0}
                  onChange={(event) => handleBatchChange(event.target.value)}
                >
                  <option value="">Tất cả các đợt</option>
                  {knownBatches.map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.name}
                    </option>
                  ))}
                </Select>
              </div>
              <span className="me-toolbar-hint">
                Bộ lọc Đợt thực tập chỉ hiển thị ở ngữ cảnh Thực tập
              </span>
            </div>
          )}

          {loading && (
            <div className="me-panel-state">
              <ListSkeleton
                variant="table-row"
                count={5}
                columns={5}
                label="Đang tải danh sách đánh giá"
              />
            </div>
          )}

          {!loading && error && (
            <div className="me-panel-state">
              <ErrorState
                title="Không thể tải dữ liệu"
                headingLevel={headingLevel === 1 ? 2 : 3}
                message={error}
                onRetry={() => setRetryCount((count) => count + 1)}
              />
            </div>
          )}

          {!loading && !error && data && tasks.length === 0 && (
            <div className="me-panel-state">
              <EmptyState
                icon="file-check"
                headingLevel={headingLevel === 1 ? 2 : 3}
                title="Không có ứng viên cần đánh giá"
                description={
                  selectedBatch
                    ? 'Không có ứng viên nào thuộc đợt thực tập đã chọn.'
                    : 'Các ứng viên được phân công sẽ xuất hiện tại đây.'
                }
              />
            </div>
          )}

          {isReady && (
            <div className="rj-table-wrap me-table-wrapper">
              <table className="rj-data-table me-table">
                <thead>
                  <tr>
                    <th scope="col">Ứng viên</th>
                    <th scope="col">
                      {context === 'INTERNSHIP' ? 'Đợt thực tập' : 'Vòng phỏng vấn'}
                    </th>
                    <th scope="col">Hạn</th>
                    <th scope="col">Trạng thái</th>
                    <th scope="col" className="me-actions-col">
                      Thao tác
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {tasks.map((task) => (
                    <MentorEvaluationRow
                      key={`${task.userId}-${task.interviewRoundId ?? task.batchId ?? 'task'}`}
                      task={task}
                      context={context}
                      onCreate={handleCreate}
                      onEdit={handleEdit}
                      onView={handleView}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </section>
  );
};

export default MentorEvaluations;
