import React, { useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { declineMyOffer } from '../api/recruitmentApi';
import type { OfferInfo } from '../types';

export interface DeclineOfferModalProps {
  readonly offer: OfferInfo | null;
  readonly onClose: () => void;
  readonly onSuccess: (updated: OfferInfo) => void;
}

export const DeclineOfferModal: React.FC<DeclineOfferModalProps> = ({
  offer,
  onClose,
  onSuccess,
}) => {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!offer) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setError('Lý do từ chối Offer là bắt buộc, không được để trống.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const updated = await declineMyOffer(offer.id, { reason: trimmed });
      setReason('');
      onSuccess(updated);
    } catch (err: unknown) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể gửi phản hồi từ chối Offer.',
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
        aria-labelledby="decline-offer-title"
      >
        <div className="rj-rec-modal-header">
          <h3 id="decline-offer-title" className="rj-rec-modal-title">
            Từ chối Offer — {offer.position}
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
          <p className="rj-rec-subtitle" style={{ marginBottom: '12px' }}>
            Sau khi từ chối Offer tại <strong>{offer.companyName}</strong>, đơn ứng tuyển tương ứng
            sẽ chuyển sang trạng thái REJECTED và HR sẽ xem được lý do phản hồi của bạn.
          </p>

          {error && (
            <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
              <Icon name="alert-circle" size={18} />
              <span>{error}</span>
            </div>
          )}

          <div className="rj-rec-field" style={{ marginTop: '12px' }}>
            <label htmlFor="decline-reason-input" className="rj-rec-label">
              Lý do từ chối Offer *
            </label>
            <textarea
              id="decline-reason-input"
              rows={4}
              className="rj-rec-textarea"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              placeholder="Vui lòng nêu rõ lý do từ chối (bắt buộc)..."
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
              Quay lại
            </button>
            <button type="submit" className="rj-rec-btn rj-rec-btn-danger" disabled={submitting}>
              {submitting ? 'Đang gửi...' : 'Xác nhận từ chối Offer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
