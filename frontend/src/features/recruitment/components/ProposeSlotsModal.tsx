import React, { useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { proposeInterviewSlots, rescheduleInterviewRound } from '../api/recruitmentApi';
import type { InterviewRound, InterviewSlotInputPayload } from '../types';

export interface ProposeSlotsModalProps {
  readonly round: InterviewRound | null;
  readonly mode: 'propose' | 'reschedule';
  readonly onClose: () => void;
  readonly onSuccess: () => void;
}

interface SlotDraftRow {
  readonly key: string;
  readonly startAt: string;
  readonly endAt: string;
}

const MAX_SLOTS = 5;
const MIN_DURATION_MS = 30 * 60 * 1000;

function formatLocalDateTimeInput(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function createDefaultRow(index: number): SlotDraftRow {
  const baseStart = new Date(Date.now() + (index + 1) * 24 * 60 * 60 * 1000);
  baseStart.setHours(9 + index, 0, 0, 0);
  const baseEnd = new Date(baseStart.getTime() + 60 * 60 * 1000);
  return {
    key: `slot-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    startAt: formatLocalDateTimeInput(baseStart),
    endAt: formatLocalDateTimeInput(baseEnd),
  };
}

export const ProposeSlotsModal: React.FC<ProposeSlotsModalProps> = ({
  round,
  mode,
  onClose,
  onSuccess,
}) => {
  const [rows, setRows] = useState<readonly SlotDraftRow[]>(() => [createDefaultRow(0)]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!round) {
    return null;
  }

  const isReschedule = mode === 'reschedule';

  const handleAddRow = () => {
    if (rows.length >= MAX_SLOTS) {
      setError('Tối đa chỉ được đề xuất 5 khung giờ cho mỗi vòng phỏng vấn.');
      return;
    }
    setError(null);
    setRows((prev) => [...prev, createDefaultRow(prev.length)]);
  };

  const handleRemoveRow = (key: string) => {
    if (rows.length <= 1) {
      setError('Phải có ít nhất 1 khung giờ phỏng vấn.');
      return;
    }
    setError(null);
    setRows((prev) => prev.filter((item) => item.key !== key));
  };

  const handleChangeRow = (key: string, field: 'startAt' | 'endAt', value: string) => {
    setError(null);
    setRows((prev) => prev.map((item) => (item.key === key ? { ...item, [field]: value } : item)));
  };

  const validateRows = (): readonly InterviewSlotInputPayload[] | null => {
    if (rows.length < 1 || rows.length > MAX_SLOTS) {
      setError('Cần nhập từ 1 đến 5 khung giờ phỏng vấn.');
      return null;
    }

    const nowMs = Date.now();
    const payload: InterviewSlotInputPayload[] = [];

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (!row.startAt || !row.endAt) {
        setError(`Khung giờ #${i + 1}: Vui lòng nhập đầy đủ thời gian bắt đầu và kết thúc.`);
        return null;
      }

      const startDate = new Date(row.startAt);
      const endDate = new Date(row.endAt);
      const startMs = startDate.getTime();
      const endMs = endDate.getTime();

      if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
        setError(`Khung giờ #${i + 1}: Định dạng thời gian không hợp lệ.`);
        return null;
      }

      if (startMs <= nowMs) {
        setError(`Khung giờ #${i + 1}: Thời gian bắt đầu phải nằm trong tương lai.`);
        return null;
      }

      if (endMs <= startMs) {
        setError(`Khung giờ #${i + 1}: Thời gian kết thúc phải sau thời gian bắt đầu.`);
        return null;
      }

      if (endMs - startMs < MIN_DURATION_MS) {
        setError(`Khung giờ #${i + 1}: Thời lượng phỏng vấn tối thiểu phải từ 30 phút trở lên.`);
        return null;
      }

      payload.push({
        startAt: startDate.toISOString(),
        endAt: endDate.toISOString(),
      });
    }

    return payload;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const slots = validateRows();
    if (!slots) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (isReschedule) {
        await rescheduleInterviewRound(round.id, { slots });
      } else {
        await proposeInterviewSlots(round.id, { slots });
      }
      onSuccess();
    } catch (err: unknown) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể gửi đề xuất khung giờ phỏng vấn.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rj-rec-modal-backdrop" role="presentation">
      <div
        className="rj-rec-modal rj-rec-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="propose-slots-title"
      >
        <div className="rj-rec-modal-header">
          <h3 id="propose-slots-title" className="rj-rec-modal-title">
            {isReschedule ? 'Đổi lịch phỏng vấn' : 'Đề xuất lịch phỏng vấn'} &mdash; Vòng{' '}
            {round.roundNo}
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

        <div className="rj-rec-banner rj-rec-banner-info">
          <Icon name="calendar" size={18} />
          <span>
            {isReschedule
              ? 'Đổi lịch sẽ hủy lịch họp hiện tại và các khung giờ cũ, sau đó gửi đề xuất khung giờ mới cho ứng viên.'
              : 'Chọn 1 đến 5 khung giờ trong tương lai (mỗi khung tối thiểu 30 phút) để ứng viên lựa chọn.'}
          </span>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate>
          {error && (
            <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
              <Icon name="alert-circle" size={18} />
              <span>{error}</span>
            </div>
          )}

          <div className="rj-rec-slot-draft-list" style={{ marginTop: '12px' }}>
            {rows.map((row, index) => (
              <div key={row.key} className="rj-rec-slot-draft-row">
                <div className="rj-rec-slot-draft-head">
                  <strong>Khung giờ #{index + 1}</strong>
                  {rows.length > 1 && (
                    <button
                      type="button"
                      className="rj-rec-btn rj-rec-btn-secondary"
                      onClick={() => handleRemoveRow(row.key)}
                      disabled={submitting}
                      aria-label={`Xóa khung giờ ${index + 1}`}
                    >
                      <Icon name="x" size={14} />
                      <span>Xóa khung</span>
                    </button>
                  )}
                </div>

                <div className="rj-rec-form-grid">
                  <div className="rj-rec-field">
                    <label htmlFor={`${row.key}-start`} className="rj-rec-label">
                      Thời gian bắt đầu *
                    </label>
                    <input
                      id={`${row.key}-start`}
                      type="datetime-local"
                      className="rj-rec-input"
                      value={row.startAt}
                      onChange={(e) => handleChangeRow(row.key, 'startAt', e.target.value)}
                      required
                    />
                  </div>

                  <div className="rj-rec-field">
                    <label htmlFor={`${row.key}-end`} className="rj-rec-label">
                      Thời gian kết thúc *
                    </label>
                    <input
                      id={`${row.key}-end`}
                      type="datetime-local"
                      className="rj-rec-input"
                      value={row.endAt}
                      onChange={(e) => handleChangeRow(row.key, 'endAt', e.target.value)}
                      required
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: '12px' }}>
            <button
              type="button"
              className="rj-rec-btn rj-rec-btn-secondary"
              onClick={handleAddRow}
              disabled={submitting || rows.length >= MAX_SLOTS}
            >
              <Icon name="calendar" size={16} />
              <span>
                Thêm khung giờ ({rows.length}/{MAX_SLOTS})
              </span>
            </button>
          </div>

          <div className="rj-rec-modal-footer" style={{ marginTop: '16px' }}>
            <button
              type="button"
              className="rj-rec-btn rj-rec-btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Hủy
            </button>
            <button type="submit" className="rj-rec-btn rj-rec-btn-primary" disabled={submitting}>
              {submitting ? <Icon name="spinner" size={16} /> : <Icon name="mail" size={16} />}
              <span>
                {submitting
                  ? 'Đang gửi...'
                  : isReschedule
                    ? 'Hủy lịch cũ & gửi khung mới'
                    : 'Gửi lời mời phỏng vấn'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
