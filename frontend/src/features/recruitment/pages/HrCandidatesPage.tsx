import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { UserAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { ApiError } from '../../../shared/api/auth';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  formatApplicationDateTime,
  getContactAccessViaLabel,
  getContactRequestStatusMeta,
  isAbortError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import { handleDialogTabTrap } from '../components/dialogFocusUtils';
import { RequestContactModal } from '../components/RequestContactModal';
import type {
  CandidateContactResponse,
  ContactRequestResponse,
  HrCandidateSummaryResponse,
  PageResponse,
} from '../types';
import '../styles/recruitment.css';

const PAGE_SIZE = 12;

export const HrCandidatesPage: React.FC = () => {
  const searchInputId = useId();
  const detailTitleId = useId();

  const [queryInput, setQueryInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [retryCount, setRetryCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PageResponse<HrCandidateSummaryResponse> | null>(null);

  const [revealedContacts, setRevealedContacts] = useState<
    Readonly<Record<number, CandidateContactResponse>>
  >({});
  const [revealingUserId, setRevealingUserId] = useState<number | null>(null);
  const [contactActionError, setContactActionError] = useState<string | null>(null);
  const [contactSuccess, setContactSuccess] = useState<string | null>(null);

  const [requestTarget, setRequestTarget] = useState<HrCandidateSummaryResponse | null>(null);

  const [detailCandidate, setDetailCandidate] = useState<HrCandidateSummaryResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const detailDrawerRef = useRef<HTMLDivElement | null>(null);
  const detailCloseRef = useRef<HTMLButtonElement | null>(null);

  useScrollLock(detailCandidate !== null || detailLoading);

  useEffect(() => {
    const controller = new AbortController();

    const loadCandidates = async () => {
      try {
        setLoading(true);
        setError(null);
        const result = await recruitmentApi.searchHrCandidates(
          { q: appliedQuery, page, size: PAGE_SIZE },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setData(result);
        }
      } catch (err: unknown) {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setError(mapRecruitmentError(err, 'contact'));
          setData(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadCandidates();
    return () => controller.abort();
  }, [appliedQuery, page, retryCount]);

  useLayoutEffect(() => {
    if (!detailCandidate) {
      return undefined;
    }
    const previousFocus = document.activeElement as HTMLElement | null;
    detailCloseRef.current?.focus();
    return () => {
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, [detailCandidate]);

  useEffect(() => {
    if (!detailCandidate) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setDetailCandidate(null);
        return;
      }
      if (event.key === 'Tab' && detailDrawerRef.current) {
        handleDialogTabTrap(event, detailDrawerRef.current);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [detailCandidate]);

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setPage(1);
    setAppliedQuery(queryInput.trim());
  };

  const handleOpenDetail = async (userId: number) => {
    try {
      setDetailLoading(true);
      setDetailError(null);
      const fresh = await recruitmentApi.getHrCandidateDetail(userId);
      setDetailCandidate(fresh);
    } catch (err: unknown) {
      if (!isAbortError(err)) {
        setDetailError(mapRecruitmentError(err, 'contact'));
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const handleRevealContact = async (userId: number) => {
    try {
      setRevealingUserId(userId);
      setContactActionError(null);
      setContactSuccess(null);
      const contact = await recruitmentApi.revealCandidateContact(userId);
      setRevealedContacts((prev) => ({ ...prev, [userId]: contact }));
      setContactSuccess(
        `Đã mở thông tin liên hệ của ${contact.fullName || `Ứng viên #${userId}`}.`,
      );
    } catch (err: unknown) {
      if (!isAbortError(err)) {
        setContactActionError(mapRecruitmentError(err, 'contact'));
        if (err instanceof ApiError && err.code?.toUpperCase() === 'CONTACT_LOCKED') {
          setRevealedContacts((prev) => {
            if (!(userId in prev)) {
              return prev;
            }
            const next = { ...prev };
            delete next[userId];
            return next;
          });
          setRetryCount((prev) => prev + 1);
        }
      }
    } finally {
      setRevealingUserId(null);
    }
  };

  const handleRequestCreated = useCallback((created: ContactRequestResponse) => {
    setRequestTarget(null);
    setContactActionError(null);
    setContactSuccess(
      `Đã gửi yêu cầu mở liên hệ cho ${created.candidateName || `ứng viên #${created.userId}`}. Yêu cầu đang ở trạng thái PENDING chờ STAFF xét duyệt.`,
    );
    setData((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.userId === created.userId ? { ...item, latestContactRequest: created } : item,
        ),
      };
    });
    setDetailCandidate((prev) =>
      prev && prev.userId === created.userId ? { ...prev, latestContactRequest: created } : prev,
    );
    setRetryCount((prev) => prev + 1);
  }, []);

  const renderContactSection = (candidate: HrCandidateSummaryResponse) => {
    const revealed = revealedContacts[candidate.userId];
    const latestReq = candidate.latestContactRequest;
    const reqMeta = latestReq ? getContactRequestStatusMeta(latestReq.status) : null;
    const isRevealing = revealingUserId === candidate.userId;

    return (
      <div
        className="rj-cand-tile rj-stack-xs"
        data-testid={`candidate-contact-${candidate.userId}`}
      >
        {candidate.canSeeContact ? (
          <>
            <div className="rj-row-between rj-wrap">
              <span className="rj-badge rj-badge-success">
                <Icon name="check-circle" size={14} />
                <span>
                  {candidate.accessVia
                    ? `Đủ điều kiện (${getContactAccessViaLabel(candidate.accessVia)})`
                    : 'Đủ điều kiện xem liên hệ'}
                </span>
              </span>
              <button
                type="button"
                className="rj-btn rj-btn-primary rj-btn-sm"
                disabled={isRevealing}
                onClick={() => void handleRevealContact(candidate.userId)}
              >
                <Icon name="mail" size={15} />
                <span>{isRevealing ? 'Đang tải...' : 'Xem liên hệ'}</span>
              </button>
            </div>

            {revealed ? (
              <div className="rj-alert rj-alert-info">
                <Icon name="mail" size={16} />
                <div className="rj-stack-xs">
                  <div>
                    <strong>Email:</strong> {revealed.email || 'Chưa cập nhật'}
                  </div>
                  <div>
                    <strong>Số điện thoại:</strong> {revealed.phone || 'Chưa cập nhật'}
                  </div>
                  <div className="rj-cand-meta">
                    Ghi nhận lúc {formatApplicationDateTime(revealed.accessedAt)} (
                    {getContactAccessViaLabel(revealed.via)})
                  </div>
                </div>
              </div>
            ) : (
              <p className="rj-cand-meta">
                Bấm &ldquo;Xem liên hệ&rdquo; để lấy email và số điện thoại trực tiếp từ hệ thống.
              </p>
            )}
          </>
        ) : (
          <>
            <div className="rj-row-between rj-wrap">
              <span className="rj-badge rj-badge-neutral">
                <Icon name="lock" size={14} />
                <span>Liên hệ: đã ẩn</span>
              </span>

              {latestReq?.status !== 'PENDING' && (
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary rj-btn-sm"
                  onClick={() => setRequestTarget(candidate)}
                >
                  <Icon name="send" size={15} />
                  <span>Xin mở liên hệ</span>
                </button>
              )}
            </div>

            {latestReq && reqMeta && (
              <div
                className={`rj-alert ${
                  latestReq.status === 'REJECTED' ? 'rj-alert-warning' : 'rj-alert-info'
                }`}
              >
                <Icon name={reqMeta.icon} size={16} />
                <div className="rj-stack-xs">
                  <div>
                    <strong>Trạng thái yêu cầu: {latestReq.status}</strong> ({reqMeta.label}) — JD:{' '}
                    {latestReq.jobTitle}
                  </div>
                  {latestReq.status === 'PENDING' && (
                    <span>Yêu cầu đang chờ cán bộ tuyển dụng (STAFF) xét duyệt.</span>
                  )}
                  {latestReq.status === 'REJECTED' && latestReq.rejectReason && (
                    <span>Lý do từ chối: {latestReq.rejectReason}</span>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  const candidates = data?.items ?? [];

  return (
    <RoleHomeLayout
      roleTitle="Doanh nghiệp (HR)"
      roleBadgeClass="rj-role-hr"
      roleIcon="building"
      description="Tìm kiếm ứng viên công khai, xem năng lực xác thực và gửi yêu cầu mở thông tin liên hệ theo quy tắc UT-03."
    >
      <div className="rj-stack-lg">
        <div className="rj-row-between rj-wrap">
          <div className="rj-stack-xs">
            <h1 className="rj-page-title">Tìm kiếm ứng viên</h1>
            <p className="rec-total-summary">
              {data
                ? `Tìm thấy ${data.totalItems} hồ sơ ứng viên công khai. Thông tin email/SĐT được bảo vệ bởi UT-03.`
                : 'Danh bạ ứng viên công khai đã được kiểm duyệt.'}
            </p>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            disabled={loading}
            onClick={() => setRetryCount((prev) => prev + 1)}
          >
            <Icon name="refresh" size={16} />
            <span>Làm mới</span>
          </button>
        </div>

        <section className="rj-docked-panel rec-filter-card" aria-label="Tìm kiếm ứng viên">
          <div className="rj-docked-panel-body">
            <form onSubmit={handleSearchSubmit} className="rj-row-gap-3 rj-wrap">
              <div className="rj-stack-xs rec-filter-control">
                <label htmlFor={searchInputId} className="rj-field-label">
                  Từ khóa (tên, vị trí, chương trình)
                </label>
                <input
                  id={searchInputId}
                  type="search"
                  className="rj-input"
                  value={queryInput}
                  onChange={(event) => setQueryInput(event.target.value)}
                  placeholder="Nhập tên hoặc kỹ năng định hướng..."
                />
              </div>
              <button type="submit" className="rj-btn rj-btn-primary">
                <Icon name="search" size={16} />
                <span>Tìm kiếm</span>
              </button>
              {appliedQuery && (
                <button
                  type="button"
                  className="rj-btn rj-btn-ghost"
                  onClick={() => {
                    setQueryInput('');
                    setAppliedQuery('');
                    setPage(1);
                  }}
                >
                  <span>Xóa bộ lọc</span>
                </button>
              )}
            </form>
          </div>
        </section>

        {contactSuccess && (
          <div className="rj-alert rj-alert-success" role="status">
            <Icon name="check-circle" size={16} />
            <span>{contactSuccess}</span>
          </div>
        )}

        {contactActionError && (
          <div className="rj-alert rj-alert-error" role="alert">
            <Icon name="alert-circle" size={16} />
            <span>{contactActionError}</span>
          </div>
        )}

        {detailError && (
          <div className="rj-alert rj-alert-error" role="alert">
            <Icon name="alert-circle" size={16} />
            <span>{detailError}</span>
          </div>
        )}

        {loading ? (
          <ListSkeleton variant="card" count={3} label="Đang tải danh sách ứng viên..." />
        ) : error ? (
          <ErrorState
            title="Không thể tải danh sách ứng viên"
            message={error}
            onRetry={() => setRetryCount((prev) => prev + 1)}
          />
        ) : candidates.length === 0 ? (
          <EmptyState
            icon="user-check"
            title="Chưa tìm thấy ứng viên công khai phù hợp"
            description="Thử thay đổi từ khóa tìm kiếm hoặc quay lại sau khi ứng viên hoàn tất duyệt công khai hồ sơ."
          />
        ) : (
          <div className="rj-stack-md">
            {candidates.map((candidate) => (
              <article key={candidate.userId} className="rj-docked-panel">
                <div className="rj-docked-panel-head rj-wrap">
                  <div className="rj-row-gap-3">
                    <UserAvatar
                      name={candidate.fullName}
                      avatarUrl={candidate.avatarUrl}
                      size="md"
                    />
                    <div className="rj-stack-xs">
                      <h2 className="rj-docked-panel-title">{candidate.fullName}</h2>
                      <p className="rj-cmd-sub">
                        {candidate.headline || 'Ứng viên Rikkei Education'}
                        {candidate.program ? ` • ${candidate.program}` : ''}
                        {candidate.classCode ? ` (${candidate.classCode})` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="rj-btn rj-btn-secondary rj-btn-sm"
                    disabled={detailLoading}
                    onClick={() => void handleOpenDetail(candidate.userId)}
                  >
                    <Icon name="file-text" size={15} />
                    <span>Chi tiết ứng viên</span>
                  </button>
                </div>

                <div className="rj-docked-panel-body rj-stack-md">
                  {candidate.summary && <p className="rj-cand-meta">{candidate.summary}</p>}

                  {candidate.verifiedSkills.length > 0 && (
                    <div className="rj-row-gap-2 rj-wrap" aria-label="Kỹ năng đã xác thực">
                      {candidate.verifiedSkills.slice(0, 6).map((skill) => (
                        <span key={skill.skillCode} className="rj-badge rj-badge-brand">
                          <span>
                            {skill.skillCode}
                            {skill.score !== null ? `: ${skill.score}` : ''}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}

                  {renderContactSection(candidate)}
                </div>
              </article>
            ))}
          </div>
        )}

        {data && data.totalPages > 1 && (
          <Pagination
            currentPage={data.page}
            totalPages={data.totalPages}
            totalItems={data.totalItems}
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        )}
      </div>

      <RequestContactModal
        open={requestTarget !== null}
        candidate={requestTarget}
        onClose={() => setRequestTarget(null)}
        onSuccess={handleRequestCreated}
      />

      {detailCandidate &&
        createPortal(
          <div
            className="rj-dialog-backdrop rec-dialog-backdrop"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setDetailCandidate(null);
              }
            }}
          >
            <div
              ref={detailDrawerRef}
              className="rj-dialog rec-dialog rec-drawer-wide"
              role="dialog"
              aria-modal="true"
              aria-labelledby={detailTitleId}
            >
              <div className="rec-dialog-head">
                <div className="rj-row-gap-3">
                  <UserAvatar
                    name={detailCandidate.fullName}
                    avatarUrl={detailCandidate.avatarUrl}
                    size="md"
                  />
                  <div>
                    <h2 id={detailTitleId} className="rec-dialog-title">
                      {detailCandidate.fullName}
                    </h2>
                    <p className="rj-cand-meta">
                      {detailCandidate.headline || 'Hồ sơ ứng viên công khai'}
                    </p>
                  </div>
                </div>
                <button
                  ref={detailCloseRef}
                  type="button"
                  className="rj-btn rj-btn-ghost rj-btn-sm"
                  aria-label="Đóng chi tiết ứng viên"
                  onClick={() => setDetailCandidate(null)}
                >
                  <Icon name="x" size={16} />
                </button>
              </div>

              <div className="rj-stack-md">
                <table className="rj-info-table rj-density-dense">
                  <tbody>
                    <tr>
                      <th>Chương trình</th>
                      <td>{detailCandidate.program || 'Chưa cập nhật'}</td>
                    </tr>
                    <tr>
                      <th>Lớp / Khóa</th>
                      <td>
                        {detailCandidate.classCode || '—'}
                        {detailCandidate.courseName ? ` • ${detailCandidate.courseName}` : ''}
                      </td>
                    </tr>
                    <tr>
                      <th>Giới thiệu</th>
                      <td>{detailCandidate.summary || 'Chưa có mô tả chi tiết.'}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="rj-stack-xs">
                  <strong className="rj-field-label">Kỹ năng đã xác thực</strong>
                  {detailCandidate.verifiedSkills.length === 0 ? (
                    <p className="rj-cand-meta">Chưa có điểm kỹ năng xác thực.</p>
                  ) : (
                    <div className="rj-row-gap-2 rj-wrap">
                      {detailCandidate.verifiedSkills.map((skill) => (
                        <span key={skill.skillCode} className="rj-badge rj-badge-brand">
                          <span>
                            {skill.skillCode}
                            {skill.score !== null ? `: ${skill.score}` : ''}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {renderContactSection(detailCandidate)}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </RoleHomeLayout>
  );
};

export default HrCandidatesPage;
