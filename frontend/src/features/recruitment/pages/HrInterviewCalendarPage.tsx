import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { getHrCompanyInterviews } from '../api/recruitmentApi';
import { InterviewScheduleStatusBadge } from '../components/ApplicationStatusBadge';
import '../styles/recruitment.css';
import type { HrInterviewCalendarItem } from '../types';

const DAY_NAMES = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

function getWeekBounds(weekOffset: number): {
  readonly weekStart: Date;
  readonly weekEnd: Date;
  readonly days: readonly Date[];
} {
  const now = new Date();
  const dayOfWeek = now.getDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const weekStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + diffToMonday + weekOffset * 7,
  );
  weekStart.setHours(0, 0, 0, 0);

  const days: Date[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    days.push(d);
  }

  const weekEnd = new Date(days[6]);
  weekEnd.setHours(23, 59, 59, 999);

  return { weekStart, weekEnd, days };
}

function toLocalDateKey(date: Date): string {
  const pad = (val: number): string => String(val).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatTimeRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const opts: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };
  return `${start.toLocaleTimeString('vi-VN', opts)} - ${end.toLocaleTimeString('vi-VN', opts)}`;
}

export const HrInterviewCalendarPage: React.FC = () => {
  const [weekOffset, setWeekOffset] = useState(0);
  const [items, setItems] = useState<readonly HrInterviewCalendarItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<HrInterviewCalendarItem | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const { weekStart, weekEnd, days } = useMemo(() => getWeekBounds(weekOffset), [weekOffset]);
  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);

  const loadInterviews = useCallback(
    async (signal?: AbortSignal) => {
      const data = await getHrCompanyInterviews(
        weekStart.toISOString(),
        weekEnd.toISOString(),
        signal,
      );
      return data;
    },
    [weekStart, weekEnd],
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    loadInterviews(controller.signal)
      .then((data) => {
        if (!active) return;
        setItems(data);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Không thể tải lịch phỏng vấn tuần của công ty.',
        );
        setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [loadInterviews, refreshKey]);

  const itemsByDay = useMemo(() => {
    const map = new Map<string, HrInterviewCalendarItem[]>();
    for (const day of days) {
      map.set(toLocalDateKey(day), []);
    }
    for (const item of items) {
      const key = toLocalDateKey(new Date(item.startAt));
      const list = map.get(key);
      if (list) {
        list.push(item);
      } else {
        map.set(key, [item]);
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
      roleTitle="Doanh nghiệp (HR)"
      roleBadgeClass="rj-role-hr"
      roleIcon="building"
      description="Lịch phỏng vấn theo tuần dành cho doanh nghiệp tuyển dụng"
      density="dense"
      hideAccountCard
    >
      <div className="rj-rec-page">
        <div className="rj-rec-header">
          <div>
            <h2 className="rj-rec-title">Lịch phỏng vấn theo tuần</h2>
            <p className="rj-rec-subtitle">
              Theo dõi toàn bộ các buổi phỏng vấn đã xác nhận và truy cập phòng họp Rikkei Meet.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Link to="/hr/recruitment" className="rj-rec-btn rj-rec-btn-secondary">
              <Icon name="briefcase" size={16} />
              <span>Quản lý đơn ứng tuyển</span>
            </Link>
            <button type="button" className="rj-rec-btn rj-rec-btn-primary" onClick={handleRefresh}>
              <Icon name="refresh" size={16} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        <section className="rj-rec-card" aria-label="Điều hướng tuần">
          <div className="rj-rec-week-controls">
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="rj-rec-btn rj-rec-btn-secondary"
                onClick={() => handleShiftWeek(weekOffset - 1)}
              >
                <Icon name="arrow-left" size={16} />
                <span>Tuần trước</span>
              </button>
              <button
                type="button"
                className="rj-rec-btn rj-rec-btn-secondary"
                onClick={() => handleShiftWeek(0)}
                disabled={weekOffset === 0}
              >
                <Icon name="calendar" size={16} />
                <span>Tuần này</span>
              </button>
              <button
                type="button"
                className="rj-rec-btn rj-rec-btn-secondary"
                onClick={() => handleShiftWeek(weekOffset + 1)}
              >
                <span>Tuần sau</span>
                <Icon name="arrow-right" size={16} />
              </button>
            </div>

            <div className="rj-rec-tabular" style={{ fontWeight: 600 }}>
              {weekStart.toLocaleDateString('vi-VN')} &ndash; {weekEnd.toLocaleDateString('vi-VN')}{' '}
              ({items.length} buổi)
            </div>
          </div>
        </section>

        {loading && (
          <div className="rj-rec-banner rj-rec-banner-info" role="status">
            <Icon name="spinner" size={18} />
            <span>Đang tải lịch phỏng vấn trong tuần...</span>
          </div>
        )}

        {error && (
          <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
            <Icon name="alert-circle" size={18} />
            <span>{error}</span>
          </div>
        )}

        {!loading && !error && (
          <div className="rj-rec-week-grid" role="region" aria-label="Lưới lịch tuần 7 ngày">
            {days.map((day, index) => {
              const key = toLocalDateKey(day);
              const dayItems = itemsByDay.get(key) ?? [];
              const isToday = key === todayKey;

              return (
                <section
                  key={key}
                  className={isToday ? 'rj-rec-week-day rj-rec-week-day-today' : 'rj-rec-week-day'}
                  aria-label={`${DAY_NAMES[index]} ${day.toLocaleDateString('vi-VN')}`}
                >
                  <div className="rj-rec-week-day-head">
                    <span className="rj-rec-week-day-name">{DAY_NAMES[index]}</span>
                    <span className="rj-rec-week-day-date rj-rec-tabular">
                      {day.toLocaleDateString('vi-VN')}
                    </span>
                  </div>

                  {dayItems.length === 0 ? (
                    <p className="rj-rec-week-empty">Không có lịch</p>
                  ) : (
                    dayItems.map((item) => (
                      <button
                        key={item.scheduleId}
                        type="button"
                        className={
                          item.status === 'CANCELLED'
                            ? 'rj-rec-week-item rj-rec-week-item-cancelled'
                            : 'rj-rec-week-item'
                        }
                        onClick={() => setSelectedItem(item)}
                      >
                        <div
                          className="rj-rec-tabular"
                          style={{ fontWeight: 700, fontSize: '0.8125rem' }}
                        >
                          {formatTimeRange(item.startAt, item.endAt)}
                        </div>
                        <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                          {item.candidateName}
                        </div>
                        <div className="rj-rec-subtitle" style={{ fontSize: '0.75rem' }}>
                          {item.jobTitle} &bull; Vòng {item.roundNo}
                        </div>
                        <div style={{ marginTop: '4px' }}>
                          <InterviewScheduleStatusBadge status={item.status} />
                        </div>
                      </button>
                    ))
                  )}
                </section>
              );
            })}
          </div>
        )}

        {selectedItem && (
          <div className="rj-rec-modal-backdrop" role="presentation">
            <div
              className="rj-rec-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="calendar-detail-title"
            >
              <div className="rj-rec-modal-header">
                <h3 id="calendar-detail-title" className="rj-rec-modal-title">
                  Chi tiết buổi phỏng vấn &mdash; Vòng {selectedItem.roundNo}
                </h3>
                <button
                  type="button"
                  className="rj-rec-btn rj-rec-btn-secondary"
                  aria-label="Đóng"
                  onClick={() => setSelectedItem(null)}
                >
                  <Icon name="x" size={16} />
                </button>
              </div>

              <div className="rj-rec-meta-grid">
                <div className="rj-rec-meta-item">
                  <span className="rj-rec-meta-label">Ứng viên</span>
                  <span className="rj-rec-meta-value">
                    {selectedItem.candidateName} ({selectedItem.candidateEmail})
                  </span>
                </div>
                <div className="rj-rec-meta-item">
                  <span className="rj-rec-meta-label">Vị trí tuyển dụng</span>
                  <span className="rj-rec-meta-value">{selectedItem.jobTitle}</span>
                </div>
                <div className="rj-rec-meta-item">
                  <span className="rj-rec-meta-label">Vòng phỏng vấn</span>
                  <span className="rj-rec-meta-value">
                    Vòng {selectedItem.roundNo}: {selectedItem.roundName}
                  </span>
                </div>
                <div className="rj-rec-meta-item">
                  <span className="rj-rec-meta-label">Người phỏng vấn</span>
                  <span className="rj-rec-meta-value">{selectedItem.interviewerEmail}</span>
                </div>
                <div className="rj-rec-meta-item">
                  <span className="rj-rec-meta-label">Thời gian</span>
                  <span className="rj-rec-meta-value rj-rec-tabular">
                    {new Date(selectedItem.startAt).toLocaleString('vi-VN')} &ndash;{' '}
                    {new Date(selectedItem.endAt).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div className="rj-rec-meta-item">
                  <span className="rj-rec-meta-label">Trạng thái</span>
                  <div>
                    <InterviewScheduleStatusBadge status={selectedItem.status} />
                  </div>
                </div>
              </div>

              <div className="rj-rec-banner rj-rec-banner-info">
                <Icon name="mail" size={18} />
                <div>
                  <strong>Phòng họp Rikkei Meet:</strong>{' '}
                  <span className="rj-rec-tabular">{selectedItem.meetUrl}</span>
                </div>
              </div>

              <div className="rj-rec-modal-footer">
                <Link
                  to={`/hr/applications/${selectedItem.applicationId}`}
                  className="rj-rec-btn rj-rec-btn-secondary"
                >
                  <Icon name="file-check" size={16} />
                  <span>Xem đơn &amp; đổi lịch</span>
                </Link>
                {selectedItem.status !== 'CANCELLED' && (
                  <a
                    href={selectedItem.meetUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rj-rec-btn rj-rec-btn-primary"
                  >
                    <Icon name="eye" size={16} />
                    <span>Vào phòng họp</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </RoleHomeLayout>
  );
};

export default HrInterviewCalendarPage;
