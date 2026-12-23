import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { UserAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { Pagination } from '../../../shared/components/Pagination';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { isAbortError, mapRecruitmentError, recruitmentApi } from '../api/recruitmentApi';
import { CandidateContactPanel } from '../components/CandidateContactPanel';
import { handleDialogTabTrap } from '../components/dialogFocusUtils';
import type { ContactRequestResponse, HrCandidateSummaryResponse, PageResponse } from '../types';
import '../styles/recruitment.css';

const PAGE_SIZE = 12;

export const HrCandidatesPage: React.FC = () => {
  const searchInputId = useId();
  const detailTitleId = useId();

  const [queryInput, setQueryInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [retryCount, setRetryCount] = useState(0);

  const currentQueryKey = `${appliedQuery}::${page}::${retryCount}`;
  const [loadedKey, setLoadedKey] = useState('');
  const [errorState, setErrorState] = useState<{
    readonly key: string;
    readonly message: string;
  } | null>(null);
  const [data, setData] = useState<PageResponse<HrCandidateSummaryResponse> | null>(null);

  const [contactSuccess, setContactSuccess] = useState<string | null>(null);
  const [detailCandidate, setDetailCandidate] = useState<HrCandidateSummaryResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const detailDrawerRef = useRef<HTMLDivElement | null>(null);
  const detailCloseRef = useRef<HTMLButtonElement | null>(null);

  const loading = loadedKey !== currentQueryKey && errorState?.key !== currentQueryKey;
  const loadError = errorState?.key === currentQueryKey ? errorState.message : null;

  useScrollLock(detailCandidate !== null || detailLoading);

  useEffect(() => {
    const controller = new AbortController();

    recruitmentApi
      .searchHrCandidates({ q: appliedQuery, page, size: PAGE_SIZE }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
          setErrorState(null);
          setLoadedKey(currentQueryKey);
        }
      })
      .catch((err: unknown) => {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setData(null);
          setErrorState({
            key: currentQueryKey,
            message: mapRecruitmentError(err, 'contact'),
          });
        }
      });

    return () => controller.abort();
  }, [appliedQuery, page, currentQueryKey]);

  useLayoutEffect(() => {
    if (!detailCandidate) {
      return undefined;
    }
    const previousFocus = document.activeElement as HTMLElement | null;
    detailCloseRef.current?.focus();
    return () => {
      if (previousFocus && previousFocus.isConnected && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, [detailCandidate]);

  useEffect(() => {
    if (!detailCandidate) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs[dialogs.length - 1] !== detailDrawerRef.current) {
        return;
      }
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

  const handleRequestSubmitted = useCallback((created: ContactRequestResponse) => {
    setContactSuccess(
      `Đã gửi yêu cầu mở liên hệ cho ${created.candidateName || `ứng viên #${created.userId}`}. Yêu cầu đang ở trạng thái chờ duyệt.`,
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
  }, []);

  const handleContactLocked = useCallback((userId: number) => {
    setData((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.userId === userId ? { ...item, canSeeContact: false, accessVia: null } : item,
        ),
      };
    });
    setDetailCandidate((prev) =>
      prev && prev.userId === userId ? { ...prev, canSeeContact: false, accessVia: null } : prev,
    );
  }, []);

  const candidates = data?.items ?? [];

  return (
    <section className="rj-page rj-stack-lg" aria-label="Tìm kiếm ứng viên">
      <PageHeader
        headingLevel={1}
        kicker="Doanh nghiệp (HR)"
        title="Tìm kiếm ứng viên"
        subtitle={
          data
            ? `Tìm thấy ${data.totalItems} hồ sơ ứng viên công khai. Thông tin email và số điện thoại được bảo vệ theo quy chuẩn riêng tư.`
            : 'Danh bạ ứng viên công khai đã được kiểm duyệt.'
        }
        actions={
          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            disabled={loading}
            onClick={() => setRetryCount((prev) => prev + 1)}
          >
            <Icon name="refresh" size={16} />
            <span>Làm mới</span>
          </button>
        }
      />

      <section className="rj-surface-card rec-filter-card" aria-label="Tìm kiếm ứng viên">
        <form
          onSubmit={handleSearchSubmit}
          className="rj-row"
          style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}
        >
          <div className="rj-form-group rec-filter-control">
            <label htmlFor={searchInputId} className="rj-label">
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
          <div className="rj-row">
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
          </div>
        </form>
      </section>

      {contactSuccess && (
        <div className="rj-alert rj-alert-success" role="status" aria-live="polite">
          <Icon name="check-circle" size={16} />
          <span>{contactSuccess}</span>
        </div>
      )}

      {detailError && (
        <div className="rj-alert rj-alert-danger" role="alert">
          <Icon name="alert-circle" size={16} />
          <span>{detailError}</span>
        </div>
      )}

      {loading ? (
        <ListSkeleton variant="card" count={3} label="Đang tải danh sách ứng viên..." />
      ) : loadError ? (
        <ErrorState
          headingLevel={2}
          title="Không thể tải danh sách ứng viên"
          message={loadError}
          onRetry={() => setRetryCount((prev) => prev + 1)}
        />
      ) : candidates.length === 0 ? (
        <EmptyState
          headingLevel={2}
          icon="user-check"
          title="Chưa tìm thấy ứng viên công khai phù hợp"
          description="Thử thay đổi từ khóa tìm kiếm hoặc quay lại sau khi ứng viên hoàn tất duyệt công khai hồ sơ."
        />
      ) : (
        <div className="rj-stack-md">
          {candidates.map((candidate) => (
            <article key={candidate.userId} className="rj-docked-panel">
              <div className="rj-docked-panel-head" style={{ flexWrap: 'wrap' }}>
                <div className="rj-row-start">
                  <UserAvatar name={candidate.fullName} avatarUrl={candidate.avatarUrl} size="md" />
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
                  <div
                    className="rj-row"
                    style={{ flexWrap: 'wrap', gap: 'var(--rj-space-2)' }}
                    aria-label="Kỹ năng đã xác thực"
                  >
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

                <CandidateContactPanel
                  userId={candidate.userId}
                  fullName={candidate.fullName}
                  canSeeContact={candidate.canSeeContact}
                  accessVia={candidate.accessVia}
                  latestContactRequest={candidate.latestContactRequest}
                  onRequestSubmitted={handleRequestSubmitted}
                  onContactLocked={handleContactLocked}
                />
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
              <div className="rj-dialog-header">
                <div className="rj-row-start">
                  <UserAvatar
                    name={detailCandidate.fullName}
                    avatarUrl={detailCandidate.avatarUrl}
                    size="md"
                  />
                  <div className="rj-dialog-header-main">
                    <h2 id={detailTitleId} className="rj-dialog-title">
                      {detailCandidate.fullName}
                    </h2>
                    <p className="rj-dialog-subtitle">
                      {detailCandidate.headline || 'Hồ sơ ứng viên công khai'}
                    </p>
                  </div>
                </div>
                <button
                  ref={detailCloseRef}
                  type="button"
                  className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
                  aria-label="Đóng chi tiết ứng viên"
                  onClick={() => setDetailCandidate(null)}
                >
                  <Icon name="x" size={16} />
                </button>
              </div>

              <div className="rj-dialog-body rj-stack-md">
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
                  <strong className="rj-label">Kỹ năng đã xác thực</strong>
                  {detailCandidate.verifiedSkills.length === 0 ? (
                    <p className="rj-cand-meta">Chưa có điểm kỹ năng xác thực.</p>
                  ) : (
                    <div className="rj-row" style={{ flexWrap: 'wrap', gap: 'var(--rj-space-2)' }}>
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

                <CandidateContactPanel
                  userId={detailCandidate.userId}
                  fullName={detailCandidate.fullName}
                  canSeeContact={detailCandidate.canSeeContact}
                  accessVia={detailCandidate.accessVia}
                  latestContactRequest={detailCandidate.latestContactRequest}
                  onRequestSubmitted={handleRequestSubmitted}
                  onContactLocked={handleContactLocked}
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
};

export default HrCandidatesPage;
