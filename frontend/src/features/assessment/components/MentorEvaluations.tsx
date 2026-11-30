import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../../../shared/components/Icon';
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
  const HeadingTag = headingLevel === 1 ? 'h1' : 'h2';
  const StatusHeadingTag = headingLevel === 1 ? 'h2' : 'h3';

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

  return (
    <section className="me-page" aria-labelledby="me-heading">
      <div className="me-page-head">
        <div>
          <HeadingTag id="me-heading" className="me-heading">
            Cần đánh giá
          </HeadingTag>

          <p className="me-lead">
            Danh sách ứng viên được phân công đánh giá trong quá trình thực tập và phỏng vấn.
          </p>
        </div>

        {!loading && !error && data && (
          <div className="me-overview" aria-label="Thống kê phiếu đánh giá">
            <span className="me-overview-label">Phiếu còn lại</span>

            <strong
              className="me-overview-value rj-tabular-nums"
              data-testid="remaining-evaluations-count"
            >
              {remainingCount}
            </strong>
          </div>
        )}
      </div>

      <MentorEvaluationTabs activeTab={context} onChange={handleTabChange} panelId="me-tabpanel" />

      <div id="me-tabpanel" role="tabpanel" aria-labelledby={activeTabId} className="me-tabpanel">
        {context === 'INTERNSHIP' && !error && (
          <div className="me-filter">
            <Select
              id="me-batch-filter"
              label="Đợt thực tập"
              wrapperClassName="me-filter-select"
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
        )}

        {loading && (
          <div
            className="me-state-panel me-state-panel--loading"
            role="status"
            aria-live="polite"
            aria-busy="true"
            aria-label="Đang tải danh sách đánh giá"
          >
            <div className="rj-skeleton rj-skeleton-title" />
            <div className="rj-skeleton rj-skeleton-text" />
            <div className="rj-skeleton rj-skeleton-text" />
          </div>
        )}

        {!loading && error && (
          <div
            className="rj-alert rj-alert-danger me-state-panel me-state-panel--error"
            role="alert"
          >
            <Icon name="alert-circle" size={24} />

            <StatusHeadingTag className="me-state-title">Không thể tải dữ liệu</StatusHeadingTag>

            <p className="me-state-description">{error}</p>

            <button
              type="button"
              className="rj-btn rj-btn-primary"
              onClick={() => setRetryCount((count) => count + 1)}
            >
              <Icon name="refresh" size={16} />
              <span>Thử lại</span>
            </button>
          </div>
        )}

        {!loading && !error && data && tasks.length === 0 && (
          <div className="rj-empty-state me-state-panel" role="status">
            <Icon name="file-check" size={24} />

            <StatusHeadingTag className="me-state-title">
              Không có ứng viên cần đánh giá
            </StatusHeadingTag>

            <p className="me-state-description">
              {selectedBatch
                ? 'Không có ứng viên nào thuộc đợt thực tập đã chọn.'
                : 'Các ứng viên được phân công sẽ xuất hiện tại đây.'}
            </p>
          </div>
        )}

        {isReady && (
          <div className="me-table-wrapper">
            <table className="me-table">
              <thead>
                <tr>
                  <th scope="col">Ứng viên</th>
                  <th scope="col">
                    {context === 'INTERNSHIP' ? 'Đợt thực tập' : 'Vòng phỏng vấn'}
                  </th>
                  <th scope="col">Hạn</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Thao tác</th>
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
  );
};

export default MentorEvaluations;
