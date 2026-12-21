import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '../../../shared/api/auth';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { handleDialogTabTrap, restoreDialogFocus } from '../../../shared/utils/dialogFocusUtils';
import { fetchStaffUpskillingLearningPath } from '../api/staffUpskilling';
import type { LearningPath, LearningPathStepStatus, StaffUpskillingCandidate } from '../types';

const STEP_STATUS_LABEL: Record<LearningPathStepStatus, string> = {
  PENDING: 'Chưa học',
  DOING: 'Đang học',
  DONE: 'Hoàn thành',
};

interface StaffUpskillingPathDialogProps {
  candidate: StaffUpskillingCandidate;
  onClose: () => void;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/**
 * DT-04 row drill-down: the DT-03 ACTIVE learning path of the selected candidate, fetched from
 * the STAFF-only endpoint. A candidate without a path yet (404) gets an honest empty state.
 */
export const StaffUpskillingPathDialog: React.FC<StaffUpskillingPathDialogProps> = ({
  candidate,
  onClose,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [path, setPath] = useState<LearningPath | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  useScrollLock(true);

  useEffect(() => {
    const trigger =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      restoreDialogFocus(trigger);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchStaffUpskillingLearningPath(candidate.candidateId, controller.signal)
      .then((result) => {
        setPath(result);
        setNotFound(false);
        setErrorMessage(null);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        if (error instanceof ApiError && error.status === 404) {
          setPath(null);
          setNotFound(true);
          setErrorMessage(null);
          return;
        }
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Không thể tải lộ trình học bổ sung của ứng viên.',
        );
      });
    return () => controller.abort();
  }, [candidate.candidateId, retryNonce]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'Tab') {
        handleDialogTabTrap(event, dialogRef.current);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const loading = !path && !notFound && !errorMessage;

  return createPortal(
    <div
      className="rj-dialog-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              Lộ trình đào tạo bổ sung
            </h2>
            <p className="rj-dialog-subtitle">
              {candidate.candidateName} · {candidate.classCode ?? 'Chưa có lớp'} ·{' '}
              {candidate.courseName ?? 'Chưa có khoá'}
            </p>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
            aria-label="Đóng hộp thoại"
            onClick={onClose}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
        <div className="rj-dialog-body rj-stack-sm">
          {loading ? (
            <ListSkeleton
              variant="table-row"
              count={3}
              columns={3}
              label="Đang tải lộ trình học bổ sung..."
            />
          ) : errorMessage ? (
            <ErrorState
              headingLevel={3}
              title="Không thể tải lộ trình học bổ sung"
              message={errorMessage}
              onRetry={() => setRetryNonce((n) => n + 1)}
            />
          ) : notFound || !path ? (
            <EmptyState
              headingLevel={3}
              icon="graduation-cap"
              title="Ứng viên chưa có lộ trình"
              description="Ứng viên chưa sinh lộ trình học bổ sung. Hãy nhắc ứng viên chọn mục tiêu và tạo lộ trình trên màn hình đào tạo bổ sung."
            />
          ) : (
            <>
              <p aria-live="polite">
                Mục tiêu <strong>{path.targetName}</strong> · Mức sẵn sàng hiện tại{' '}
                <strong className="rj-tabular-nums">{path.currentReadiness}%</strong> (lúc tạo lộ
                trình: <span className="rj-tabular-nums">{path.readinessAtStart}%</span>) · Hoàn
                thành <span className="rj-tabular-nums">{path.completionPercent}%</span> số bước
              </p>
              {path.steps.length === 0 ? (
                <EmptyState
                  headingLevel={3}
                  icon="graduation-cap"
                  title="Lộ trình chưa có bước học"
                  description="Lộ trình chưa có bước nào vì ứng viên chưa còn kỹ năng thiếu hoặc chưa có khoá học LMS phù hợp."
                />
              ) : (
                <ol className="rj-stack-xs">
                  {path.steps.map((step) => (
                    <li key={step.stepOrder} className="rj-row" style={{ alignItems: 'start' }}>
                      <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                        Bước {step.stepOrder}
                      </span>
                      <span style={{ flex: '1 1 auto', minWidth: 0 }}>
                        <strong>{step.courseName ?? step.lmsCourseId}</strong>
                        <span className="rj-cand-meta">
                          {' · '}
                          {step.skillName ?? step.skillCode ?? 'Kỹ năng chưa rõ'} ·{' '}
                          <span className="rj-tabular-nums">{step.progress}%</span>
                        </span>
                      </span>
                      <span className="rj-badge rj-badge-neutral">
                        {STEP_STATUS_LABEL[step.status]}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}
        </div>
        <div className="rj-dialog-actions">
          <button type="button" className="rj-btn rj-btn-secondary" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
