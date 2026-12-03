import React, { useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { transitionApplicationStatus } from '../api/recruitmentApi';
import type { ApplicationProcessDetail, ApplicationStatus } from '../types';

export interface StatusTransitionModalProps {
  readonly detail: ApplicationProcessDetail;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onSuccess: (updated: ApplicationProcessDetail) => void;
}

const STATUS_ACTION_LABEL: Readonly<Partial<Record<ApplicationStatus, string>>> = {
  SCREENING: 'Chuyển sang Sàng lọc (SCREENING)',
  INTERVIEW: 'Mời Phỏng vấn (INTERVIEW)',
  REJECTED: 'Từ chối hồ sơ (REJECTED)',
};

export const StatusTransitionModal: React.FC<StatusTransitionModalProps> = ({
  detail,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const allowed = detail.allowedTransitions;
  const [selectedStatus, setSelectedStatus] = useState<ApplicationStatus | ''>(allowed[0] ?? '');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  const targetStatus =
    selectedStatus && allowed.includes(selectedStatus) ? selectedStatus : (allowed[0] ?? '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetStatus) {
      setError('Không có bước chuyển trạng thái hợp lệ tiếp theo.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const updated = await transitionApplicationStatus(detail.id, {
        toStatus: targetStatus,
        note: note.trim() || undefined,
      });
      setNote('');
      onSuccess(updated);
    } catch (err: unknown) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể chuyển trạng thái đơn ứng tuyển.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rj-rec-modal-backdrop" role="presentation">
      <div
        className="rj-rec-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="transition-modal-title"
      >
        <div className="rj-rec-modal-header">
          <h3 id="transition-modal-title" className="rj-rec-modal-title">
            Chuyển trạng thái đơn #{detail.id}
          </h3>
          <button
            type="button"
            className="rj-rec-btn rj-rec-btn-secondary"
            aria-label="Đóng"
            onClick={onClose}
            disabled={submitting}
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate>
          {error && (
            <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
              <Icon name="alert-circle" size={18} />
              <span>{error}</span>
            </div>
          )}

          <div className="rj-rec-field" style={{ marginTop: '12px' }}>
            <label htmlFor="next-status" className="rj-rec-label">
              Chọn trạng thái tiếp theo *
            </label>
            <select
              id="next-status"
              className="rj-rec-select"
              value={targetStatus}
              onChange={(e) => setSelectedStatus(e.target.value as ApplicationStatus)}
              disabled={submitting || allowed.length === 0}
            >
              {allowed.map((st) => (
                <option key={st} value={st}>
                  {STATUS_ACTION_LABEL[st] ?? st}
                </option>
              ))}
            </select>
          </div>

          <div className="rj-rec-field" style={{ marginTop: '12px' }}>
            <label htmlFor="transition-note" className="rj-rec-label">
              Ghi chú / Lý do chuyển bước
            </label>
            <textarea
              id="transition-note"
              rows={3}
              className="rj-rec-textarea"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              placeholder="Nhập ghi chú gửi kèm trong lịch sử & email thông báo..."
              disabled={submitting}
            />
          </div>

          <div className="rj-rec-modal-footer">
            <button
              type="button"
              className="rj-rec-btn rj-rec-btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rj-rec-btn rj-rec-btn-primary"
              disabled={submitting || !targetStatus}
            >
              {submitting ? 'Đang cập nhật...' : 'Xác nhận chuyển trạng thái'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
