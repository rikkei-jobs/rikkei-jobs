import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CompanyAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { formatDisplayDate } from '../../../shared/utils/dateFormat';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  formatApplicationDateTime,
  isAbortError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import { OfferStatusBadge } from '../components/ApplicationStatusBadge';
import { DeclineOfferModal } from '../components/DeclineOfferModal';
import { OfferCountdown } from '../components/OfferCountdown';
import type { OfferResponse, OfferStatus } from '../types';
import '../styles/recruitment.css';

export const CandidateOffersPage: React.FC = () => {
  const [offers, setOffers] = useState<readonly OfferResponse[]>([]);
  const [expandedDetailById, setExpandedDetailById] = useState<
    Readonly<Record<number, OfferResponse>>
  >({});
  const [loadingDetailId, setLoadingDetailId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [acceptingOfferId, setAcceptingOfferId] = useState<number | null>(null);
  const [offerToDecline, setOfferToDecline] = useState<OfferResponse | null>(null);
  const [locallyExpiredIds, setLocallyExpiredIds] = useState<ReadonlySet<number>>(() => new Set());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [reloadCount, setReloadCount] = useState(0);
  const [closeRefreshSeq, setCloseRefreshSeq] = useState(0);

  const isMountedRef = useRef(true);
  const acceptingRef = useRef(false);
  const pendingFocusCheckRef = useRef(false);
  const pageSectionRef = useRef<HTMLElement | null>(null);
  const successBannerRef = useRef<HTMLDivElement | null>(null);
  const noticeBannerRef = useRef<HTMLDivElement | null>(null);
  const errorBannerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (actionSuccess && successBannerRef.current) {
      successBannerRef.current.focus();
    }
  }, [actionSuccess]);

  useEffect(() => {
    if (actionNotice && noticeBannerRef.current) {
      noticeBannerRef.current.focus();
    }
  }, [actionNotice]);

  useEffect(() => {
    if (actionError && errorBannerRef.current) {
      errorBannerRef.current.focus();
    }
  }, [actionError]);

  useEffect(() => {
    if (closeRefreshSeq === 0 || !pendingFocusCheckRef.current || offerToDecline !== null) {
      return;
    }
    pendingFocusCheckRef.current = false;
    const active = document.activeElement;
    const isLostFocus =
      !active ||
      active === document.body ||
      active === document.documentElement ||
      ('disabled' in active && Boolean((active as HTMLButtonElement).disabled));
    if (isLostFocus) {
      const target =
        noticeBannerRef.current ??
        errorBannerRef.current ??
        successBannerRef.current ??
        pageSectionRef.current;
      target?.focus();
    }
  }, [closeRefreshSeq, offerToDecline]);

  const handleOfferExpire = useCallback((offerId: number) => {
    setLocallyExpiredIds((prev) => {
      if (prev.has(offerId)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(offerId);
      return next;
    });
  }, []);

  const loadOffers = useCallback(
    async (signal?: AbortSignal, background = false): Promise<readonly OfferResponse[]> => {
      if (!background) {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await recruitmentApi.getMyOffers(signal);
        const list = Array.isArray(data) ? data : [];
        if (!signal?.aborted && isMountedRef.current) {
          setOffers(list);
          setNowMs(Date.now());
        }
        return list;
      } catch (err: unknown) {
        if (signal?.aborted || isAbortError(err)) {
          return [];
        }
        if (isMountedRef.current) {
          setError(mapRecruitmentError(err, 'offer'));
        }
        return [];
      } finally {
        if (!signal?.aborted && isMountedRef.current) {
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await recruitmentApi.getMyOffers(controller.signal);
        if (!controller.signal.aborted && isMountedRef.current) {
          setOffers(Array.isArray(data) ? data : []);
          setNowMs(Date.now());
        }
      } catch (err: unknown) {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        if (isMountedRef.current) {
          setError(mapRecruitmentError(err, 'offer'));
        }
      } finally {
        if (!controller.signal.aborted && isMountedRef.current) {
          setLoading(false);
        }
      }
    };
    void run();
    return () => controller.abort();
  }, [reloadCount]);

  const handleToggleDetail = async (offer: OfferResponse) => {
    if (expandedDetailById[offer.id]) {
      setExpandedDetailById((prev) => {
        const next = { ...prev };
        delete next[offer.id];
        return next;
      });
      return;
    }

    setActionError(null);
    setLoadingDetailId(offer.id);
    try {
      const detail = await recruitmentApi.getMyOfferDetail(offer.id);
      if (isMountedRef.current) {
        setExpandedDetailById((prev) => ({ ...prev, [offer.id]: detail }));
      }
    } catch (err: unknown) {
      if (!isAbortError(err) && isMountedRef.current) {
        setActionError(mapRecruitmentError(err, 'offer'));
      }
    } finally {
      if (isMountedRef.current) {
        setLoadingDetailId(null);
      }
    }
  };

  const handleAccept = async (offer: OfferResponse) => {
    if (acceptingRef.current) {
      return;
    }
    acceptingRef.current = true;
    setAcceptingOfferId(offer.id);
    setActionNotice(null);
    setActionError(null);
    setActionSuccess(null);

    try {
      const updated = await recruitmentApi.acceptMyOffer(offer.id);
      if (!isMountedRef.current) {
        return;
      }
      setActionSuccess(
        `Chúc mừng! Bạn đã nhận Offer vị trí ${updated.position} tại ${updated.companyName}. Kinh nghiệm làm việc mới đã được cập nhật trong Hồ sơ cá nhân.`,
      );
      if (expandedDetailById[updated.id]) {
        setExpandedDetailById((prev) => ({ ...prev, [updated.id]: updated }));
      }
      await loadOffers(undefined, true);
    } catch (err: unknown) {
      if (!isAbortError(err) && isMountedRef.current) {
        setActionError(mapRecruitmentError(err, 'offer'));
        await loadOffers(undefined, true);
      }
    } finally {
      acceptingRef.current = false;
      if (isMountedRef.current) {
        setAcceptingOfferId(null);
      }
    }
  };

  const isOfferExpired = (offer: OfferResponse): boolean => {
    if (offer.status === 'EXPIRED' || locallyExpiredIds.has(offer.id)) {
      return true;
    }
    if (offer.status !== 'SENT') {
      return false;
    }
    const deadlineMs = new Date(offer.responseDeadline).getTime();
    return Number.isFinite(deadlineMs) && deadlineMs <= nowMs;
  };

  const getEffectiveStatus = (offer: OfferResponse): OfferStatus =>
    isOfferExpired(offer) && offer.status === 'SENT' ? 'EXPIRED' : offer.status;

  return (
    <RoleHomeLayout
      roleTitle="Ứng viên"
      roleBadgeClass="rj-role-candidate"
      roleIcon="user"
      description="Quản lý thư mời nhận việc, theo dõi thời hạn phản hồi và xác nhận nhận việc"
      density="airy"
      hideAccountCard
    >
      <section
        ref={pageSectionRef}
        className="rj-stack-lg rj-page"
        aria-labelledby="offers-page-heading"
        tabIndex={-1}
      >
        <PageHeader
          headingLevel={1}
          title="Offer tuyển dụng của tôi"
          subtitle="Xem chi tiết đề nghị nhận việc, theo dõi đếm ngược hạn phản hồi và xác nhận tham gia làm việc."
          actions={
            <div className="rj-row">
              <Link to="/candidate/applications" className="rj-btn rj-btn-secondary">
                <Icon name="file-check" size={16} />
                <span>Đơn ứng tuyển</span>
              </Link>
              <Link to="/candidate/profile" className="rj-btn rj-btn-secondary">
                <Icon name="user" size={16} />
                <span>Hồ sơ &amp; Kinh nghiệm</span>
              </Link>
            </div>
          }
        />

        {actionNotice && (
          <div
            ref={noticeBannerRef}
            className="rj-alert rj-alert-warning"
            role="alert"
            aria-live="assertive"
            tabIndex={-1}
          >
            <Icon name="alert-circle" size={18} />
            <span>{actionNotice}</span>
          </div>
        )}

        {actionSuccess && (
          <div
            ref={successBannerRef}
            className="rj-alert rj-alert-success"
            role="status"
            aria-live="polite"
            tabIndex={-1}
          >
            <Icon name="check-circle" size={18} />
            <div className="rj-stack-2 rj-min-w-0">
              <span>{actionSuccess}</span>
              <div>
                <Link to="/candidate/profile" className="rj-btn rj-btn-secondary rj-btn-sm">
                  <Icon name="briefcase" size={15} />
                  <span>Xem mục Kinh nghiệm làm việc trong Hồ sơ</span>
                </Link>
              </div>
            </div>
          </div>
        )}

        {actionError && (
          <div
            ref={errorBannerRef}
            className="rj-alert rj-alert-danger"
            role="alert"
            aria-live="assertive"
            tabIndex={-1}
          >
            <Icon name="alert-circle" size={18} />
            <span>
              <span className="rj-error-state-prefix">Lỗi:</span> <span>{actionError}</span>
            </span>
          </div>
        )}

        {loading && (
          <div
            className="rj-stack-md"
            role="status"
            aria-live="polite"
            aria-label="Đang tải danh sách Offer của bạn"
          >
            <span className="rj-sr-only">Đang tải danh sách Offer của bạn...</span>
            <div aria-hidden="true">
              <ListSkeleton variant="card" count={2} />
            </div>
          </div>
        )}

        {!loading && error && (
          <ErrorState
            title="Không thể tải danh sách Offer"
            message={error}
            onRetry={() => setReloadCount((count) => count + 1)}
          />
        )}

        {!loading && !error && offers.length === 0 && (
          <EmptyState
            icon="mail"
            title="Bạn chưa nhận được Offer nào"
            description="Khi doanh nghiệp gửi đề nghị nhận việc cho hồ sơ ứng tuyển của bạn, thông tin Offer sẽ hiển thị tại đây."
            action={
              <Link to="/candidate/applications" className="rj-btn rj-btn-primary">
                <span>Xem đơn ứng tuyển</span>
                <Icon name="arrow-right" size={16} />
              </Link>
            }
          />
        )}

        {!loading && !error && offers.length > 0 && (
          <div className="rj-stack-md">
            {offers.map((offer) => {
              const effectiveStatus = getEffectiveStatus(offer);
              const canRespond = effectiveStatus === 'SENT';
              const isAccepting = acceptingOfferId === offer.id;
              const detailItem = expandedDetailById[offer.id];
              const isExpanded = Boolean(detailItem);
              const isLoadingDetail = loadingDetailId === offer.id;

              return (
                <article key={offer.id} className="rj-surface-card rj-stack-md rec-card">
                  <div className="rj-row-between rec-card-header">
                    <div className="rj-row-start rj-flex-1">
                      <CompanyAvatar name={offer.companyName} size="md" />
                      <div className="rj-min-w-0 rj-flex-1">
                        <h2 className="rec-card-title">
                          {offer.position} — {offer.companyName}
                        </h2>
                        <p className="rec-card-company">
                          <Icon name="briefcase" size={16} />
                          <span>
                            Đơn #{offer.applicationId} · {offer.jobTitle}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="rj-row">
                      <OfferStatusBadge status={effectiveStatus} />
                      <OfferCountdown
                        deadlineIso={offer.responseDeadline}
                        status={effectiveStatus}
                        onExpire={() => handleOfferExpire(offer.id)}
                      />
                    </div>
                  </div>

                  <dl className="rj-spec-dl rec-cand-spec-dl">
                    <div className="rj-spec-row">
                      <dt>Vị trí công việc</dt>
                      <dd>{offer.position}</dd>
                    </div>
                    <div className="rj-spec-row">
                      <dt>Mức lương</dt>
                      <dd>{offer.salary}</dd>
                    </div>
                    <div className="rj-spec-row">
                      <dt>Ngày bắt đầu làm việc</dt>
                      <dd className="rj-tabular-nums">{formatDisplayDate(offer.startDate)}</dd>
                    </div>
                    <div className="rj-spec-row">
                      <dt>Địa điểm làm việc</dt>
                      <dd>{offer.workLocation}</dd>
                    </div>
                    <div className="rj-spec-row">
                      <dt>Hạn cuối phản hồi</dt>
                      <dd className="rj-tabular-nums">
                        {formatApplicationDateTime(offer.responseDeadline)}
                      </dd>
                    </div>
                    {offer.respondedAt && (
                      <div className="rj-spec-row">
                        <dt>Thời điểm phản hồi</dt>
                        <dd className="rj-tabular-nums">
                          {formatApplicationDateTime(offer.respondedAt)}
                        </dd>
                      </div>
                    )}
                  </dl>

                  {offer.note && (
                    <div className="rj-alert rj-alert-info" role="note">
                      <Icon name="file-text" size={18} />
                      <div>
                        <strong>Ghi chú từ HR:</strong> {offer.note}
                      </div>
                    </div>
                  )}

                  {offer.status === 'DECLINED' && offer.declineReason && (
                    <div className="rj-alert rj-alert-danger" role="status">
                      <Icon name="alert-circle" size={18} />
                      <div>
                        <strong>Lý do bạn đã từ chối:</strong> {offer.declineReason}
                      </div>
                    </div>
                  )}

                  {offer.status === 'ACCEPTED' && (
                    <div className="rj-alert rj-alert-success" role="status">
                      <Icon name="badge-check" size={18} />
                      <span>
                        Bạn đã chấp nhận Offer này.{' '}
                        {offer.confirmedAt
                          ? `HR đã xác nhận ngày đi làm vào ${formatApplicationDateTime(offer.confirmedAt)}.`
                          : 'Đang chờ HR xác nhận ngày đi làm chính thức.'}
                      </span>
                    </div>
                  )}

                  {isExpanded && detailItem && (
                    <section
                      className="rj-surface-card--inset rj-stack-sm"
                      aria-label={`Chi tiết Offer #${detailItem.id}`}
                    >
                      <strong className="rec-section-heading">
                        Thông tin bổ sung của Offer #{detailItem.id}
                      </strong>
                      <dl className="rj-spec-dl">
                        <div className="rj-spec-row">
                          <dt>Tin tuyển dụng</dt>
                          <dd>{detailItem.jobTitle}</dd>
                        </div>
                        <div className="rj-spec-row">
                          <dt>Ngày gửi Offer</dt>
                          <dd className="rj-tabular-nums">
                            {formatApplicationDateTime(detailItem.createdAt)}
                          </dd>
                        </div>
                        <div className="rj-spec-row">
                          <dt>Cập nhật gần nhất</dt>
                          <dd className="rj-tabular-nums">
                            {formatApplicationDateTime(detailItem.updatedAt)}
                          </dd>
                        </div>
                        {detailItem.confirmedAt && (
                          <div className="rj-spec-row">
                            <dt>Ngày HR xác nhận đi làm</dt>
                            <dd className="rj-tabular-nums">
                              {formatApplicationDateTime(detailItem.confirmedAt)}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </section>
                  )}

                  <div className="rj-row-between rec-card-footer">
                    <div className="rj-row">
                      <button
                        type="button"
                        className="rj-btn rj-btn-primary"
                        disabled={!canRespond || isAccepting}
                        onClick={() => void handleAccept(offer)}
                      >
                        <Icon
                          name={isAccepting ? 'spinner' : 'check'}
                          size={16}
                          className={isAccepting ? 'rj-spin' : undefined}
                        />
                        <span>{isAccepting ? 'Đang xử lý...' : 'Nhận Offer'}</span>
                      </button>

                      <button
                        type="button"
                        className="rj-btn rj-btn-destructive"
                        disabled={!canRespond || isAccepting}
                        onClick={() => setOfferToDecline(offer)}
                      >
                        <Icon name="x" size={16} />
                        <span>Từ chối Offer</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary"
                      aria-expanded={isExpanded}
                      disabled={isLoadingDetail}
                      onClick={() => void handleToggleDetail(offer)}
                    >
                      <Icon
                        name={isLoadingDetail ? 'spinner' : isExpanded ? 'chevron-down' : 'eye'}
                        size={16}
                        className={
                          isLoadingDetail
                            ? 'rj-spin'
                            : isExpanded
                              ? 'rj-chevron is-open'
                              : undefined
                        }
                      />
                      <span>{isExpanded ? 'Thu gọn chi tiết' : 'Xem chi tiết'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <DeclineOfferModal
          offer={offerToDecline}
          onClose={(options) => {
            setOfferToDecline(null);
            if (options?.shouldRefresh) {
              pendingFocusCheckRef.current = true;
              void loadOffers(undefined, true).finally(() => {
                if (isMountedRef.current) {
                  setCloseRefreshSeq((count) => count + 1);
                }
              });
            }
          }}
          onSuccess={(updated) => {
            setOfferToDecline(null);
            setActionNotice(null);
            setActionError(null);
            setActionSuccess(`Bạn đã từ chối Offer vị trí ${updated.position}.`);
            setExpandedDetailById((prev) =>
              prev[updated.id] ? { ...prev, [updated.id]: updated } : prev,
            );
            void loadOffers(undefined, true);
          }}
          onRefreshOffers={() => loadOffers(undefined, true)}
          onUnavailableAfterRefresh={(notice) => {
            setOfferToDecline(null);
            setActionSuccess(null);
            setActionError(null);
            setActionNotice(notice);
          }}
          onResolveFallbackFocus={() =>
            noticeBannerRef.current ??
            errorBannerRef.current ??
            successBannerRef.current ??
            pageSectionRef.current
          }
        />
      </section>
    </RoleHomeLayout>
  );
};

export default CandidateOffersPage;
