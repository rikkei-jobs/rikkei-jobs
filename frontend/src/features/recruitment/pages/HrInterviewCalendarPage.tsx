import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import {
  getFocusableElements,
  handleDialogTabTrap,
  restoreDialogFocus,
} from '../../../shared/utils/dialogFocusUtils';
import { isJoinWindowClosed } from '../api/interviewLapse';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  formatApplicationDate,
  formatApplicationDateTime,
  formatApplicationTime,
  isAbortError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import { InterviewScheduleStatusBadge } from '../components/ApplicationStatusBadge';
import type { HrInterviewCalendarItemResponse } from '../types';
import '../styles/recruitment.css';

const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const DAY_NAMES = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'] as const;

const vnDateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: VN_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const vnDisplayDateFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VN_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

function toVnDateKey(date: Date): string {
  return vnDateKeyFormatter.format(date);
}

function parseDateKeyUtcNoon(dateKey: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
}

interface WeekDayInfo {
  readonly key: string;
  readonly displayDate: string;
  readonly dayName: string;
}

function getVnWeekBounds(weekOffset: number): {
  readonly fromIso: string;
  readonly toIso: string;
  readonly rangeLabel: string;
  readonly days: readonly WeekDayInfo[];
} {
  const todayKey = toVnDateKey(new Date());
  const todayUtcNoon = parseDateKeyUtcNoon(todayKey);
  const utcDay = todayUtcNoon.getUTCDay();
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;

  const mondayUtcNoon = new Date(todayUtcNoon);
  mondayUtcNoon.setUTCDate(todayUtcNoon.getUTCDate() + diffToMonday + weekOffset * 7);

  const days: WeekDayInfo[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(mondayUtcNoon);
    d.setUTCDate(mondayUtcNoon.getUTCDate() + i);
    days.push({
      key: toVnDateKey(d),
      displayDate: vnDisplayDateFormatter.format(d),
      dayName: DAY_NAMES[i],
    });
  }

  const mondayKey = days[0].key;
  const sundayKey = days[6].key;

  return {
    fromIso: new Date(`${mondayKey}T00:00:00.000+07:00`).toISOString(),
    toIso: new Date(`${sundayKey}T23:59:59.999+07:00`).toISOString(),
    rangeLabel: `${days[0].displayDate} – ${days[6].displayDate}`,
    days,
  };
}

function formatTimeRange(startIso: string, endIso: string): string {
  const start = formatApplicationTime(startIso);
  const end = formatApplicationTime(endIso);
  if (start && end) {
    return `${start} – ${end}`;
  }
  return formatApplicationDateTime(startIso);
}

const ScheduleDetailDialog: React.FC<{
  readonly item: HrInterviewCalendarItemResponse;
  readonly onClose: () => void;
}> = ({ item, onClose }) => {
  const [joinClosed] = useState(() => isJoinWindowClosed(item.endAt, Date.now()));
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useScrollLock(true);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      const focusable = getFocusableElements(dialogRef.current);
      if (focusable.length > 0) {
        focusable[0].focus();
      }
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      restoreDialogFocus(previousFocusRef.current, () =>
        document.getElementById('hr-calendar-heading'),
      );
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      handleDialogTabTrap(event, dialogRef.current);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const dialogTree = (
    <div
      className="rj-dialog-backdrop rec-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog rec-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              Chi tiết buổi phỏng vấn — Vòng #{item.roundNo}
            </h2>
            <p id={descId} className="rj-dialog-subtitle">
              {item.roundName} · {item.jobTitle}
            </p>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            aria-label="Đóng"
            onClick={onClose}
          >
            <Icon name="x" size={20} />
          </button>
        </div>

        <div className="rj-dialog-body">
          <dl className="rj-spec-dl rec-inspector-dl">
            <div className="rj-spec-row">
              <dt>Ứng viên</dt>
              <dd>
                {item.candidateName} ({item.candidateEmail})
              </dd>
            </div>
            <div className="rj-spec-row">
              <dt>Vị trí tuyển dụng</dt>
              <dd>{item.jobTitle}</dd>
            </div>
            <div className="rj-spec-row">
              <dt>Vòng phỏng vấn</dt>
              <dd>
                Vòng #{item.roundNo}: {item.roundName}
              </dd>
            </div>
            <div className="rj-spec-row">
              <dt>Người phỏng vấn</dt>
              <dd className="rj-mono rec-inspector-email">{item.interviewerEmail}</dd>
            </div>
            <div className="rj-spec-row">
              <dt>Thời gian</dt>
              <dd className="rj-tabular-nums">
                {formatTimeRange(item.startAt, item.endAt)} · {formatApplicationDate(item.startAt)}
              </dd>
            </div>
            <div className="rj-spec-row">
              <dt>Trạng thái</dt>
              <dd>
                <InterviewScheduleStatusBadge status={item.status} />
              </dd>
            </div>
          </dl>

          <div className="rj-alert rj-alert-info" role="note">
            <Icon name="mail" size={18} />
            <div className="rj-min-w-0">
              <strong>Phòng họp Rikkei Meet:</strong>{' '}
              <span className="rj-mono rec-inspector-email">{item.meetUrl}</span>
            </div>
          </div>

          <div className="rj-dialog-actions">
            <Link to={`/hr/applications/${item.applicationId}`} className="rj-btn rj-btn-secondary">
              <Icon name="file-check" size={16} />
              <span>Xem đơn &amp; đổi lịch</span>
            </Link>
            {item.status !== 'CANCELLED' && item.status !== 'NO_SHOW' && !joinClosed && (
              <a
                href={item.meetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rj-btn rj-btn-primary"
              >
                <Icon name="eye" size={16} />
                <span>Vào phòng họp</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(dialogTree, document.body);
};

export const HrInterviewCalendarPage: React.FC = () => {
  const [weekOffset, setWeekOffset] = useState(0);
  const [items, setItems] = useState<readonly HrInterviewCalendarItemResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<HrInterviewCalendarItemResponse | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const { fromIso, toIso, rangeLabel, days } = useMemo(
    () => getVnWeekBounds(weekOffset),
    [weekOffset],
  );
  const todayKey = useMemo(() => toVnDateKey(new Date()), []);

  const loadInterviews = useCallback(
    async (signal?: AbortSignal) => {
      return recruitmentApi.getHrCompanyInterviews(fromIso, toIso, signal);
    },
    [fromIso, toIso],
  );

  useEffect(() => {
    const controller = new AbortController();

    loadInterviews(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted && isMountedRef.current) {
          setItems(Array.isArray(data) ? data : []);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err) || !isMountedRef.current) {
          return;
        }
        setError(mapRecruitmentError(err, 'interview'));
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [loadInterviews, refreshKey]);

  const itemsByDay = useMemo(() => {
    const map = new Map<string, HrInterviewCalendarItemResponse[]>();
    for (const day of days) {
      map.set(day.key, []);
    }
    for (const item of items) {
      const parsed = new Date(item.startAt);
      if (Number.isNaN(parsed.getTime())) {
        continue;
      }
      const key = toVnDateKey(parsed);
      const list = map.get(key);
      if (list) {
        list.push(item);
      }
    }
    return map;
  }, [days, items]);

  const handleShiftWeek = (nextOffset: number) => {
    setLoading(true);
    setWeekOffset(nextOffset);
  };

  const handleRefresh = () => {
    setLoading(true);
    setRefreshKey((k) => k + 1);
  };

  return (
    <RoleHomeLayout
      roleTitle="HR"
      roleBadgeClass="rj-role-hr"
      roleIcon="building"
      description="Lịch phỏng vấn theo tuần dành cho doanh nghiệp tuyển dụng"
      density="dense"
      hideAccountCard
    >
      <section className="rj-stack-md rj-page" aria-labelledby="hr-calendar-heading">
        <header className="rj-cmd-header">
          <div className="rj-cmd-header-main">
            <div className="rj-cmd-kicker">
              <span className="rj-role-badge rj-role-hr">
                <Icon name="building" size={14} />
                <span>Không gian doanh nghiệp</span>
              </span>
            </div>
            <h1 id="hr-calendar-heading" className="rj-cmd-title" tabIndex={-1}>
              Lịch phỏng vấn theo tuần
            </h1>
            <p className="rj-cmd-sub">
              Theo dõi toàn bộ các buổi phỏng vấn đã xác nhận và truy cập phòng họp Rikkei Meet.
            </p>
          </div>

          <div className="rj-cmd-actions">
            <Link to="/hr/recruitment" className="rj-btn rj-btn-secondary">
              <Icon name="briefcase" size={16} />
              <span>Quản lý đơn ứng tuyển</span>
            </Link>
            <button type="button" className="rj-btn rj-btn-primary" onClick={handleRefresh}>
              <Icon name="refresh" size={16} />
              <span>Làm mới</span>
            </button>
          </div>
        </header>

        <section className="rj-docked-panel" aria-label="Điều hướng tuần">
          <div className="rj-docked-toolbar rj-row-between">
            <div className="rj-row">
              <button
                type="button"
                className="rj-btn rj-btn-secondary rj-btn-sm"
                onClick={() => handleShiftWeek(weekOffset - 1)}
              >
                <Icon name="arrow-left" size={15} />
                <span>Tuần trước</span>
              </button>
              <button
                type="button"
                className="rj-btn rj-btn-secondary rj-btn-sm"
                onClick={() => handleShiftWeek(0)}
                disabled={weekOffset === 0}
              >
                <Icon name="calendar" size={15} />
                <span>Tuần này</span>
              </button>
              <button
                type="button"
                className="rj-btn rj-btn-secondary rj-btn-sm"
                onClick={() => handleShiftWeek(weekOffset + 1)}
              >
                <span>Tuần sau</span>
                <Icon name="arrow-right" size={15} />
              </button>
            </div>

            <strong className="rj-tabular-nums">
              {rangeLabel} ({items.length} buổi)
            </strong>
          </div>
        </section>

        {loading && (
          <div
            className="rj-stack-md"
            role="status"
            aria-live="polite"
            aria-label="Đang tải lịch phỏng vấn trong tuần"
          >
            <span className="rj-sr-only">Đang tải lịch phỏng vấn trong tuần...</span>
            <div aria-hidden="true">
              <ListSkeleton variant="card" count={2} />
            </div>
          </div>
        )}

        {!loading && error && (
          <ErrorState
            title="Không thể tải lịch phỏng vấn trong tuần"
            message={error}
            onRetry={handleRefresh}
          />
        )}

        {!loading && !error && (
          <div
            className="rj-metrics-strip rec-week-grid"
            role="region"
            aria-label="Lưới lịch tuần 7 ngày"
          >
            {days.map((day) => {
              const dayItems = itemsByDay.get(day.key) ?? [];
              const isToday = day.key === todayKey;

              return (
                <section
                  key={day.key}
                  className={`rj-surface-card rj-stack-sm${isToday ? ' rj-card-accent-top' : ''}`}
                  aria-label={`${day.dayName} ${day.displayDate}`}
                >
                  <div className="rj-row-between">
                    <strong className="rec-section-heading">{day.dayName}</strong>
                    <span className="rec-cell-subtext rj-tabular-nums">{day.displayDate}</span>
                  </div>

                  {dayItems.length === 0 ? (
                    <p className="rj-cmd-sub">Không có lịch</p>
                  ) : (
                    <div className="rj-stack-xs">
                      {dayItems.map((item) => (
                        <button
                          key={item.scheduleId}
                          type="button"
                          className="rj-surface-card--inset rj-stack-xs rec-week-item"
                          onClick={() => setSelectedItem(item)}
                        >
                          <span className="rj-tabular-nums rec-round-score">
                            {formatTimeRange(item.startAt, item.endAt)}
                          </span>
                          <span className="rec-section-heading">{item.candidateName}</span>
                          <span className="rec-cell-subtext">
                            {item.jobTitle} · Vòng #{item.roundNo}
                          </span>
                          <InterviewScheduleStatusBadge status={item.status} />
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}

        {selectedItem && (
          <ScheduleDetailDialog item={selectedItem} onClose={() => setSelectedItem(null)} />
        )}
      </section>
    </RoleHomeLayout>
  );
};

export default HrInterviewCalendarPage;
