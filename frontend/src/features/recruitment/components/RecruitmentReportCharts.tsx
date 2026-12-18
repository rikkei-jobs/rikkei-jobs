import React from 'react';
import type { RecruitmentFunnelStep, RecruitmentReportDayRow } from '../types';

export interface RecruitmentFunnelChartProps {
  readonly funnel: readonly RecruitmentFunnelStep[];
}

function getFunnelBarColor(step: string): string {
  switch (step) {
    case 'VIEWS':
      return 'var(--rj-color-status-info-text)';
    case 'APPLIED':
      return 'var(--rj-color-brand-primary)';
    case 'INTERVIEW':
      return 'var(--rj-color-status-warning-text)';
    case 'OFFER':
      return 'var(--rj-color-role-mentor-text)';
    case 'HIRED':
      return 'var(--rj-color-status-success-text)';
    default:
      return 'var(--rj-color-brand-primary)';
  }
}

export const RecruitmentFunnelChart: React.FC<RecruitmentFunnelChartProps> = ({ funnel }) => {
  const maxCount = funnel.reduce((max, item) => Math.max(max, item.count), 0);

  return (
    <div className="rj-stack-sm" data-testid="recruitment-funnel-chart">
      {funnel.map((item) => {
        const widthPct =
          maxCount > 0 && item.count > 0
            ? Math.max(4, Math.min(100, Math.round((item.count * 100) / maxCount)))
            : 0;
        const barColor = getFunnelBarColor(item.step);

        return (
          <div key={item.step} className="rj-stack-xs" data-testid={`funnel-step-${item.step}`}>
            <div className="rj-row-between">
              <span style={{ fontWeight: 600 }}>{item.label}</span>
              <span className="rj-tabular-nums rj-cand-meta">
                {item.count.toLocaleString('vi-VN')} ({item.rate.toFixed(2)}%)
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={item.label}
              aria-valuenow={item.count}
              aria-valuemin={0}
              aria-valuemax={Math.max(maxCount, 1)}
              style={{
                width: '100%',
                height: '1.25rem',
                borderRadius: 'var(--rj-radius-sm)',
                background: 'var(--rj-color-surface-subtle)',
                border: '1px solid var(--rj-color-border-subtle)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${widthPct}%`,
                  height: '100%',
                  borderRadius: 'var(--rj-radius-sm)',
                  background: barColor,
                  transition: 'width 220ms ease',
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export interface RecruitmentDailyChartProps {
  readonly byDay: readonly RecruitmentReportDayRow[];
}

interface SeriesDescriptor {
  readonly key: keyof Omit<RecruitmentReportDayRow, 'day'>;
  readonly label: string;
  readonly color: string;
}

const DAILY_SERIES: readonly SeriesDescriptor[] = [
  {
    key: 'views',
    label: 'Lượt xem JD',
    color: 'var(--rj-color-status-info-text)',
  },
  {
    key: 'applied',
    label: 'Ứng tuyển',
    color: 'var(--rj-color-brand-primary)',
  },
  {
    key: 'interview',
    label: 'Phỏng vấn',
    color: 'var(--rj-color-status-warning-text)',
  },
  {
    key: 'offer',
    label: 'Offer',
    color: 'var(--rj-color-role-mentor-text)',
  },
  {
    key: 'hired',
    label: 'Nhận việc',
    color: 'var(--rj-color-status-success-text)',
  },
];

function formatShortDay(isoDay: string): string {
  const parts = isoDay.split('-');
  if (parts.length !== 3) {
    return isoDay;
  }
  return `${parts[2]}/${parts[1]}`;
}

export const RecruitmentDailyChart: React.FC<RecruitmentDailyChartProps> = ({ byDay }) => {
  const width = 640;
  const height = 240;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 14;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxValue = Math.max(
    1,
    byDay.reduce(
      (max, row) => Math.max(max, row.views, row.applied, row.interview, row.offer, row.hired),
      0,
    ),
  );

  const count = byDay.length;
  const toX = (index: number): number => {
    if (count <= 1) {
      return padLeft + plotW / 2;
    }
    return padLeft + (index * plotW) / (count - 1);
  };
  const toY = (value: number): number => padTop + plotH - (value * plotH) / maxValue;

  const rawTicks =
    maxValue <= 1
      ? [
          { value: 0, y: padTop + plotH },
          { value: 1, y: padTop },
        ]
      : [0, 0.5, 1].map((ratio) => ({
          value: Math.round(maxValue * ratio),
          y: padTop + plotH - ratio * plotH,
        }));
  const gridTicks = Array.from(new Map(rawTicks.map((tick) => [tick.value, tick])).values());

  const labelStep = Math.max(1, Math.ceil(count / 7));

  return (
    <div className="rj-stack-sm" data-testid="recruitment-daily-chart">
      <div
        className="rj-row"
        style={{ flexWrap: 'wrap', gap: 'var(--rj-primitive-space-3)' }}
        aria-label="Chú giải biểu đồ theo ngày"
      >
        {DAILY_SERIES.map((series) => (
          <span
            key={series.key}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.375rem',
              fontSize: 'var(--rj-text-xs)',
              color: 'var(--rj-color-text-secondary)',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: '0.625rem',
                height: '0.625rem',
                borderRadius: '999px',
                display: 'inline-block',
                background: series.color,
              }}
            />
            <span>{series.label}</span>
          </span>
        ))}
      </div>

      <div style={{ width: '100%' }}>
        <svg
          width="100%"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Biểu đồ hiệu quả tuyển dụng theo ngày"
          style={{ width: '100%', height: 'auto', maxHeight: '16rem', display: 'block' }}
        >
          {gridTicks.map((tick) => (
            <g key={tick.value}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={width - padRight}
                y2={tick.y}
                stroke="var(--rj-color-border-subtle)"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <text x={4} y={tick.y + 4} fill="var(--rj-color-text-secondary)" fontSize={11}>
                {tick.value}
              </text>
            </g>
          ))}

          {DAILY_SERIES.map((series) => {
            if (byDay.length === 0) {
              return null;
            }
            const points = byDay
              .map((row, idx) => `${toX(idx).toFixed(1)},${toY(row[series.key]).toFixed(1)}`)
              .join(' ');
            return (
              <g key={series.key}>
                {byDay.length > 1 && (
                  <polyline
                    points={points}
                    fill="none"
                    stroke={series.color}
                    strokeWidth={2.25}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {byDay.map((row, idx) => (
                  <circle
                    key={`${series.key}-${row.day}`}
                    cx={toX(idx)}
                    cy={toY(row[series.key])}
                    r={byDay.length > 20 ? 2.5 : 3.5}
                    fill={series.color}
                    stroke={series.color}
                  >
                    <title>{`${row.day} - ${series.label}: ${row[series.key]}`}</title>
                  </circle>
                ))}
              </g>
            );
          })}

          {byDay.map((row, idx) => {
            const isEdge = idx === 0 || idx === count - 1;
            if (!isEdge && idx % labelStep !== 0) {
              return null;
            }
            // Skip the penultimate label when the final edge label sits one step away to prevent overlap
            if (count > 2 && idx === count - 2 && (count - 1) % labelStep === 1) {
              return null;
            }
            return (
              <text
                key={`axis-${row.day}`}
                x={toX(idx)}
                y={height - 8}
                textAnchor="middle"
                fill="var(--rj-color-text-secondary)"
                fontSize={11}
              >
                {formatShortDay(row.day)}
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
