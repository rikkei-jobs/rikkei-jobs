import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../../shared/components/Icon';
import { Select } from '../../../shared/components/Select';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { handleDialogTabTrap } from '../components/dialogFocusUtils';
import { isAbortError, mapRecruitmentError, recruitmentApi } from '../api/recruitmentApi';
import type {
  ContactRequestResponse,
  HrCandidateSummaryResponse,
  HrJobSummaryResponse,
} from '../types';

export interface RequestContactModalProps {
  readonly open: boolean;
  readonly candidate: HrCandidateSummaryResponse | null;
  readonly onClose: () => void;
  readonly onSuccess: (created: ContactRequestResponse) => void;
}

const MAX_REASON_LENGTH = 500;

export const RequestContactModal: React.FC<RequestContactModalProps> = ({
  open,
  candidate,
  onClose,
  onSuccess,
}) => {
  const titleId = useId();
  const jobFieldId = useId();
  const reasonFieldId = useId();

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
      return;
    }
    const previousFocus = document.activeElement as HTMLElement | null;
    reasonRef.current?.focus();
    return () => {
      if (previousFocus && typeof previousFocus.focus === 'function') {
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
          setJobs(page.items);
          setSelectedJobId(page.items.length > 0 ? String(page.items[0].id) : '');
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
  }, [open]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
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
    const numericJobId = Number(selectedJobId);
    if (!Number.isInteger(numericJobId) || numericJobId <= 0) {
      setError('Vui lòng chọn tin tuyển dụng liên quan trước khi gửi yêu cầu.');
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
        <div className="rec-dialog-head">
          <div className="rj-row-gap-2">
            <Icon name="lock" size={18} />
            <h2 id={titleId} className="rec-dialog-title">
              Xin mở thông tin liên hệ
            </h2>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-btn-sm"
            aria-label="Đóng hộp thoại"
            disabled={submitting}
            onClick={onClose}
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="rj-stack-md" noValidate>
          <p className="rec-withdraw-note">
            Ứng viên: <strong>{candidate.fullName}</strong>. Yêu cầu sẽ được gửi tới Cán bộ tuyển
            dụng (STAFF) xét duyệt trước khi mở email và số điện thoại.
          </p>

          {error && (
            <div className="rj-alert rj-alert-error" role="alert">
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

          <div className="rj-stack-xs">
            <label htmlFor={jobFieldId} className="rj-field-label">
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
                  {jobsLoading ? 'Đang tải danh sách JD...' : 'Chưa có JD thuộc doanh nghiệp'}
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

          <div className="rj-stack-xs">
            <label htmlFor={reasonFieldId} className="rj-field-label">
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
              onChange={(event) => setReason(event.target.value)}
              placeholder="Ví dụ: Hồ sơ kỹ năng phù hợp vị trí tuyển dụng của công ty, cần liên hệ mời tham gia phỏng vấn..."
            />
            <span className="rec-field-hint">
              {reason.trim().length}/{MAX_REASON_LENGTH} ký tự
            </span>
          </div>

          <div className="rec-dialog-actions">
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
