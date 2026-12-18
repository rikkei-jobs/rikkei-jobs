import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../../shared/components/Icon';
import { Select } from '../../../shared/components/Select';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { handleDialogTabTrap } from '../components/dialogFocusUtils';
import { isAbortError, mapRecruitmentError, recruitmentApi } from '../api/recruitmentApi';
import type { ContactRequestResponse, HrJobSummaryResponse } from '../types';

export interface RequestContactTarget {
  readonly userId: number;
  readonly fullName: string;
}

export interface RequestContactModalProps {
  readonly open: boolean;
  readonly candidate: RequestContactTarget | null;
  readonly defaultJobId?: number | null;
  readonly onClose: () => void;
  readonly onSuccess: (created: ContactRequestResponse) => void;
}

const MAX_REASON_LENGTH = 500;

function isEligibleApprovedJob(job: HrJobSummaryResponse): boolean {
  if (job.status !== 'APPROVED' || job.expired) {
    return false;
  }
  if (job.deadline) {
    const deadlineMs = Date.parse(job.deadline);
    if (!Number.isNaN(deadlineMs) && deadlineMs <= Date.now()) {
      return false;
    }
  }
  return true;
}

export const RequestContactModal: React.FC<RequestContactModalProps> = ({
  open,
  candidate,
  defaultJobId = null,
  onClose,
  onSuccess,
}) => {
  const titleId = useId();
  const jobFieldId = useId();
  const reasonFieldId = useId();
  const reasonErrorId = useId();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement | null>(null);

  const [jobs, setJobs] = useState<readonly HrJobSummaryResponse[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [jobsError, setJobsError] = useState<string | null>(null);

  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useScrollLock(open);

  useLayoutEffect(() => {
    if (!open) {
      return undefined;
    }
    const previousFocus = document.activeElement as HTMLElement | null;
    reasonRef.current?.focus();
    return () => {
      if (previousFocus && previousFocus.isConnected && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const controller = new AbortController();

    const loadJobs = async () => {
      try {
        setError(null);
        setReason('');
        setJobsLoading(true);
        setJobsError(null);
        const page = await recruitmentApi.listHrJobs({ page: 1, size: 100 }, controller.signal);
        if (!controller.signal.aborted) {
          const eligibleJobs = page.items.filter(isEligibleApprovedJob);
          setJobs(eligibleJobs);
          const hasDefault =
            typeof defaultJobId === 'number' &&
            eligibleJobs.some((item) => item.id === defaultJobId);
          setSelectedJobId(
            hasDefault
              ? String(defaultJobId)
              : eligibleJobs.length > 0
                ? String(eligibleJobs[0].id)
                : '',
          );
        }
      } catch (err: unknown) {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setJobs([]);
          setSelectedJobId('');
          setJobsError(mapRecruitmentError(err, 'jobs'));
        }
      } finally {
        if (!controller.signal.aborted) {
          setJobsLoading(false);
        }
      }
    };

    void loadJobs();
    return () => controller.abort();
  }, [open, defaultJobId]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs[dialogs.length - 1] !== dialogRef.current) {
        return;
      }
      if (event.key === 'Escape' && !submitting) {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        handleDialogTabTrap(event, dialogRef.current);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open || !candidate) {
    return null;
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const numericJobId = Number(selectedJobId);
    if (!Number.isInteger(numericJobId) || numericJobId <= 0) {
      setError('Vui lòng chọn tin tuyển dụng đã duyệt còn hạn trước khi gửi yêu cầu.');
      return;
    }
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setError('Vui lòng nhập lý do xin mở liên hệ.');
      reasonRef.current?.focus();
      return;
    }
    if (trimmedReason.length > MAX_REASON_LENGTH) {
      setError(`Lý do xin mở liên hệ không được vượt quá ${MAX_REASON_LENGTH} ký tự.`);
      reasonRef.current?.focus();
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      const created = await recruitmentApi.createContactRequest(candidate.userId, {
        jobId: numericJobId,
        reason: trimmedReason,
      });
      onSuccess(created);
    } catch (err: unknown) {
      if (!isAbortError(err)) {
        setError(mapRecruitmentError(err, 'contact'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="rj-dialog-backdrop rec-dialog-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog rec-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              Xin mở thông tin liên hệ
            </h2>
            <p className="rj-dialog-subtitle">Ứng viên: {candidate.fullName}</p>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
            aria-label="Đóng hộp thoại xin mở liên hệ"
            disabled={submitting}
            onClick={onClose}
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="rj-dialog-body rj-stack-sm">
            <p className="rec-withdraw-note">
              Yêu cầu sẽ được gửi tới cán bộ phụ trách xét duyệt trước khi mở email và số điện
              thoại.
            </p>

            {error && (
              <div id={reasonErrorId} className="rj-alert rj-alert-danger" role="alert">
                <Icon name="alert-circle" size={16} />
                <span>{error}</span>
              </div>
            )}

            {jobsError && (
              <div className="rj-alert rj-alert-warning" role="alert">
                <Icon name="alert-circle" size={16} />
                <span>{jobsError}</span>
              </div>
            )}

            <div className="rj-form-group">
              <label htmlFor={jobFieldId} className="rj-label">
                Tin tuyển dụng liên quan (JD) <span aria-hidden="true">*</span>
              </label>
              <Select
                id={jobFieldId}
                value={selectedJobId}
                disabled={jobsLoading || submitting || jobs.length === 0}
                onChange={(event) => setSelectedJobId(event.target.value)}
              >
                {jobs.length === 0 ? (
                  <option value="">
                    {jobsLoading
                      ? 'Đang tải danh sách JD...'
                      : 'Chưa có JD đã duyệt còn hạn thuộc doanh nghiệp'}
                  </option>
                ) : (
                  jobs.map((job) => (
                    <option key={job.id} value={String(job.id)}>
                      {job.title}
                    </option>
                  ))
                )}
              </Select>
            </div>

            <div className="rj-form-group">
              <label htmlFor={reasonFieldId} className="rj-label">
                Lý do xin mở liên hệ <span aria-hidden="true">*</span>
              </label>
              <textarea
                ref={reasonRef}
                id={reasonFieldId}
                className="rj-input rec-textarea"
                rows={4}
                maxLength={MAX_REASON_LENGTH}
                value={reason}
                disabled={submitting}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? reasonErrorId : undefined}
                onChange={(event) => {
                  setReason(event.target.value);
                  if (error) {
                    setError(null);
                  }
                }}
                placeholder="Ví dụ: Hồ sơ kỹ năng phù hợp vị trí tuyển dụng của công ty, cần liên hệ mời tham gia phỏng vấn..."
              />
              <span className="rj-form-hint rj-tabular-nums">
                {reason.trim().length}/{MAX_REASON_LENGTH} ký tự
              </span>
            </div>
          </div>

          <div className="rj-dialog-actions">
            <button
              type="button"
              className="rj-btn rj-btn-secondary"
              disabled={submitting}
              onClick={onClose}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rj-btn rj-btn-primary"
              disabled={submitting || jobsLoading || jobs.length === 0}
            >
              <Icon name="send" size={16} />
              <span>{submitting ? 'Đang gửi...' : 'Gửi yêu cầu mở liên hệ'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};
