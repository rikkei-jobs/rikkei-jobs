import React, { useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { addInterviewRound } from '../api/recruitmentApi';

export interface AddInterviewRoundModalProps {
  readonly applicationId: number;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onSuccess: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AddInterviewRoundModal: React.FC<AddInterviewRoundModalProps> = ({
  applicationId,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [name, setName] = useState('');
  const [interviewerEmail, setInterviewerEmail] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = interviewerEmail.trim();
    if (!trimmedName) {
      setError('Tên vòng phỏng vấn không được để trống.');
      return;
    }
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setError('Email người phỏng vấn không hợp lệ.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await addInterviewRound(applicationId, {
        name: trimmedName,
        interviewerEmail: trimmedEmail,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      });
      setName('');
      setInterviewerEmail('');
      setScheduledAt('');
      onSuccess();
    } catch (err: unknown) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể thêm vòng phỏng vấn.',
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
        aria-labelledby="add-round-title"
      >
        <div className="rj-rec-modal-header">
          <h3 id="add-round-title" className="rj-rec-modal-title">
            Thêm vòng phỏng vấn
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
            <label htmlFor="round-name" className="rj-rec-label">
              Tên vòng phỏng vấn *
            </label>
            <input
              id="round-name"
              type="text"
              className="rj-rec-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Vòng 2: Phỏng vấn Kỹ thuật"
              maxLength={100}
              disabled={submitting}
            />
          </div>

          <div className="rj-rec-field" style={{ marginTop: '12px' }}>
            <label htmlFor="round-email" className="rj-rec-label">
              Email người phỏng vấn *
            </label>
            <input
              id="round-email"
              type="email"
              className="rj-rec-input"
              value={interviewerEmail}
              onChange={(e) => setInterviewerEmail(e.target.value)}
              placeholder="techlead@company.vn"
              maxLength={150}
              disabled={submitting}
            />
          </div>

          <div className="rj-rec-field" style={{ marginTop: '12px' }}>
            <label htmlFor="round-scheduled" className="rj-rec-label">
              Thời gian phỏng vấn dự kiến
            </label>
            <input
              id="round-scheduled"
              type="datetime-local"
              className="rj-rec-input"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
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
            <button type="submit" className="rj-rec-btn rj-rec-btn-primary" disabled={submitting}>
              {submitting ? 'Đang lưu...' : 'Tạo vòng phỏng vấn'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
