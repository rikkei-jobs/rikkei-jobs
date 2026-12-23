import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import { UserAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { MatchScoreBadge } from '../../../shared/components/MatchScoreBadge';
import { Pagination } from '../../../shared/components/Pagination';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import type { JobMatchSkillItem } from '../../../shared/api/jobMatch';
import { handleDialogTabTrap } from '../../../shared/utils/dialogFocusUtils';
import { fetchJobDetail, fetchSkillCatalog } from '../api/hrJobsApi';
import {
  fetchJobCandidates,
  fetchJobShortlist,
  inviteCandidateToJob,
  mapJobCandidateError,
  removeCandidateFromShortlist,
  shortlistCandidate,
  type JobInvitationStatus,
  type ShortlistCandidateItem,
  type SourcedCandidateItem,
} from '../../recruitment/api/jobCandidatesApi';
import { formatApplicationDateTime } from '../../recruitment/api/recruitmentApi';
import { CandidateContactPanel } from '../../recruitment/components/CandidateContactPanel';
import type { ContactAccessVia, ContactRequestResponse } from '../../recruitment/types';
import { JobStatusBadge } from '../components/JobStatusBadge';
import {
  getEffectiveJobStatus,
  type HrJobDetail,
  type SkillCatalogItem,
} from '../types/hrJob.types';

const PAGE_SIZE = 12;
const MAX_INVITE_MESSAGE_LENGTH = 1000;

type ActiveTab = 'candidates' | 'shortlist';

interface CandidateCardData {
  readonly userId: number;
  readonly fullName: string;
  readonly classCode: string | null;
  readonly courseName: string | null;
  readonly headline: string | null;
  readonly avatarUrl: string | null;
  readonly matchScore: number;
  readonly belowMinimum: boolean;
  readonly met: readonly JobMatchSkillItem[];
  readonly missing: readonly JobMatchSkillItem[];
  readonly shortlisted: boolean;
  readonly invitationStatus: JobInvitationStatus | null;
  readonly canSeeContact?: boolean;
  readonly accessVia?: ContactAccessVia | null;
  readonly latestContactRequest?: ContactRequestResponse | null;
  readonly note?: string | null;
  readonly shortlistedAt?: string | null;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function hasControlChars(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127) {
      return true;
    }
  }
  return false;
}

function toShortlistCardData(item: ShortlistCandidateItem): CandidateCardData {
  return {
    userId: item.userId,
    fullName: item.fullName,
    classCode: item.classCode,
    courseName: item.courseName,
    headline: item.headline,
    avatarUrl: item.avatarUrl,
    matchScore: item.matchScore,
    belowMinimum: item.belowMinimum,
    met: item.met,
    missing: item.missing,
    shortlisted: true,
    invitationStatus: item.invitationStatus,
    canSeeContact: Boolean(item.canSeeContact),
    accessVia: item.accessVia ?? null,
    latestContactRequest: item.latestContactRequest ?? null,
    note: item.note,
    shortlistedAt: item.shortlistedAt,
  };
}

function renderInvitationBadge(status: JobInvitationStatus): React.ReactNode {
  if (status === 'APPLIED') {
    return <span className="rj-badge rj-badge-success">Đã ứng tuyển</span>;
  }
  if (status === 'DECLINED') {
    return <span className="rj-badge rj-badge-neutral">Đã từ chối</span>;
  }
  return <span className="rj-badge rj-badge-info">Đã mời</span>;
}

export const HrJobCandidateSearchPage: React.FC = () => {
  const { jobId: rawJobId } = useParams<{ jobId: string }>();
  const parsedJobId = rawJobId ? Number(rawJobId) : Number.NaN;
  const isValidJobId = Number.isInteger(parsedJobId) && parsedJobId > 0;

  const [activeTab, setActiveTab] = useState<ActiveTab>('candidates');
  const [minScoreInput, setMinScoreInput] = useState<string>('');
  const [appliedMinScore, setAppliedMinScore] = useState<number | undefined>(undefined);
  const [selectedSkillIds, setSelectedSkillIds] = useState<readonly number[]>([]);
  const [appliedSkillIds, setAppliedSkillIds] = useState<readonly number[]>([]);
  const [page, setPage] = useState<number>(1);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  const [jobDetail, setJobDetail] = useState<HrJobDetail | null>(null);
  const [skillsCatalog, setSkillsCatalog] = useState<readonly SkillCatalogItem[]>([]);
  const [candidates, setCandidates] = useState<readonly SourcedCandidateItem[]>([]);
  const [shortlistItems, setShortlistItems] = useState<readonly ShortlistCandidateItem[]>([]);
  const [totalItems, setTotalItems] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);

  const [loadedMetaJobId, setLoadedMetaJobId] = useState<number | null>(null);
  const [metaErrorState, setMetaErrorState] = useState<{
    readonly jobId: number;
    readonly message: string;
  } | null>(null);

  const currentCandidatesKey = isValidJobId
    ? `${parsedJobId}::${appliedMinScore ?? 'none'}::${appliedSkillIds.join(',')}::${page}::${reloadNonce}`
    : '';
  const [loadedCandidatesKey, setLoadedCandidatesKey] = useState<string>('');
  const [candidatesErrorState, setCandidatesErrorState] = useState<{
    readonly key: string;
    readonly message: string;
  } | null>(null);

  const currentShortlistKey = isValidJobId ? `${parsedJobId}::${reloadNonce}` : '';
  const [loadedShortlistKey, setLoadedShortlistKey] = useState<string>('');
  const [shortlistErrorState, setShortlistErrorState] = useState<{
    readonly key: string;
    readonly message: string;
  } | null>(null);

  const [shortlistBusyIds, setShortlistBusyIds] = useState<ReadonlySet<number>>(() => new Set());
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [invitingCandidate, setInvitingCandidate] = useState<CandidateCardData | null>(null);
  const [inviteMessage, setInviteMessage] = useState<string>('');
  const [inviteFieldError, setInviteFieldError] = useState<string | null>(null);
  const [inviteSubmitError, setInviteSubmitError] = useState<string | null>(null);
  const [isSendingInvite, setIsSendingInvite] = useState<boolean>(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inviteTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const restoreFocusRef = useRef<HTMLButtonElement | null>(null);

  useScrollLock(Boolean(invitingCandidate));

  const metaLoading =
    isValidJobId && loadedMetaJobId !== parsedJobId && metaErrorState?.jobId !== parsedJobId;
  const metaError = metaErrorState?.jobId === parsedJobId ? metaErrorState.message : null;

  const candidatesLoading =
    isValidJobId &&
    loadedCandidatesKey !== currentCandidatesKey &&
    candidatesErrorState?.key !== currentCandidatesKey;
  const candidatesError =
    candidatesErrorState?.key === currentCandidatesKey ? candidatesErrorState.message : null;

  const shortlistLoading =
    isValidJobId &&
    loadedShortlistKey !== currentShortlistKey &&
    shortlistErrorState?.key !== currentShortlistKey;
  const shortlistError =
    shortlistErrorState?.key === currentShortlistKey ? shortlistErrorState.message : null;

  useEffect(() => {
    if (!isValidJobId) {
      return;
    }
    const controller = new AbortController();

    Promise.all([
      fetchJobDetail(parsedJobId, controller.signal),
      fetchSkillCatalog(controller.signal),
    ])
      .then(([detail, catalog]) => {
        setJobDetail(detail);
        setSkillsCatalog(Array.isArray(catalog) ? catalog : []);
        setMetaErrorState(null);
        setLoadedMetaJobId(parsedJobId);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        setMetaErrorState({
          jobId: parsedJobId,
          message: mapJobCandidateError(error, 'Không thể tải thông tin tin tuyển dụng.'),
        });
      });

    return () => {
      controller.abort();
    };
  }, [isValidJobId, parsedJobId, reloadNonce]);

  useEffect(() => {
    if (!isValidJobId) {
      return;
    }
    const controller = new AbortController();

    fetchJobCandidates(
      parsedJobId,
      {
        minScore: appliedMinScore,
        skillIds: appliedSkillIds,
        page,
        size: PAGE_SIZE,
      },
      controller.signal,
    )
      .then((res) => {
        setCandidates(res.items);
        setTotalItems(res.totalItems);
        setTotalPages(Math.max(1, res.totalPages));
        setCandidatesErrorState(null);
        setLoadedCandidatesKey(currentCandidatesKey);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        setCandidatesErrorState({
          key: currentCandidatesKey,
          message: mapJobCandidateError(error, 'Không thể tải danh sách ứng viên phù hợp.'),
        });
      });

    return () => {
      controller.abort();
    };
  }, [isValidJobId, parsedJobId, appliedMinScore, appliedSkillIds, page, currentCandidatesKey]);

  useEffect(() => {
    if (!isValidJobId) {
      return;
    }
    const controller = new AbortController();

    fetchJobShortlist(parsedJobId, controller.signal)
      .then((items) => {
        setShortlistItems(items);
        setShortlistErrorState(null);
        setLoadedShortlistKey(currentShortlistKey);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        setShortlistErrorState({
          key: currentShortlistKey,
          message: mapJobCandidateError(error, 'Không thể tải danh sách quan tâm.'),
        });
      });

    return () => {
      controller.abort();
    };
  }, [isValidJobId, parsedJobId, currentShortlistKey]);

  useEffect(() => {
    if (!invitingCandidate) {
      return;
    }
    const timer = window.setTimeout(() => {
      inviteTextareaRef.current?.focus();
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [invitingCandidate]);

  const dismissInviteDialog = useCallback(() => {
    setInvitingCandidate(null);
    setInviteMessage('');
    setInviteFieldError(null);
    setInviteSubmitError(null);
    const trigger = restoreFocusRef.current;
    restoreFocusRef.current = null;
    if (trigger && trigger.isConnected) {
      window.setTimeout(() => {
        trigger.focus();
      }, 0);
    }
  }, []);

  const orderedSkillOptions = useMemo(() => {
    const jobSkillIds = new Set(
      (jobDetail?.skills ?? [])
        .map((skill) => skill.skillId)
        .filter((id): id is number => typeof id === 'number'),
    );
    const sorted = [...skillsCatalog].sort((a, b) => {
      const aRequired = jobSkillIds.has(a.id) ? 0 : 1;
      const bRequired = jobSkillIds.has(b.id) ? 0 : 1;
      if (aRequired !== bRequired) {
        return aRequired - bRequired;
      }
      return a.name.localeCompare(b.name, 'vi');
    });
    return sorted.map((skill) => ({
      ...skill,
      inJob: jobSkillIds.has(skill.id),
    }));
  }, [jobDetail?.skills, skillsCatalog]);

  const effectiveJobStatus = jobDetail ? getEffectiveJobStatus(jobDetail) : null;
  const canInviteForJob = effectiveJobStatus === null || effectiveJobStatus === 'APPROVED';
  const hasActiveFilter = appliedMinScore !== undefined || appliedSkillIds.length > 0;

  const handleToggleSkillFilter = (skillId: number) => {
    setSelectedSkillIds((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId],
    );
  };

  const minScoreTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(minScoreTimerRef.current), []);

  const parseMinScore = (value: string): number | undefined => {
    const trimmed = value.trim();
    const parsed = trimmed === '' ? Number.NaN : Number(trimmed);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(100, Math.round(parsed))) : undefined;
  };

  // NT-16: typing applies the score 300 ms after the last key, never per keystroke.
  const handleMinScoreChange = (value: string) => {
    setMinScoreInput(value);
    window.clearTimeout(minScoreTimerRef.current);
    minScoreTimerRef.current = window.setTimeout(() => {
      setAppliedMinScore(parseMinScore(value));
      setPage(1);
    }, 300);
  };

  const handleApplyFilters = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    window.clearTimeout(minScoreTimerRef.current);
    setAppliedMinScore(parseMinScore(minScoreInput));
    setAppliedSkillIds(selectedSkillIds);
    setPage(1);
    setActionError(null);
  };

  const handleResetFilters = () => {
    window.clearTimeout(minScoreTimerRef.current);
    setMinScoreInput('');
    setSelectedSkillIds([]);
    setAppliedMinScore(undefined);
    setAppliedSkillIds([]);
    setPage(1);
    setActionError(null);
  };

  const handleToggleShortlist = async (candidate: CandidateCardData) => {
    if (!isValidJobId || shortlistBusyIds.has(candidate.userId)) {
      return;
    }

    setActionError(null);
    setActionNotice(null);
    setShortlistBusyIds((prev) => new Set(prev).add(candidate.userId));

    try {
      if (candidate.shortlisted) {
        await removeCandidateFromShortlist(parsedJobId, candidate.userId);
        setCandidates((prev) =>
          prev.map((item) =>
            item.userId === candidate.userId ? { ...item, shortlisted: false } : item,
          ),
        );
        setShortlistItems((prev) => prev.filter((item) => item.userId !== candidate.userId));
        setActionNotice(`Đã bỏ "${candidate.fullName}" khỏi danh sách quan tâm.`);
      } else {
        const saved = await shortlistCandidate(parsedJobId, candidate.userId);
        setCandidates((prev) =>
          prev.map((item) =>
            item.userId === candidate.userId ? { ...item, shortlisted: true } : item,
          ),
        );
        setShortlistItems((prev) => {
          const exists = prev.some((item) => item.userId === candidate.userId);
          if (exists) {
            return prev;
          }
          const nextEntry: ShortlistCandidateItem = {
            userId: candidate.userId,
            fullName: candidate.fullName,
            classCode: candidate.classCode,
            courseName: candidate.courseName,
            headline: candidate.headline,
            avatarUrl: candidate.avatarUrl,
            matchScore: candidate.matchScore,
            belowMinimum: candidate.belowMinimum,
            met: candidate.met,
            missing: candidate.missing,
            note: saved.note,
            shortlistedAt: saved.createdAt,
            invitationStatus: candidate.invitationStatus,
            canSeeContact: Boolean(candidate.canSeeContact),
            accessVia: candidate.accessVia ?? null,
            latestContactRequest: candidate.latestContactRequest ?? null,
          };
          return [nextEntry, ...prev];
        });
        setActionNotice(`Đã lưu "${candidate.fullName}" vào danh sách quan tâm.`);
      }
    } catch (error: unknown) {
      setActionError(
        mapJobCandidateError(error, 'Không thể cập nhật trạng thái quan tâm ứng viên.'),
      );
    } finally {
      setShortlistBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(candidate.userId);
        return next;
      });
    }
  };

  const handleOpenInviteDialog = (
    candidate: CandidateCardData,
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    restoreFocusRef.current = event.currentTarget;
    setInvitingCandidate(candidate);
    setInviteMessage(
      `Mời bạn tham gia ứng tuyển vị trí ${jobDetail?.title ?? 'phù hợp tại doanh nghiệp'}.`,
    );
    setInviteFieldError(null);
    setInviteSubmitError(null);
  };

  const handleSubmitInvite = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValidJobId || !invitingCandidate || isSendingInvite) {
      return;
    }

    const trimmed = inviteMessage.trim();
    if (!trimmed) {
      setInviteFieldError('Vui lòng nhập lời nhắn mời ứng tuyển.');
      inviteTextareaRef.current?.focus();
      return;
    }
    if (trimmed.length > MAX_INVITE_MESSAGE_LENGTH) {
      setInviteFieldError('Lời nhắn mời ứng tuyển không được vượt quá 1.000 ký tự.');
      inviteTextareaRef.current?.focus();
      return;
    }
    if (hasControlChars(trimmed)) {
      setInviteFieldError('Lời nhắn chứa ký tự điều khiển không hợp lệ.');
      inviteTextareaRef.current?.focus();
      return;
    }

    setInviteFieldError(null);
    setInviteSubmitError(null);
    setIsSendingInvite(true);

    try {
      const created = await inviteCandidateToJob(parsedJobId, invitingCandidate.userId, trimmed);
      const targetUserId = invitingCandidate.userId;
      const targetName = invitingCandidate.fullName;
      setCandidates((prev) =>
        prev.map((item) =>
          item.userId === targetUserId ? { ...item, invitationStatus: created.status } : item,
        ),
      );
      setShortlistItems((prev) =>
        prev.map((item) =>
          item.userId === targetUserId ? { ...item, invitationStatus: created.status } : item,
        ),
      );
      setIsSendingInvite(false);
      dismissInviteDialog();
      setActionError(null);
      setActionNotice(`Đã gửi lời mời ứng tuyển tới "${targetName}".`);
    } catch (error: unknown) {
      setIsSendingInvite(false);
      setInviteSubmitError(mapJobCandidateError(error, 'Không thể gửi lời mời ứng tuyển.'));
    }
  };

  const handleContactRequestSubmitted = useCallback((created: ContactRequestResponse) => {
    setCandidates((prev) =>
      prev.map((item) =>
        item.userId === created.userId ? { ...item, latestContactRequest: created } : item,
      ),
    );
    setShortlistItems((prev) =>
      prev.map((item) =>
        item.userId === created.userId ? { ...item, latestContactRequest: created } : item,
      ),
    );
    setActionError(null);
    setActionNotice(
      `Đã gửi yêu cầu mở liên hệ cho "${created.candidateName || `ứng viên #${created.userId}`}".`,
    );
  }, []);

  const handleContactLocked = useCallback((userId: number) => {
    setCandidates((prev) =>
      prev.map((item) =>
        item.userId === userId ? { ...item, canSeeContact: false, accessVia: null } : item,
      ),
    );
    setShortlistItems((prev) =>
      prev.map((item) =>
        item.userId === userId ? { ...item, canSeeContact: false, accessVia: null } : item,
      ),
    );
  }, []);

  if (!isValidJobId) {
    return (
      <section className="rj-stack-lg">
        <ErrorState
          headingLevel={1}
          title="Mã tin tuyển dụng không hợp lệ"
          message="Vui lòng chọn lại tin tuyển dụng từ danh sách JD của tôi."
        />
      </section>
    );
  }

  const renderCandidateCard = (candidate: CandidateCardData, isShortlistView: boolean) => {
    const isBusyShortlist = shortlistBusyIds.has(candidate.userId);
    const metaParts = [candidate.classCode, candidate.courseName].filter(Boolean);

    return (
      <article
        key={candidate.userId}
        className="rj-surface-card rj-stack-md"
        aria-label={`Ứng viên ${candidate.fullName}`}
      >
        <div className="rj-row-between">
          <div className="rj-row-start rj-flex-1 rj-min-w-0">
            <UserAvatar name={candidate.fullName} avatarUrl={candidate.avatarUrl} size="lg" />
            <div className="rj-stack-xs rj-min-w-0">
              <div className="rj-row" style={{ flexWrap: 'wrap' }}>
                <h2 className="rj-docked-panel-title">{candidate.fullName}</h2>
                {candidate.invitationStatus && renderInvitationBadge(candidate.invitationStatus)}
              </div>
              {metaParts.length > 0 && <p className="rj-cand-meta">{metaParts.join(' · ')}</p>}
              {candidate.headline && <p className="rj-cand-meta">{candidate.headline}</p>}
              {isShortlistView && candidate.shortlistedAt && (
                <p className="rj-cand-meta rj-tabular-nums">
                  Đã lưu quan tâm: {formatApplicationDateTime(candidate.shortlistedAt)}
                </p>
              )}
            </div>
          </div>

          <MatchScoreBadge score={candidate.matchScore} />
        </div>

        {candidate.belowMinimum && (
          <div className="rj-alert rj-alert-warning" role="note">
            <Icon name="alert-circle" size={16} />
            <span>Ứng viên chưa đạt mức điểm tối thiểu ở một số kỹ năng bắt buộc.</span>
          </div>
        )}

        <div className="rj-stack-xs">
          {candidate.met.length > 0 && (
            <div className="rj-row" style={{ flexWrap: 'wrap', gap: 'var(--rj-space-1)' }}>
              {candidate.met.map((item) => (
                <span
                  key={`met-${item.skill}`}
                  className="rj-badge rj-badge-success rj-tabular-nums"
                >
                  <Icon name="check" size={13} />
                  {item.skill}: {item.candidateScore}/{item.minScore}
                </span>
              ))}
            </div>
          )}

          {candidate.missing.length > 0 && (
            <div className="rj-row" style={{ flexWrap: 'wrap', gap: 'var(--rj-space-1)' }}>
              {candidate.missing.map((item) => {
                const gap =
                  typeof item.gap === 'number'
                    ? item.gap
                    : Math.max(0, item.minScore - item.candidateScore);
                return (
                  <span
                    key={`missing-${item.skill}`}
                    className="rj-badge rj-badge-error rj-tabular-nums"
                  >
                    <Icon name="alert-circle" size={13} />
                    {item.skill}: Thiếu {gap} điểm ({item.candidateScore}/{item.minScore})
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {isShortlistView && candidate.note && (
          <div className="rj-surface-card--inset">
            <p className="rj-cand-meta">Ghi chú: {candidate.note}</p>
          </div>
        )}

        <CandidateContactPanel
          userId={candidate.userId}
          fullName={candidate.fullName}
          canSeeContact={Boolean(candidate.canSeeContact)}
          accessVia={candidate.accessVia}
          latestContactRequest={candidate.latestContactRequest}
          defaultJobId={parsedJobId}
          onRequestSubmitted={handleContactRequestSubmitted}
          onContactLocked={handleContactLocked}
        />

        <div className="rj-row-between" style={{ flexWrap: 'wrap', gap: 'var(--rj-space-2)' }}>
          <div className="rj-row" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className={
                candidate.shortlisted
                  ? 'rj-btn rj-btn-secondary rj-btn-sm'
                  : 'rj-btn rj-btn-ghost rj-btn-sm'
              }
              disabled={isBusyShortlist}
              onClick={() => handleToggleShortlist(candidate)}
            >
              <Icon name={candidate.shortlisted ? 'check' : 'plus'} size={14} />
              {isBusyShortlist
                ? 'Đang cập nhật...'
                : candidate.shortlisted
                  ? 'Bỏ quan tâm'
                  : 'Quan tâm'}
            </button>

            {candidate.invitationStatus === null ? (
              <button
                type="button"
                className="rj-btn rj-btn-primary rj-btn-sm"
                disabled={!canInviteForJob}
                onClick={(event) => handleOpenInviteDialog(candidate, event)}
              >
                <Icon name="mail" size={14} />
                Mời ứng tuyển
              </button>
            ) : (
              <button type="button" className="rj-btn rj-btn-secondary rj-btn-sm" disabled>
                <Icon name="mail" size={14} />
                {candidate.invitationStatus === 'APPLIED'
                  ? 'Đã ứng tuyển'
                  : candidate.invitationStatus === 'DECLINED'
                    ? 'Đã từ chối'
                    : 'Đã mời'}
              </button>
            )}
          </div>

          {!canInviteForJob && candidate.invitationStatus === null && (
            <span className="rj-cand-meta">
              Chỉ mời ứng viên khi JD đang ở trạng thái Đã duyệt và còn hạn.
            </span>
          )}
        </div>
      </article>
    );
  };

  const inviteModal = invitingCandidate
    ? createPortal(
        <div
          className="rj-dialog-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isSendingInvite) {
              dismissInviteDialog();
            }
          }}
        >
          <div
            ref={dialogRef}
            className="rj-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-candidate-dialog-title"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !isSendingInvite) {
                event.preventDefault();
                dismissInviteDialog();
                return;
              }
              handleDialogTabTrap(event, dialogRef.current);
            }}
          >
            <div className="rj-dialog-header">
              <div className="rj-dialog-header-main">
                <h2 id="invite-candidate-dialog-title" className="rj-dialog-title">
                  Mời ứng tuyển
                </h2>
                <p className="rj-dialog-subtitle">
                  Ứng viên: {invitingCandidate.fullName} ·{' '}
                  {jobDetail?.title ?? `JD #${parsedJobId}`}
                </p>
              </div>
              <button
                type="button"
                className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
                aria-label="Đóng hộp thoại mời ứng tuyển"
                disabled={isSendingInvite}
                onClick={dismissInviteDialog}
              >
                <Icon name="x" size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitInvite}>
              <div className="rj-dialog-body rj-stack-sm">
                {inviteSubmitError && (
                  <div className="rj-alert rj-alert-danger" role="alert">
                    <Icon name="alert-circle" size={16} />
                    <span>{inviteSubmitError}</span>
                  </div>
                )}

                <div className="rj-form-group">
                  <label htmlFor="invite-candidate-message" className="rj-label">
                    Lời nhắn gửi ứng viên <span aria-hidden="true">*</span>
                  </label>
                  <textarea
                    ref={inviteTextareaRef}
                    id="invite-candidate-message"
                    className="rj-input cp-textarea"
                    rows={4}
                    maxLength={MAX_INVITE_MESSAGE_LENGTH}
                    value={inviteMessage}
                    disabled={isSendingInvite}
                    aria-invalid={Boolean(inviteFieldError)}
                    placeholder="Giới thiệu nhanh về vị trí và mời ứng viên nộp CV..."
                    onChange={(event) => {
                      setInviteMessage(event.target.value);
                      if (inviteFieldError) {
                        setInviteFieldError(null);
                      }
                    }}
                  />
                  <div className="rj-row-between">
                    <span className="rj-cand-meta rj-tabular-nums">
                      {inviteMessage.length}/{MAX_INVITE_MESSAGE_LENGTH} ký tự
                    </span>
                  </div>
                  {inviteFieldError && (
                    <p className="rj-field-error" role="alert">
                      {inviteFieldError}
                    </p>
                  )}
                </div>
              </div>

              <div className="rj-dialog-actions">
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  disabled={isSendingInvite}
                  onClick={dismissInviteDialog}
                >
                  Hủy
                </button>
                <button type="submit" className="rj-btn rj-btn-primary" disabled={isSendingInvite}>
                  <Icon name="send" size={15} />
                  {isSendingInvite ? 'Đang gửi lời mời...' : 'Gửi lời mời'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body,
      )
    : null;

  return (
    <section className="rj-stack-lg">
      <header className="rj-cmd-header">
        <div className="rj-cmd-header-main">
          <div>
            <Link to="/hr/jobs" className="rj-btn rj-btn-ghost rj-btn-sm">
              <Icon name="arrow-left" size={14} />
              Quay lại JD của tôi
            </Link>
          </div>
          <span className="rj-cmd-kicker">Tìm kiếm ứng viên theo JD</span>
          <h1 className="rj-cmd-title">
            {metaLoading
              ? 'Đang tải thông tin tin tuyển dụng...'
              : (jobDetail?.title ?? `JD #${parsedJobId}`)}
          </h1>
          {jobDetail && (
            <div className="rj-row" style={{ flexWrap: 'wrap' }}>
              {effectiveJobStatus && <JobStatusBadge status={effectiveJobStatus} />}
              <span className="rj-cmd-sub">
                {[jobDetail.position, jobDetail.city ?? jobDetail.location]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
          )}
        </div>

        <div className="rj-cmd-actions">
          <Link to={`/hr/jobs/${parsedJobId}/applications`} className="rj-btn rj-btn-secondary">
            <Icon name="file-check" size={16} />
            Hồ sơ đã nộp
          </Link>
        </div>
      </header>

      {metaError && (
        <div className="rj-alert rj-alert-warning" role="alert">
          <Icon name="alert-circle" size={16} />
          <span>{metaError}</span>
        </div>
      )}

      {actionNotice && (
        <div className="rj-alert rj-alert-success" role="status" aria-live="polite">
          <Icon name="check-circle" size={16} />
          <span>{actionNotice}</span>
        </div>
      )}

      {actionError && (
        <div className="rj-alert rj-alert-danger" role="alert">
          <Icon name="alert-circle" size={16} />
          <span>{actionError}</span>
        </div>
      )}

      <div>
        <div className="rj-docked-tabs" role="tablist" aria-label="Chế độ xem ứng viên">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'candidates'}
            className={`rj-docked-tab${activeTab === 'candidates' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('candidates')}
          >
            Ứng viên phù hợp
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'shortlist'}
            className={`rj-docked-tab${activeTab === 'shortlist' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('shortlist')}
          >
            Danh sách quan tâm ({shortlistItems.length})
          </button>
        </div>

        <div className="rj-docked-panel rj-stack-md">
          {activeTab === 'candidates' ? (
            <>
              <form
                className="rj-surface-card--inset rj-stack-sm"
                onSubmit={handleApplyFilters}
                aria-label="Bộ lọc ứng viên phù hợp"
              >
                <div className="rj-row" style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  <div className="rj-form-group" style={{ minWidth: 200 }}>
                    <label htmlFor="candidate-min-score" className="rj-label">
                      Điểm khớp tối thiểu (%)
                    </label>
                    <input
                      id="candidate-min-score"
                      type="number"
                      min={0}
                      max={100}
                      step={5}
                      className="rj-input"
                      placeholder="VD: 60"
                      value={minScoreInput}
                      onChange={(event) => handleMinScoreChange(event.target.value)}
                    />
                  </div>

                  <div className="rj-row">
                    <button type="submit" className="rj-btn rj-btn-primary">
                      <Icon name="search" size={16} />
                      Lọc ứng viên
                    </button>
                    {hasActiveFilter && (
                      <button
                        type="button"
                        className="rj-btn rj-btn-ghost"
                        onClick={handleResetFilters}
                      >
                        <Icon name="x" size={16} />
                        Xóa lọc
                      </button>
                    )}
                  </div>
                </div>

                {orderedSkillOptions.length > 0 && (
                  <div className="rj-stack-xs">
                    <span className="rj-label">Lọc theo kỹ năng</span>
                    <div className="rj-row" style={{ flexWrap: 'wrap', gap: 'var(--rj-space-1)' }}>
                      {orderedSkillOptions.map((skill) => {
                        const isSelected = selectedSkillIds.includes(skill.id);
                        return (
                          <button
                            key={skill.id}
                            type="button"
                            aria-pressed={isSelected}
                            className={
                              isSelected
                                ? 'rj-btn rj-btn-primary rj-btn-sm'
                                : 'rj-btn rj-btn-secondary rj-btn-sm'
                            }
                            onClick={() => handleToggleSkillFilter(skill.id)}
                          >
                            {skill.name}
                            {skill.inJob ? ' (JD)' : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </form>

              {candidatesLoading ? (
                <ListSkeleton variant="card" count={3} label="Đang tìm kiếm ứng viên phù hợp..." />
              ) : candidatesError ? (
                <ErrorState
                  headingLevel={2}
                  title="Không thể tải danh sách ứng viên phù hợp"
                  message={candidatesError}
                  onRetry={() => setReloadNonce((n) => n + 1)}
                />
              ) : candidates.length === 0 ? (
                <EmptyState
                  headingLevel={2}
                  icon="user-check"
                  title="Chưa có ứng viên phù hợp với bộ lọc"
                  description={
                    hasActiveFilter
                      ? 'Hãy thử giảm mức điểm tối thiểu hoặc bỏ bớt bộ lọc kỹ năng.'
                      : 'Hệ thống chưa ghi nhận ứng viên sẵn sàng khớp với yêu cầu của tin tuyển dụng này.'
                  }
                  action={
                    hasActiveFilter ? (
                      <button
                        type="button"
                        className="rj-btn rj-btn-secondary"
                        onClick={handleResetFilters}
                      >
                        Xóa lọc
                      </button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="rj-stack-md">
                  {candidates.map((candidate) => renderCandidateCard(candidate, false))}
                  <Pagination
                    currentPage={page}
                    totalPages={totalPages}
                    totalItems={totalItems}
                    onPageChange={setPage}
                    ariaLabel="Phân trang danh sách ứng viên phù hợp"
                  />
                </div>
              )}
            </>
          ) : shortlistLoading ? (
            <ListSkeleton variant="card" count={2} label="Đang tải danh sách quan tâm..." />
          ) : shortlistError ? (
            <ErrorState
              headingLevel={2}
              title="Không thể tải danh sách quan tâm"
              message={shortlistError}
              onRetry={() => setReloadNonce((n) => n + 1)}
            />
          ) : shortlistItems.length === 0 ? (
            <EmptyState
              headingLevel={2}
              icon="user-check"
              title="Danh sách quan tâm đang trống"
              description="Hãy chuyển sang tab Ứng viên phù hợp và nhấn Quan tâm để lưu ứng viên tiềm năng."
              action={
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  onClick={() => setActiveTab('candidates')}
                >
                  Xem ứng viên phù hợp
                </button>
              }
            />
          ) : (
            <div className="rj-stack-md">
              {shortlistItems.map((item) => renderCandidateCard(toShortlistCardData(item), true))}
            </div>
          )}
        </div>
      </div>

      {inviteModal}
    </section>
  );
};

export default HrJobCandidateSearchPage;
