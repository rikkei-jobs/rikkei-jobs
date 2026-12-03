import React, { useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { sendOffer } from '../api/recruitmentApi';
import type { OfferInfo } from '../types';

export interface SendOfferModalProps {
  readonly applicationId: number;
  readonly defaultPosition: string;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onSuccess: (offer: OfferInfo) => void;
}

function getDefaultDeadlineInput(): string {
  const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())}T17:00`;
}

function getDefaultStartDateInput(): string {
  const future = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())}`;
}

export const SendOfferModal: React.FC<SendOfferModalProps> = ({
  applicationId,
  defaultPosition,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [position, setPosition] = useState(defaultPosition);
  const [salary, setSalary] = useState('');
  const [startDate, setStartDate] = useState(getDefaultStartDateInput);
  const [workLocation, setWorkLocation] = useState('');
  const [responseDeadline, setResponseDeadline] = useState(getDefaultDeadlineInput);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPosition = position.trim();
    const trimmedSalary = salary.trim();
    const trimmedLocation = workLocation.trim();

    if (!trimmedPosition) {
      setError('Vị trí công việc không được để trống.');
      return;
    }
    if (!trimmedSalary) {
      setError('Mức lương đề nghị không được để trống.');
      return;
    }
    if (!startDate) {
      setError('Ngày bắt đầu làm việc không được để trống.');
      return;
    }
    if (!trimmedLocation) {
      setError('Địa điểm làm việc không được để trống.');
      return;
    }
    if (!responseDeadline) {
      setError('Hạn cuối phản hồi Offer không được để trống.');
      return;
    }
    const deadlineDate = new Date(responseDeadline);
    if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
      setError('Hạn cuối phản hồi Offer phải ở thời điểm trong tương lai.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await sendOffer(applicationId, {
        position: trimmedPosition,
        salary: trimmedSalary,
        startDate,
        workLocation: trimmedLocation,
        note: note.trim() || undefined,
        responseDeadline: deadlineDate.toISOString(),
      });
      onSuccess(created);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Không thể gửi Offer cho ứng viên.');
      }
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
        aria-labelledby="send-offer-title"
      >
        <div className="rj-rec-modal-header">
          <h3 id="send-offer-title" className="rj-rec-modal-title">
            Gửi Offer tuyển dụng (UT-07)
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
            <label htmlFor="offer-position" className="rj-rec-label">
              Vị trí công việc (position) *
            </label>
            <input
              id="offer-position"
              type="text"
              className="rj-rec-input"
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              maxLength={200}
              placeholder="Ví dụ: Backend Developer"
              disabled={submitting}
            />
          </div>

          <div className="rj-rec-field" style={{ marginTop: '12px' }}>
            <label htmlFor="offer-salary" className="rj-rec-label">
              Mức lương (salary) *
            </label>
            <input
              id="offer-salary"
              type="text"
              className="rj-rec-input"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
              maxLength={150}
              placeholder="Ví dụ: 22.000.000 VND / tháng"
              disabled={submitting}
            />
          </div>

          <div className="rj-rec-field" style={{ marginTop: '12px' }}>
            <label htmlFor="offer-start-date" className="rj-rec-label">
              Ngày bắt đầu làm việc (startDate) *
            </label>
            <input
              id="offer-start-date"
              type="date"
              className="rj-rec-input"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="rj-rec-field" style={{ marginTop: '12px' }}>
            <label htmlFor="offer-work-location" className="rj-rec-label">
              Địa điểm làm việc (workLocation) *
            </label>
            <input
              id="offer-work-location"
              type="text"
              className="rj-rec-input"
              value={workLocation}
              onChange={(e) => setWorkLocation(e.target.value)}
              maxLength={255}
              placeholder="Ví dụ: Tầng 8, Tòa nhà Sông Đà, Hà Nội"
              disabled={submitting}
            />
          </div>

          <div className="rj-rec-field" style={{ marginTop: '12px' }}>
            <label htmlFor="offer-deadline" className="rj-rec-label">
              Hạn cuối phản hồi Offer (responseDeadline) *
            </label>
            <input
              id="offer-deadline"
              type="datetime-local"
              className="rj-rec-input"
              value={responseDeadline}
              onChange={(e) => setResponseDeadline(e.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="rj-rec-field" style={{ marginTop: '12px' }}>
            <label htmlFor="offer-note" className="rj-rec-label">
              Ghi chú (không bắt buộc)
            </label>
            <textarea
              id="offer-note"
              rows={3}
              className="rj-rec-textarea"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={2000}
              placeholder="Thông tin phúc lợi, thời gian thử việc hoặc hướng dẫn onboarding..."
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
              {submitting ? 'Đang gửi Offer...' : 'Xác nhận gửi Offer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
