import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { acceptMyOffer, getMyOfferDetail, getMyOffers } from '../api/recruitmentApi';
import { OfferStatusBadge } from '../components/ApplicationStatusBadge';
import { DeclineOfferModal } from '../components/DeclineOfferModal';
import { OfferCountdown } from '../components/OfferCountdown';
import '../styles/recruitment.css';
import type { OfferInfo } from '../types';

export const CandidateOffersPage: React.FC = () => {
  const [offers, setOffers] = useState<readonly OfferInfo[]>([]);
  const [selectedOffer, setSelectedOffer] = useState<OfferInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [acceptingOfferId, setAcceptingOfferId] = useState<number | null>(null);
  const [offerToDecline, setOfferToDecline] = useState<OfferInfo | null>(null);
  const [locallyExpiredIds, setLocallyExpiredIds] = useState<ReadonlySet<number>>(new Set());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadOffers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getMyOffers();
      setOffers(data);
      setNowMs(Date.now());
    } catch (err: unknown) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể tải danh sách Offer của bạn.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getMyOffers(controller.signal)
      .then((data) => {
        setOffers(data);
        setNowMs(Date.now());
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Không thể tải danh sách Offer của bạn.',
        );
        setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const handleViewDetail = async (offerId: number) => {
    setActionError(null);
    try {
      const detail = await getMyOfferDetail(offerId);
      setSelectedOffer(detail);
    } catch (err: unknown) {
      setActionError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể tải chi tiết Offer.',
      );
    }
  };

  const handleAccept = async (offer: OfferInfo) => {
    setAcceptingOfferId(offer.id);
    setActionError(null);
    setActionSuccess(null);
    try {
      const updated = await acceptMyOffer(offer.id);
      setActionSuccess(
        `Chúc mừng! Bạn đã nhận Offer vị trí ${updated.position} tại ${updated.companyName}. Kinh nghiệm làm việc mới đã được cập nhật trong Hồ sơ cá nhân.`,
      );
      if (selectedOffer?.id === updated.id) {
        setSelectedOffer(updated);
      }
      await loadOffers();
    } catch (err: unknown) {
      setActionError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể xác nhận nhận Offer.',
      );
      await loadOffers();
    } finally {
      setAcceptingOfferId(null);
    }
  };

  const isOfferExpired = (offer: OfferInfo): boolean => {
    if (offer.status === 'EXPIRED' || locallyExpiredIds.has(offer.id)) {
      return true;
    }
    const deadlineMs = new Date(offer.responseDeadline).getTime();
    return Number.isFinite(deadlineMs) && deadlineMs <= nowMs;
  };

  return (
    <RoleHomeLayout
      roleTitle="Ứng viên"
      roleBadgeClass="rj-role-candidate"
      roleIcon="user"
      description="Quản lý thư mời nhận việc (Offer), theo dõi thời hạn phản hồi và xác nhận nhận việc"
      density="airy"
      hideAccountCard
    >
      <div className="rj-rec-page">
        <div className="rj-rec-top-bar">
          <div className="rj-rec-header">
            <h1 className="rj-rec-title">Offer tuyển dụng của tôi (UT-07)</h1>
            <p className="rj-rec-subtitle">
              Xem chi tiết đề nghị nhận việc, theo dõi đếm ngược hạn phản hồi và xác nhận tham gia
              làm việc.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link to="/candidate/applications" className="rj-rec-btn rj-rec-btn-secondary">
              <Icon name="file-check" size={16} />
              <span>Đơn ứng tuyển</span>
            </Link>
            <Link to="/candidate/skills" className="rj-rec-btn rj-rec-btn-secondary">
              <Icon name="user" size={16} />
              <span>Hồ sơ &amp; Kinh nghiệm</span>
            </Link>
          </div>
        </div>

        {actionSuccess && (
          <div className="rj-rec-banner rj-rec-banner-success" role="status">
            <Icon name="check-circle" size={18} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span>{actionSuccess}</span>
              <div>
                <Link to="/candidate/skills" className="rj-rec-btn rj-rec-btn-secondary">
                  Xem mục Kinh nghiệm làm việc trong Hồ sơ
                </Link>
              </div>
            </div>
          </div>
        )}

        {actionError && (
          <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
            <Icon name="alert-circle" size={18} />
            <span>{actionError}</span>
          </div>
        )}

        {loading && (
          <div className="rj-rec-banner rj-rec-banner-info" role="status">
            <Icon name="spinner" size={18} />
            <span>Đang tải danh sách Offer của bạn...</span>
          </div>
        )}

        {error && (
          <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
            <Icon name="alert-circle" size={18} />
            <span>{error}</span>
          </div>
        )}

        {!loading && !error && offers.length === 0 && (
          <div className="rj-rec-card">
            <div className="rj-rec-banner rj-rec-banner-info">
              <Icon name="mail" size={18} />
              <span>Bạn chưa nhận được Offer nào từ nhà tuyển dụng.</span>
            </div>
          </div>
        )}

        {!loading && !error && offers.length > 0 && (
          <div className="rj-rec-offer-list">
            {offers.map((offer) => {
              const expired = isOfferExpired(offer);
              const canRespond = offer.status === 'SENT' && !expired;
              const isAccepting = acceptingOfferId === offer.id;

              return (
                <article key={offer.id} className="rj-rec-offer-card">
                  <div className="rj-rec-card-head" style={{ marginBottom: 0 }}>
                    <div>
                      <h2 className="rj-rec-card-title" style={{ fontSize: '1.125rem' }}>
                        {offer.position} — {offer.companyName}
                      </h2>
                      <p className="rj-rec-subtitle">
                        Đơn #{offer.applicationId} &bull; JD: {offer.jobTitle}
                      </p>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <OfferStatusBadge
                        status={expired && offer.status === 'SENT' ? 'EXPIRED' : offer.status}
                      />
                      <OfferCountdown
                        deadlineIso={offer.responseDeadline}
                        status={offer.status}
                        onExpired={() => {
                          setLocallyExpiredIds((prev) => new Set(prev).add(offer.id));
                        }}
                      />
                    </div>
                  </div>

                  <dl className="rj-rec-dl">
                    <div className="rj-rec-dl-item">
                      <dt>Vị trí công việc</dt>
                      <dd>{offer.position}</dd>
                    </div>
                    <div className="rj-rec-dl-item">
                      <dt>Mức lương</dt>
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
                  </dl>

                  {offer.note && (
                    <div className="rj-rec-banner rj-rec-banner-info">
                      <Icon name="file-check" size={18} />
                      <div>
                        <strong>Ghi chú từ HR:</strong> {offer.note}
                      </div>
                    </div>
                  )}

                  {offer.status === 'DECLINED' && offer.declineReason && (
                    <div className="rj-rec-banner rj-rec-banner-danger">
                      <Icon name="alert-circle" size={18} />
                      <div>
                        <strong>Lý do bạn đã từ chối:</strong> {offer.declineReason}
                      </div>
                    </div>
                  )}

                  {offer.status === 'ACCEPTED' && (
                    <div className="rj-rec-banner rj-rec-banner-success">
                      <Icon name="badge-check" size={18} />
                      <span>
                        Bạn đã chấp nhận Offer này.{' '}
                        {offer.confirmedAt
                          ? `HR đã xác nhận ngày đi làm vào ${new Date(offer.confirmedAt).toLocaleString('vi-VN')}.`
                          : 'Đang chờ HR xác nhận ngày đi làm chính thức.'}
                      </span>
                    </div>
                  )}

                  <div className="rj-rec-offer-actions">
                    <button
                      type="button"
                      className="rj-rec-btn rj-rec-btn-success"
                      disabled={!canRespond || isAccepting}
                      onClick={() => void handleAccept(offer)}
                    >
                      <Icon name="check" size={16} />
                      <span>{isAccepting ? 'Đang xử lý...' : 'Nhận Offer'}</span>
                    </button>

                    <button
                      type="button"
                      className="rj-rec-btn rj-rec-btn-danger"
                      disabled={!canRespond || isAccepting}
                      onClick={() => setOfferToDecline(offer)}
                    >
                      <Icon name="x" size={16} />
                      <span>Từ chối Offer</span>
                    </button>

                    <button
                      type="button"
                      className="rj-rec-btn rj-rec-btn-secondary"
                      onClick={() => void handleViewDetail(offer.id)}
                    >
                      <Icon name="eye" size={16} />
                      <span>Xem chi tiết Offer</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {selectedOffer && (
          <div className="rj-rec-modal-backdrop" role="presentation">
            <div
              className="rj-rec-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="offer-detail-modal-title"
            >
              <div className="rj-rec-modal-header">
                <h3 id="offer-detail-modal-title" className="rj-rec-modal-title">
                  Chi tiết Offer #{selectedOffer.id}
                </h3>
                <button
                  type="button"
                  className="rj-rec-btn rj-rec-btn-secondary"
                  aria-label="Đóng"
                  onClick={() => setSelectedOffer(null)}
                >
                  <Icon name="x" size={16} />
                </button>
              </div>
              <dl className="rj-rec-dl">
                <div className="rj-rec-dl-item">
                  <dt>Công ty</dt>
                  <dd>{selectedOffer.companyName}</dd>
                </div>
                <div className="rj-rec-dl-item">
                  <dt>Vị trí</dt>
                  <dd>{selectedOffer.position}</dd>
                </div>
                <div className="rj-rec-dl-item">
                  <dt>Mức lương</dt>
                  <dd>{selectedOffer.salary}</dd>
                </div>
                <div className="rj-rec-dl-item">
                  <dt>Địa điểm</dt>
                  <dd>{selectedOffer.workLocation}</dd>
                </div>
                <div className="rj-rec-dl-item">
                  <dt>Ngày bắt đầu</dt>
                  <dd className="rj-rec-tabular">
                    {new Date(selectedOffer.startDate).toLocaleDateString('vi-VN')}
                  </dd>
                </div>
                <div className="rj-rec-dl-item">
                  <dt>Trạng thái</dt>
                  <dd>{selectedOffer.status}</dd>
                </div>
              </dl>
              {selectedOffer.note && (
                <p className="rj-rec-subtitle">
                  <strong>Ghi chú:</strong> {selectedOffer.note}
                </p>
              )}
              <div className="rj-rec-modal-footer">
                <button
                  type="button"
                  className="rj-rec-btn rj-rec-btn-primary"
                  onClick={() => setSelectedOffer(null)}
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        )}

        <DeclineOfferModal
          offer={offerToDecline}
          onClose={() => setOfferToDecline(null)}
          onSuccess={(updated) => {
            setOfferToDecline(null);
            setActionSuccess(`Bạn đã từ chối Offer vị trí ${updated.position}.`);
            void loadOffers();
          }}
        />
      </div>
    </RoleHomeLayout>
  );
};

export default CandidateOffersPage;
