import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { navigateWithTransition } from '../../../shared/utils/motion';
import { preloadRouteForPath } from '../../../shared/utils/routeLazy';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { fetchEvaluation, fetchMentorEvaluationTasks } from '../api/mentorEvaluationsApi';
import { MentorEvaluationWorkspace } from '../components/MentorEvaluationWorkspace';
import type { EvaluationContext, EvaluationResponse, MentorEvaluationTask } from '../types';
import '../styles/mentorEvaluations.css';

interface LocationTaskState {
  readonly task?: MentorEvaluationTask;
  readonly returnTo?: string;
}

function sanitizeReturnTo(
  raw: string | null | undefined,
  fallbackContext: EvaluationContext,
): string {
  if (raw && raw.startsWith('/mentor/evaluations') && !raw.startsWith('/mentor/evaluations/')) {
    return raw;
  }
  return `/mentor/evaluations?context=${fallbackContext}`;
}

export const MentorEvaluationFormPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const isCreateMode = id === undefined;
  const parsedEvaluationId = id ? Number(id) : null;
  const locationState = (location.state as LocationTaskState | null) ?? null;

  const queryContext: EvaluationContext =
    searchParams.get('context') === 'INTERVIEW' ? 'INTERVIEW' : 'INTERNSHIP';
  const queryUserId = Number(searchParams.get('userId'));
  const queryBatchId = searchParams.get('batchId');
  const queryRoundIdRaw = searchParams.get('interviewRoundId');
  const queryRoundId = queryRoundIdRaw ? Number(queryRoundIdRaw) : null;
  const isViewQuery = searchParams.get('mode') === 'view';

  const [resolvedTask, setResolvedTask] = useState<MentorEvaluationTask | null>(
    locationState?.task ?? null,
  );
  const [resolvedContext, setResolvedContext] = useState<EvaluationContext>(() =>
    locationState?.task
      ? locationState.task.interviewRoundId !== null
        ? 'INTERVIEW'
        : 'INTERNSHIP'
      : queryContext,
  );
  const [resolving, setResolving] = useState<boolean>(!locationState?.task);
  const [resolveError, setResolveError] = useState<string | null>(null);

  const returnPath = useMemo(
    () =>
      sanitizeReturnTo(searchParams.get('returnTo') ?? locationState?.returnTo, resolvedContext),
    [locationState?.returnTo, resolvedContext, searchParams],
  );

  useEffect(() => {
    const controller = new AbortController();

    const resolveContextAndTask = async () => {
      if (isCreateMode) {
        if (!Number.isInteger(queryUserId) || queryUserId <= 0) {
          setResolveError('Thiếu thông tin ứng viên cần tạo phiếu đánh giá.');
          setResolving(false);
          return;
        }
        if (locationState?.task && locationState.task.userId === queryUserId) {
          setResolvedTask(locationState.task);
          setResolvedContext(queryContext);
          setResolving(false);
          return;
        }
        try {
          setResolving(true);
          setResolveError(null);
          const taskList = await fetchMentorEvaluationTasks(
            queryContext,
            undefined,
            controller.signal,
          );
          if (controller.signal.aborted) {
            return;
          }
          const matched = taskList.items.find((item) => {
            if (item.userId !== queryUserId) {
              return false;
            }
            if (queryContext === 'INTERNSHIP') {
              return item.batchId === queryBatchId;
            }
            return item.interviewRoundId === queryRoundId;
          });

          if (!matched) {
            setResolveError('Không tìm thấy nhiệm vụ đánh giá phù hợp.');
            return;
          }
          if (matched.evaluationId) {
            // Task already has an evaluation; redirect to its canonical route
            const nextParams = new URLSearchParams({ returnTo: returnPath });
            navigate(`/mentor/evaluations/${matched.evaluationId}?${nextParams.toString()}`, {
              replace: true,
              state: { task: matched, returnTo: returnPath },
            });
            return;
          }
          setResolvedTask(matched);
          setResolvedContext(queryContext);
        } catch (err) {
          if (!controller.signal.aborted) {
            setResolveError(
              err instanceof Error ? err.message : 'Không thể xác định thông tin phiếu đánh giá.',
            );
          }
        } finally {
          if (!controller.signal.aborted) {
            setResolving(false);
          }
        }
        return;
      }

      if (!parsedEvaluationId || !Number.isInteger(parsedEvaluationId) || parsedEvaluationId <= 0) {
        setResolveError('Mã phiếu đánh giá không hợp lệ.');
        setResolving(false);
        return;
      }

      if (locationState?.task && locationState.task.evaluationId === parsedEvaluationId) {
        setResolvedTask(locationState.task);
        setResolvedContext(
          locationState.task.interviewRoundId !== null ? 'INTERVIEW' : 'INTERNSHIP',
        );
        setResolving(false);
        return;
      }

      try {
        setResolving(true);
        setResolveError(null);

        const detail = await fetchEvaluation(parsedEvaluationId, controller.signal);
        if (controller.signal.aborted) {
          return;
        }

        const taskList = await fetchMentorEvaluationTasks(
          detail.context,
          undefined,
          controller.signal,
        );
        if (controller.signal.aborted) {
          return;
        }

        const matched =
          taskList.items.find((item) => item.evaluationId === detail.id) ??
          taskList.items.find(
            (item) =>
              item.userId === detail.userId &&
              (detail.context === 'INTERNSHIP'
                ? item.batchId === detail.batchId
                : item.interviewRoundId === detail.interviewRoundId),
          );

        setResolvedContext(detail.context);
        setResolvedTask(
          matched
            ? {
                ...matched,
                evaluationId: matched.evaluationId ?? detail.id,
                status: matched.evaluationId == null ? detail.status : matched.status,
              }
            : {
                userId: detail.userId,
                fullName: `Ứng viên #${detail.userId}`,
                email: '',
                evaluationId: detail.id,
                status: detail.status,
                batchId: detail.batchId,
                batchName: detail.batchId,
                interviewRoundId: detail.interviewRoundId,
                roundNo: null,
                roundName: null,
                deadline: null,
              },
        );
      } catch (err) {
        if (!controller.signal.aborted) {
          setResolveError(err instanceof Error ? err.message : 'Không thể tải phiếu đánh giá.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setResolving(false);
        }
      }
    };

    void resolveContextAndTask();
    return () => controller.abort();
  }, [
    id,
    isCreateMode,
    locationState?.task,
    navigate,
    parsedEvaluationId,
    queryBatchId,
    queryContext,
    queryRoundId,
    queryUserId,
    returnPath,
  ]);

  const navigateBack = useCallback(() => {
    void navigateWithTransition(
      () => navigate(returnPath),
      () => preloadRouteForPath('/mentor/evaluations'),
    );
  }, [navigate, returnPath]);

  const handleCreated = useCallback(
    (created: EvaluationResponse) => {
      const nextParams = new URLSearchParams({ returnTo: returnPath });
      const nextTask: MentorEvaluationTask = resolvedTask
        ? { ...resolvedTask, evaluationId: created.id, status: created.status }
        : {
            userId: created.userId,
            fullName: `Ứng viên #${created.userId}`,
            email: '',
            evaluationId: created.id,
            status: created.status,
            batchId: created.batchId,
            batchName: created.batchId,
            interviewRoundId: created.interviewRoundId,
          };
      navigate(`/mentor/evaluations/${created.id}?${nextParams.toString()}`, {
        replace: true,
        state: { task: nextTask, returnTo: returnPath },
      });
    },
    [navigate, resolvedTask, returnPath],
  );

  const workspaceMode: 'CREATE' | 'EDIT' | 'VIEW' = isCreateMode
    ? 'CREATE'
    : isViewQuery || resolvedTask?.status === 'SUBMITTED'
      ? 'VIEW'
      : 'EDIT';

  return (
    <RoleHomeLayout
      roleTitle="Mentor"
      roleBadgeClass="rj-role-mentor"
      roleIcon="graduation-cap"
      description="Nhập điểm đánh giá từng tiêu chí và nhận xét cho ứng viên."
      density="airy"
      hideAccountCard
    >
      {resolving && (
        <section className="me-page" aria-busy="true" aria-label="Đang tải phiếu đánh giá">
          <ListSkeleton variant="card" count={2} label="Đang tải phiếu đánh giá" />
        </section>
      )}

      {!resolving && resolveError && (
        <section className="me-page rj-stack-md">
          <ErrorState
            headingLevel={1}
            title="Không thể tải phiếu đánh giá"
            message={resolveError}
          />
          <div>
            <button type="button" className="rj-btn rj-btn-secondary" onClick={navigateBack}>
              <Icon name="arrow-left" size={16} />
              <span>Quay lại danh sách</span>
            </button>
          </div>
        </section>
      )}

      {!resolving && !resolveError && resolvedTask && (
        <MentorEvaluationWorkspace
          task={resolvedTask}
          context={resolvedContext}
          mode={workspaceMode}
          headingLevel={1}
          onClose={navigateBack}
          onSubmitted={navigateBack}
          onCreated={handleCreated}
        />
      )}
    </RoleHomeLayout>
  );
};

export default MentorEvaluationFormPage;
