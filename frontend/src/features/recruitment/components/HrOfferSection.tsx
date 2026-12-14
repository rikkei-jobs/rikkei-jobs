import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../shared/components/Icon';
import { formatDisplayDate } from '../../../shared/utils/dateFormat';
import {
  formatApplicationDateTime,
  isAbortError,
  isRecruitmentConflictError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import type { ApplicationProcessDetailResponse, OfferResponse } from '../types';
import { OfferStatusBadge } from './ApplicationStatusBadge';

export interface HrOfferSectionProps {
  readonly detail: ApplicationProcessDetailResponse;
  readonly canManage: boolean;
  readonly onOpenSendOffer: () => void;
  readonly onOfferUpdated: (offer: OfferResponse) => void;
  readonly onRefreshDetail?: () => Promise<ApplicationProcessDetailResponse>;
  readonly showInlineSuccessFeedback?: boolean;
}

export const HrOfferSection: React.FC<HrOfferSectionProps> = ({
  detail,
  canManage,
  onOpenSendOffer,
  onOfferUpdated,
  onRefreshDetail,
  showInlineSuccessFeedback = true,
}) => {
  const [confirming, setConfirming] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasConflict, setHasConflict] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const confirmingRef = useRef(false);
  const isMountedRef = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  const offer = detail.offer ?? null;

  const handleConfirmOnboard = async () => {
    if (confirmingRef.current || refreshing) {
      return;
    }
    confirmingRef.current = true;
    setConfirming(true);
    setHasConflict(false);
    setFeedbackError(null);
    setFeedbackSuccess(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const updated = await recruitmentApi.confirmOfferOnboard(detail.id, controller.signal);
      if (!isMountedRef.current || controller.signal.aborted) {
        return;
      }
      if (showInlineSuccessFeedback) {
        setFeedbackSuccess('Đã xác nhận ứng viên bắt đầu làm việc thành công.');
      }
      onOfferUpdated(updated);
    } catch (err: unknown) {
      if (!isMountedRef.current || controller.signal.aborted || isAbortError(err)) {
        return;
      }
      if (isRecruitmentConflictError(err)) {
        setHasConflict(true);
      }
      setFeedbackError(mapRecruitmentError(err, 'offer'));
    } finally {
      confirmingRef.current = false;
      if (isMountedRef.current) {
        setConfirming(false);
      }
    }
  };

  const handleRefreshAfterConflict = async () => {
    if (!onRefreshDetail || confirmingRef.current || refreshing) {
      return;
    }
    setRefreshing(true);
    setFeedbackError(null);
    try {
      await onRefreshDetail();
      if (!isMountedRef.current) {
        return;
      }
      setHasConflict(false);
    } catch (err: unknown) {
      if (!isMountedRef.current || isAbortError(err)) {
        return;
      }
      setFeedbackError(mapRecruitmentError(err, 'detail'));
    } finally {
      if (isMountedRef.current) {
        setRefreshing(false);
      }
    }
  };

  return (
    <article className="rj-docked-panel" aria-labelledby="rec-offer-section-heading">
      <div className="rj-docked-panel-head">
        <h2 id="rec-offer-section-heading" className="rj-docked-panel-title">
          Offer &amp; Xác nhận nhận việc
        </h2>
        {offer && <OfferStatusBadge status={offer.status} />}
      </div>

      <div className="rj-docked-panel-body rj-stack-md">
        {feedbackError && (
          <div className="rj-alert rj-alert-danger" role="alert">
            <Icon name="alert-circle" size={18} />
            <div className="rj-stack-2 rj-min-w-0">
              <span>
                <span className="rj-error-state-prefix">Lỗi:</span> <span>{feedbackError}</span>
              </span>
              {hasConflict && onRefreshDetail && (
                <div className="rj-row rec-alert-actions">
                  <button
                    type="button"
                    className="rj-btn rj-btn-secondary rj-btn-sm"
                    onClick={() => void handleRefreshAfterConflict()}
                    disabled={refreshing}
                  >
                    <Icon
                      name={refreshing ? 'spinner' : 'refresh'}
                      size={15}
                      className={refreshing ? 'rj-spin' : undefined}
                    />
                    <span>{refreshing ? 'Đang tải lại...' : 'Tải lại dữ liệu mới nhất'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {feedbackSuccess && (
          <div className="rj-alert rj-alert-success" role="status" aria-live="polite">
            <Icon name="check-circle" size={18} />
            <span>{feedbackSuccess}</span>
          </div>
        )}

        {!offer ? (
          <div className="rj-stack-sm">
            <p className="rj-cmd-sub">Chưa có Offer nào được gửi cho hồ sơ này.</p>
            {canManage && (
              <div className="rj-row">
                <button
                  type="button"
                  className="rj-btn rj-btn-primary"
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
          <div className="rj-stack-md">
            <dl className="rj-spec-dl rec-inspector-dl">
              <div className="rj-spec-row">
                <dt>Vị trí công việc</dt>
                <dd>{offer.position}</dd>
              </div>
              <div className="rj-spec-row">
                <dt>Mức lương đề nghị</dt>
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
              <div className="rj-spec-row">
                <dt>Thời điểm phản hồi</dt>
                <dd className="rj-tabular-nums">
                  {offer.respondedAt
                    ? formatApplicationDateTime(offer.respondedAt)
                    : 'Chưa phản hồi'}
                </dd>
              </div>
              {offer.confirmedAt && (
                <div className="rj-spec-row">
                  <dt>Xác nhận đi làm</dt>
                  <dd className="rj-tabular-nums">
                    {formatApplicationDateTime(offer.confirmedAt)}
                  </dd>
                </div>
              )}
            </dl>

            {offer.note && (
              <div className="rj-alert rj-alert-info" role="note">
                <Icon name="file-text" size={18} />
                <div>
                  <strong>Ghi chú Offer:</strong> {offer.note}
                </div>
              </div>
            )}

            {offer.status === 'DECLINED' && (
              <div className="rj-alert rj-alert-danger" role="status">
                <Icon name="alert-circle" size={18} />
                <div>
                  <strong>Lý do ứng viên từ chối Offer:</strong>{' '}
                  {offer.declineReason || 'Không có lý do chi tiết.'}
                </div>
              </div>
            )}

            {offer.status === 'EXPIRED' && (
              <div className="rj-alert rj-alert-warning" role="status">
                <Icon name="clock" size={18} />
                <span>Offer đã quá hạn phản hồi.</span>
              </div>
            )}

            {offer.status === 'ACCEPTED' && (
              <div className="rj-row">
                {offer.confirmedAt ? (
                  <div className="rj-alert rj-alert-success rj-flex-1" role="status">
                    <Icon name="badge-check" size={18} />
                    <span>
                      Đã xác nhận ứng viên đi làm vào lúc:{' '}
                      <strong className="rj-tabular-nums">
                        {formatApplicationDateTime(offer.confirmedAt)}
                      </strong>
                    </span>
                  </div>
                ) : (
                  canManage &&
                  detail.status === 'HIRED' && (
                    <button
                      type="button"
                      className="rj-btn rj-btn-primary"
                      onClick={() => void handleConfirmOnboard()}
                      disabled={confirming || refreshing}
                    >
                      <Icon
                        name={confirming ? 'spinner' : 'user-check'}
                        size={16}
                        className={confirming ? 'rj-spin' : undefined}
                      />
                      <span>{confirming ? 'Đang xác nhận...' : 'Xác nhận đã đi làm'}</span>
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
};
