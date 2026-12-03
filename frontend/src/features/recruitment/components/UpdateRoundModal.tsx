import React, { useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { updateInterviewRound } from '../api/recruitmentApi';
import type { InterviewResult, InterviewRound } from '../types';

export interface UpdateRoundModalProps {
  readonly applicationId: number;
  readonly round: InterviewRound | null;
  readonly onClose: () => void;
  readonly onSuccess: () => void;
}

export const UpdateRoundModal: React.FC<UpdateRoundModalProps> = ({
  applicationId,
  round,
  onClose,
  onSuccess,
}) => {
  const [result, setResult] = useState<InterviewResult>(round?.result ?? 'PENDING');
  const [score, setScore] = useState<string>(
    round?.score !== null && round?.score !== undefined ? String(round.score) : '',
  );
  const [note, setNote] = useState<string>(round?.note ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!round) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let numericScore: number | null = null;
    if (score.trim() !== '') {
      numericScore = Number(score);
      if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 100) {
        setError('Điểm đánh giá phải từ 0 đến 100.');
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    try {
      await updateInterviewRound(applicationId, round.id, {
        result,
        score: numericScore,
        note: note.trim() || undefined,
      });
      onSuccess();
    } catch (err: unknown) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể cập nhật vòng phỏng vấn.',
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
        aria-labelledby="update-round-title"
      >
        <div className="rj-rec-modal-header">
          <h3 id="update-round-title" className="rj-rec-modal-title">
            Cập nhật kết quả: {round.name}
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
            <label htmlFor="round-result" className="rj-rec-label">
              Kết quả đánh giá *
            </label>
            <select
              id="round-result"
              className="rj-rec-select"
              value={result}
              onChange={(e) => setResult(e.target.value as InterviewResult)}
              disabled={submitting}
            >
              <option value="PENDING">PENDING (Chờ kết quả)</option>
              <option value="PASS">PASS (Đạt)</option>
              <option value="FAIL">FAIL (Không đạt)</option>
            </select>
          </div>

          <div className="rj-rec-field" style={{ marginTop: '12px' }}>
            <label htmlFor="round-score" className="rj-rec-label">
              Điểm đánh giá (0 - 100)
            </label>
            <input
              id="round-score"
              type="number"
              min={0}
              max={100}
              step="0.5"
              className="rj-rec-input"
              value={score}
              onChange={(e) => setScore(e.target.value)}
              placeholder="Ví dụ: 85"
              disabled={submitting}
            />
          </div>

          <div className="rj-rec-field" style={{ marginTop: '12px' }}>
            <label htmlFor="round-note" className="rj-rec-label">
              Nhận xét chuyên môn
            </label>
            <textarea
              id="round-note"
              rows={3}
              className="rj-rec-textarea"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={2000}
              placeholder="Nhập nhận xét chi tiết về buổi phỏng vấn..."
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
              {submitting ? 'Đang cập nhật...' : 'Lưu kết quả'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
