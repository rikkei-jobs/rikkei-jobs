import React, { useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { confirmOfferOnboard } from '../api/recruitmentApi';
import type { ApplicationProcessDetail, OfferInfo } from '../types';
import { OfferStatusBadge } from './ApplicationStatusBadge';

export interface HrOfferSectionProps {
  readonly detail: ApplicationProcessDetail;
  readonly canManage: boolean;
  readonly onOpenSendOffer: () => void;
  readonly onOfferUpdated: (offer: OfferInfo) => void;
}

export const HrOfferSection: React.FC<HrOfferSectionProps> = ({
  detail,
  canManage,
  onOpenSendOffer,
  onOfferUpdated,
}) => {
  const [confirming, setConfirming] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const offer = detail.offer;

  const handleConfirmOnboard = async () => {
    setConfirming(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      const updated = await confirmOfferOnboard(detail.id);
      setFeedbackSuccess('Đã xác nhận ứng viên bắt đầu làm việc (Onboard) thành công.');
      onOfferUpdated(updated);
    } catch (err: unknown) {
      setFeedbackError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể xác nhận đi làm.',
      );
    } finally {
      setConfirming(false);
    }
  };

  return (
    <section className="rj-rec-card" aria-labelledby="offer-section-heading">
      <div className="rj-rec-card-head">
        <h3 id="offer-section-heading" className="rj-rec-card-title">
          Offer &amp; Xác nhận nhận việc (UT-07)
        </h3>
        {offer && <OfferStatusBadge status={offer.status} />}
      </div>

      {feedbackError && (
        <div
          className="rj-rec-banner rj-rec-banner-danger"
          role="alert"
          style={{ marginBottom: '12px' }}
        >
          <Icon name="alert-circle" size={18} />
          <span>{feedbackError}</span>
        </div>
      )}

      {feedbackSuccess && (
        <div
          className="rj-rec-banner rj-rec-banner-success"
          role="status"
          style={{ marginBottom: '12px' }}
        >
          <Icon name="check-circle" size={18} />
          <span>{feedbackSuccess}</span>
        </div>
      )}

      {!offer ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div
            className={
              detail.canSendOffer
                ? 'rj-rec-banner rj-rec-banner-success'
                : 'rj-rec-banner rj-rec-banner-warning'
            }
          >
            <Icon name={detail.canSendOffer ? 'check-circle' : 'alert-circle'} size={18} />
            <span>
              {detail.canSendOffer
                ? 'Đơn đã đạt đủ điều kiện gửi Offer: đang ở trạng thái INTERVIEW và vòng phỏng vấn cuối cùng đạt PASS.'
                : 'Chưa đủ điều kiện gửi Offer. Chỉ được gửi Offer khi đơn đang ở trạng thái INTERVIEW và vòng phỏng vấn cuối cùng đạt PASS (không còn vòng PENDING).'}
            </span>
          </div>

          {canManage && (
            <div>
              <button
                type="button"
                className="rj-rec-btn rj-rec-btn-primary"
                onClick={onOpenSendOffer}
                disabled={!detail.canSendOffer}
              >
                <Icon name="mail" size={16} />
                <span>Gửi Offer cho ứng viên</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <dl className="rj-rec-dl">
            <div className="rj-rec-dl-item">
              <dt>Vị trí công việc</dt>
              <dd>{offer.position}</dd>
            </div>
            <div className="rj-rec-dl-item">
              <dt>Mức lương đề nghị</dt>
              <dd>{offer.salary}</dd>
            </div>
            <div className="rj-rec-dl-item">
              <dt>Ngày bắt đầu làm việc</dt>
              <dd className="rj-rec-tabular">
                {new Date(offer.startDate).toLocaleDateString('vi-VN')}
              </dd>
            </div>
            <div className="rj-rec-dl-item">
              <dt>Địa điểm làm việc</dt>
              <dd>{offer.workLocation}</dd>
            </div>
            <div className="rj-rec-dl-item">
              <dt>Hạn cuối phản hồi</dt>
              <dd className="rj-rec-tabular">
                {new Date(offer.responseDeadline).toLocaleString('vi-VN')}
              </dd>
            </div>
            <div className="rj-rec-dl-item">
              <dt>Thời điểm phản hồi</dt>
              <dd className="rj-rec-tabular">
                {offer.respondedAt
                  ? new Date(offer.respondedAt).toLocaleString('vi-VN')
                  : 'Chưa phản hồi'}
              </dd>
            </div>
          </dl>

          {offer.note && (
            <div className="rj-rec-banner rj-rec-banner-info">
              <Icon name="file-check" size={18} />
              <div>
                <strong>Ghi chú Offer:</strong> {offer.note}
              </div>
            </div>
          )}

          {offer.status === 'DECLINED' && (
            <div className="rj-rec-banner rj-rec-banner-danger" role="status">
              <Icon name="alert-circle" size={18} />
              <div>
                <strong>Lý do ứng viên từ chối Offer:</strong>{' '}
                {offer.declineReason || 'Không có lý do chi tiết.'}
              </div>
            </div>
          )}

          {offer.status === 'EXPIRED' && (
            <div className="rj-rec-banner rj-rec-banner-warning" role="status">
              <Icon name="clock" size={18} />
              <span>Offer đã quá hạn phản hồi và tự động chuyển sang EXPIRED.</span>
            </div>
          )}

          {offer.status === 'ACCEPTED' && (
            <div className="rj-rec-offer-actions">
              {offer.confirmedAt ? (
                <div className="rj-rec-banner rj-rec-banner-success" style={{ width: '100%' }}>
                  <Icon name="badge-check" size={18} />
                  <span>
                    Đã xác nhận ứng viên đi làm vào lúc:{' '}
                    <strong className="rj-rec-tabular">
                      {new Date(offer.confirmedAt).toLocaleString('vi-VN')}
                    </strong>
                  </span>
                </div>
              ) : (
                canManage && (
                  <button
                    type="button"
                    className="rj-rec-btn rj-rec-btn-success"
                    onClick={() => void handleConfirmOnboard()}
                    disabled={confirming}
                  >
                    <Icon name="user-check" size={16} />
                    <span>{confirming ? 'Đang xác nhận...' : 'Xác nhận đã đi làm'}</span>
                  </button>
                )
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
