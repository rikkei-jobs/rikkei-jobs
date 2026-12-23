import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserAvatar } from '../../../../shared/components/Avatar';
import { EmptyState } from '../../../../shared/components/EmptyState';
import { ErrorState } from '../../../../shared/components/ErrorState';
import { Icon } from '../../../../shared/components/Icon';
import { ListSkeleton } from '../../../../shared/components/ListSkeleton';
import { useUnsavedChanges } from '../../../../shared/context/useUnsavedChanges';
import {
  getShowcaseStaggerStyle,
  hasPlayedMotionOnce,
  markMotionPlayed,
  navigateWithTransition,
} from '../../../../shared/utils/motion';
import { preloadRouteForPath } from '../../../../shared/utils/routeLazy';
import {
  fetchEvaluationTemplates,
  fetchMentorEvaluationTasks,
  formatEvaluationDeadline,
  formatEvaluationTaskContext,
  type EvaluationContext,
  type EvaluationTemplateItem,
  type MentorEvaluationTask,
  type MentorEvaluationTasksResponse,
} from '../../../assessment';
import { useAuth } from '../../context/useAuth';
import { RoleHomeLayout } from './RoleHomeLayout';

// Backend evaluation criteria store weights on a 0.01..100.00 percentage scale (sum = 100).
function formatCriterionWeight(weight: number): string {
  const numeric = Number(weight);
  if (!Number.isFinite(numeric) || numeric < 0) {
    return '0';
  }
  return String(Number(numeric.toFixed(2)));
}

interface PendingQueueEntry {
  readonly context: EvaluationContext;
  readonly task: MentorEvaluationTask;
}

function buildEvaluationTaskUrl(task: MentorEvaluationTask, context: EvaluationContext): string {
  if (task.evaluationId) {
    const params = new URLSearchParams({ context, returnTo: '/mentor' });
    return `/mentor/evaluations/${task.evaluationId}?${params.toString()}`;
  }
  const params = new URLSearchParams({
    context,
    userId: String(task.userId),
    returnTo: '/mentor',
  });
  if (context === 'INTERNSHIP' && task.batchId) {
    params.set('batchId', task.batchId);
  }
  if (context === 'INTERVIEW' && task.interviewRoundId !== null) {
    params.set('interviewRoundId', String(task.interviewRoundId));
  }
  return `/mentor/evaluations/new?${params.toString()}`;
}

export const MentorHomePage: React.FC = () => {
  const { user, accessToken } = useAuth();
  const navigate = useNavigate();
  const { requestNavigation } = useUnsavedChanges();

  const [playEntrance] = useState<boolean>(() => !hasPlayedMotionOnce('mentor-home-entrance'));
  useEffect(() => {
    markMotionPlayed('mentor-home-entrance');
  }, []);

  const canFetchLiveData = Boolean(
    accessToken && accessToken !== 'dev-preview-token' && user?.role === 'MENTOR',
  );

  const [isTemplatesLoading, setIsTemplatesLoading] = useState<boolean>(canFetchLiveData);
  const [templatesLoaded, setTemplatesLoaded] = useState<boolean>(false);
  const [templates, setTemplates] = useState<readonly EvaluationTemplateItem[]>([]);
  const [templatesError, setTemplatesError] = useState<string | null>(null);

  const [isInternshipLoading, setIsInternshipLoading] = useState<boolean>(canFetchLiveData);
  const [internshipData, setInternshipData] = useState<MentorEvaluationTasksResponse | null>(null);
  const [internshipError, setInternshipError] = useState<string | null>(null);

  const [isInterviewLoading, setIsInterviewLoading] = useState<boolean>(canFetchLiveData);
  const [interviewData, setInterviewData] = useState<MentorEvaluationTasksResponse | null>(null);
  const [interviewError, setInterviewError] = useState<string | null>(null);

  const [reloadSeq, setReloadSeq] = useState(0);
  const reload = () => {
    setIsTemplatesLoading(true);
    setIsInternshipLoading(true);
    setIsInterviewLoading(true);
    setReloadSeq((seq) => seq + 1);
  };

  useEffect(() => {
    if (!canFetchLiveData) {
      return undefined;
    }

    let cancelled = false;
    const controller = new AbortController();

    const loadTemplates = async () => {
      try {
        const data = await fetchEvaluationTemplates(controller.signal);
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setTemplates(Array.isArray(data) ? data : []);
        setTemplatesError(null);
        setTemplatesLoaded(true);
      } catch {
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setTemplates([]);
        setTemplatesError('Chưa thể tải danh sách mẫu phiếu đánh giá lúc này.');
        setTemplatesLoaded(false);
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setIsTemplatesLoading(false);
        }
      }
    };

    const loadInternshipTasks = async () => {
      try {
        const data = await fetchMentorEvaluationTasks('INTERNSHIP', undefined, controller.signal);
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setInternshipData(data);
        setInternshipError(null);
      } catch {
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setInternshipData(null);
        setInternshipError('Chưa thể tải danh sách phiếu thực tập cần chấm lúc này.');
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setIsInternshipLoading(false);
        }
      }
    };

    const loadInterviewTasks = async () => {
      try {
        const data = await fetchMentorEvaluationTasks('INTERVIEW', undefined, controller.signal);
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setInterviewData(data);
        setInterviewError(null);
      } catch {
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setInterviewData(null);
        setInterviewError('Chưa thể tải danh sách phiếu phỏng vấn cần chấm lúc này.');
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setIsInterviewLoading(false);
        }
      }
    };

    void Promise.allSettled([loadTemplates(), loadInternshipTasks(), loadInterviewTasks()]);

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [canFetchLiveData, reloadSeq]);

  const activeTemplates = useMemo(
    () => templates.filter((item) => item.active !== false),
    [templates],
  );

  const pendingQueue = useMemo<readonly PendingQueueEntry[]>(() => {
    const entries: PendingQueueEntry[] = [];
    for (const task of internshipData?.items ?? []) {
      if (task.status === 'NOT_STARTED' || task.status === 'DRAFT') {
        entries.push({ context: 'INTERNSHIP', task });
      }
    }
    for (const task of interviewData?.items ?? []) {
      if (task.status === 'NOT_STARTED' || task.status === 'DRAFT') {
        entries.push({ context: 'INTERVIEW', task });
      }
    }
    return entries;
  }, [internshipData, interviewData]);

  const visibleQueue = useMemo(() => pendingQueue.slice(0, 5), [pendingQueue]);

  const handleEvaluationsNav = (
    event: React.MouseEvent<HTMLAnchorElement>,
    targetPath = '/mentor/evaluations',
  ) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    requestNavigation(() => {
      void navigateWithTransition(
        () => navigate(targetPath),
        () => preloadRouteForPath(targetPath),
      );
    });
  };

  const isQueueLoading = isInternshipLoading || isInterviewLoading;
  const bothQueueFailed = Boolean(internshipError && interviewError);

  return (
    <RoleHomeLayout
      roleTitle="Mentor"
      roleBadgeClass="rj-role-mentor"
      roleIcon="graduation-cap"
      description="Ghi nhận đánh giá năng lực học viên sau phỏng vấn và các đợt thực tập IOC."
      density="airy"
      isLoading={isTemplatesLoading || isQueueLoading}
    >
      <div className={`rj-mentor-home rj-stack-md${playEntrance ? ' is-entering' : ''}`}>
        <header className="rj-cmd-header" aria-labelledby="mentor-hero-heading">
          <div className="rj-cmd-header-main">
            <div className="rj-cmd-kicker">
              <span className="rj-role-badge rj-role-mentor">
                <Icon name="graduation-cap" size={14} />
                <span>Không gian Mentor</span>
              </span>
            </div>
            <h1 id="mentor-hero-heading" className="rj-cmd-title">
              Đánh giá năng lực &amp; Thực tập IOC
            </h1>
            <p className="rj-cmd-sub">
              {user?.fullName || 'Người dùng'} • Ghi nhận đánh giá năng lực học viên sau phỏng vấn
              và các đợt thực tập IOC.
            </p>
          </div>

          <div className="rj-cmd-actions">
            <Link
              to="/mentor/evaluations"
              className="rj-btn rj-btn-secondary"
              data-unsaved-guard-handled="true"
              onMouseEnter={() => {
                void preloadRouteForPath('/mentor/evaluations');
              }}
              onFocus={() => {
                void preloadRouteForPath('/mentor/evaluations');
              }}
              onClick={(event) => handleEvaluationsNav(event, '/mentor/evaluations')}
            >
              <Icon name="file-check" size={18} />
              <span>Mở danh sách cần đánh giá</span>
            </Link>
          </div>
        </header>

        <section className="rj-kpi-ribbon" aria-label="Chỉ số đánh giá Mentor">
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Phiếu thực tập cần chấm</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {internshipData ? internshipData.remainingCount : '—'}
            </strong>
            <span className="rj-kpi-meta">Đợt thực tập IOC được phân công</span>
          </div>
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Phiếu phỏng vấn cần chấm</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {interviewData ? interviewData.remainingCount : '—'}
            </strong>
            <span className="rj-kpi-meta">Vòng phỏng vấn kỹ thuật</span>
          </div>
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Mẫu phiếu hiệu lực</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {templatesLoaded ? activeTemplates.length : '—'}
            </strong>
            <span className="rj-kpi-meta">
              {activeTemplates.length > 0
                ? `Hiện có ${activeTemplates.length} mẫu phiếu đánh giá đang áp dụng`
                : 'Chuẩn bị tiêu chí đánh giá'}
            </span>
          </div>
        </section>

        <div className="rj-split-console rj-split-62-38">
          <section className="rj-docked-panel" aria-labelledby="mentor-queue-heading">
            <div className="rj-docked-panel-head">
              <div>
                <h2 id="mentor-queue-heading" className="rj-docked-panel-title">
                  Hàng đợi cần chấm điểm
                  {internshipData || interviewData ? ` (${pendingQueue.length})` : ''}
                </h2>
                <p className="rj-cmd-sub">
                  Các phiếu chưa làm hoặc đang lưu nháp trong đợt thực tập IOC và vòng phỏng vấn.
                </p>
              </div>
              <Link
                to="/mentor/evaluations"
                className="rj-btn rj-btn-primary rj-btn-sm"
                data-unsaved-guard-handled="true"
                onMouseEnter={() => {
                  void preloadRouteForPath('/mentor/evaluations');
                }}
                onFocus={() => {
                  void preloadRouteForPath('/mentor/evaluations');
                }}
                onClick={(event) => handleEvaluationsNav(event, '/mentor/evaluations')}
              >
                <Icon name="badge-check" size={16} />
                <span>Chấm điểm ngay</span>
              </Link>
            </div>

            <div className="rj-docked-panel-body rj-stack-md">
              {!isQueueLoading && (internshipError || interviewError) && !bothQueueFailed && (
                <ErrorState
                  title="Một phần hàng đợi chưa tải được"
                  headingLevel={3}
                  message={internshipError ?? interviewError ?? ''}
                  onRetry={reload}
                />
              )}

              {isQueueLoading ? (
                <ListSkeleton variant="card" count={3} label="Đang tải hàng đợi đánh giá" />
              ) : bothQueueFailed ? (
                <ErrorState
                  title="Không thể tải hàng đợi đánh giá"
                  headingLevel={3}
                  message={internshipError ?? interviewError ?? ''}
                  onRetry={reload}
                />
              ) : visibleQueue.length === 0 ? (
                <EmptyState
                  compact
                  headingLevel={3}
                  icon="file-check"
                  title="Không có phiếu nào đang chờ chấm"
                  description="Tất cả nhiệm vụ đánh giá thực tập IOC và phỏng vấn đã được hoàn tất hoặc chưa có phân công mới."
                />
              ) : (
                <ul className="rj-list-reset rj-stack-sm">
                  {visibleQueue.map(({ context, task }, idx) => {
                    const targetUrl = buildEvaluationTaskUrl(task, context);
                    const contextText = formatEvaluationTaskContext(task, context);
                    const deadlineText = formatEvaluationDeadline(task.deadline);
                    return (
                      <li
                        key={`${context}-${task.userId}-${task.interviewRoundId ?? task.batchId ?? idx}`}
                        className="rj-surface-card--inset rj-stack-sm rj-surface-card--interactive rj-stagger-item"
                        style={getShowcaseStaggerStyle(idx)}
                      >
                        <div className="rj-row-between">
                          <div className="rj-row rj-min-w-0 rj-flex-1">
                            <UserAvatar name={task.fullName} size="sm" />
                            <div className="rj-min-w-0 rj-flex-1">
                              <h3 className="rj-role-card-title">{task.fullName}</h3>
                              <p className="rj-cand-meta rj-tabular-nums">
                                {contextText} · Hạn: {deadlineText}
                              </p>
                            </div>
                          </div>
                          <div className="rj-row">
                            <span className="rj-badge rj-badge-neutral">
                              {context === 'INTERNSHIP' ? 'Thực tập IOC' : 'Phỏng vấn'}
                            </span>
                            <span
                              className={`rj-badge ${
                                task.status === 'DRAFT' ? 'rj-badge-warning' : 'rj-badge-error'
                              }`}
                            >
                              <Icon name={task.status === 'DRAFT' ? 'pencil' : 'clock'} size={14} />
                              <span>{task.status === 'DRAFT' ? 'Nháp' : 'Chưa làm'}</span>
                            </span>
                            <Link
                              to={targetUrl}
                              state={{ task, returnTo: '/mentor' }}
                              className="rj-btn rj-btn-secondary rj-btn-sm"
                            >
                              <span>{task.status === 'DRAFT' ? 'Tiếp tục' : 'Chấm điểm'}</span>
                              <Icon name="arrow-right" size={14} />
                            </Link>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <aside className="rj-docked-panel" aria-labelledby="mentor-templates-heading">
            <div className="rj-docked-panel-head">
              <div>
                <h2 id="mentor-templates-heading" className="rj-docked-panel-title">
                  Mẫu phiếu đánh giá đang áp dụng
                  {templatesLoaded ? ` (${activeTemplates.length})` : ''}
                </h2>
                <p className="rj-cmd-sub">
                  Bộ tiêu chí chuẩn dùng cho phỏng vấn kỹ thuật và nghiệm thu thực tập IOC.
                </p>
              </div>
            </div>

            <div className="rj-docked-panel-body rj-role-async-slot rj-mentor-templates-slot">
              {isTemplatesLoading ? (
                <ListSkeleton
                  variant="card"
                  count={2}
                  label="Đang tải mẫu phiếu đánh giá"
                  className="rj-role-slot-skeleton"
                />
              ) : templatesError ? (
                <ErrorState
                  title="Không thể tải mẫu phiếu đánh giá"
                  headingLevel={3}
                  message={templatesError}
                  onRetry={reload}
                />
              ) : activeTemplates.length === 0 ? (
                <EmptyState
                  compact
                  headingLevel={3}
                  icon="file-check"
                  title="Chưa có mẫu phiếu đánh giá"
                  description="Chưa có mẫu phiếu đánh giá nào được cấu hình cho tài khoản của bạn."
                />
              ) : (
                <ul className="rj-list-reset rj-stack-sm">
                  {activeTemplates.map((tpl, idx) => (
                    <li
                      key={tpl.id}
                      className="rj-surface-card--inset rj-stack-sm rj-surface-card--interactive rj-stagger-item"
                      style={getShowcaseStaggerStyle(idx)}
                    >
                      <div className="rj-row-between">
                        <div className="rj-min-w-0 rj-flex-1">
                          <h3 className="rj-role-card-title">{tpl.name}</h3>
                          <p className="rj-cand-meta">
                            Vị trí: {tpl.position} • {tpl.criteria?.length ?? 0} tiêu chí đánh giá
                          </p>
                        </div>
                        <span className="rj-badge rj-badge-neutral">
                          {tpl.context === 'INTERNSHIP' ? 'Thực tập IOC' : 'Phỏng vấn'}
                        </span>
                      </div>
                      {Array.isArray(tpl.criteria) && tpl.criteria.length > 0 && (
                        <div className="rj-row">
                          {tpl.criteria.slice(0, 5).map((cr) => (
                            <span key={cr.id} className="rj-badge rj-badge-neutral">
                              {cr.description} ({formatCriterionWeight(cr.weight)}%)
                            </span>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      </div>
    </RoleHomeLayout>
  );
};

export default MentorHomePage;
