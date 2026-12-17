import React from 'react';
import type { RecruitmentFunnelStep, RecruitmentReportDayRow } from '../types';

export interface RecruitmentFunnelChartProps {
  readonly funnel: readonly RecruitmentFunnelStep[];
}

function getFunnelBarClass(step: string): string {
  switch (step) {
    case 'VIEWS':
      return 'rec-funnel-bar rec-funnel-bar--views';
    case 'APPLIED':
      return 'rec-funnel-bar rec-funnel-bar--applied';
    case 'INTERVIEW':
      return 'rec-funnel-bar rec-funnel-bar--interview';
    case 'OFFER':
      return 'rec-funnel-bar rec-funnel-bar--offer';
    case 'HIRED':
      return 'rec-funnel-bar rec-funnel-bar--hired';
    default:
      return 'rec-funnel-bar rec-funnel-bar--applied';
  }
}

export const RecruitmentFunnelChart: React.FC<RecruitmentFunnelChartProps> = ({ funnel }) => {
  const maxCount = funnel.reduce((max, item) => Math.max(max, item.count), 0);

  return (
    <div className="rec-funnel-list" data-testid="recruitment-funnel-chart">
      {funnel.map((item) => {
        const widthPct =
          maxCount > 0 && item.count > 0
            ? Math.max(4, Math.min(100, Math.round((item.count * 100) / maxCount)))
            : 0;

        return (
          <div
            key={item.step}
            className="rec-funnel-item"
            data-testid={`funnel-step-${item.step}`}
          >
            <div className="rj-row-between">
              <span className="rj-strong">{item.label}</span>
              <span className="rj-tabular-nums rec-cell-subtext">
                {item.count.toLocaleString('vi-VN')} ({item.rate.toFixed(2)}%)
              </span>
            </div>
            <div
              className="rec-funnel-track"
              role="progressbar"
              aria-label={item.label}
              aria-valuenow={item.count}
              aria-valuemin={0}
              aria-valuemax={Math.max(maxCount, 1)}
            >
              <div className={getFunnelBarClass(item.step)} style={{ width: `${widthPct}%` }} />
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
  readonly lineClass: string;
  readonly dotClass: string;
  readonly swatchClass: string;
}

const DAILY_SERIES: readonly SeriesDescriptor[] = [
  {
    key: 'views',
    label: 'Lượt xem',
    lineClass: 'rec-chart-line rec-chart-line--views',
    dotClass: 'rec-chart-dot--views',
    swatchClass: 'rec-legend-swatch rec-legend-swatch--views',
  },
  {
    key: 'applied',
    label: 'Ứng tuyển',
    lineClass: 'rec-chart-line rec-chart-line--applied',
    dotClass: 'rec-chart-dot--applied',
    swatchClass: 'rec-legend-swatch rec-legend-swatch--applied',
  },
  {
    key: 'interview',
    label: 'Phỏng vấn',
    lineClass: 'rec-chart-line rec-chart-line--interview',
    dotClass: 'rec-chart-dot--interview',
    swatchClass: 'rec-legend-swatch rec-legend-swatch--interview',
  },
  {
    key: 'offer',
    label: 'Offer',
    lineClass: 'rec-chart-line rec-chart-line--offer',
    dotClass: 'rec-chart-dot--offer',
    swatchClass: 'rec-legend-swatch rec-legend-swatch--offer',
  },
  {
    key: 'hired',
    label: 'Nhận việc',
    lineClass: 'rec-chart-line rec-chart-line--hired',
    dotClass: 'rec-chart-dot--hired',
    swatchClass: 'rec-legend-swatch rec-legend-swatch--hired',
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

  const gridTicks = [0, 0.5, 1].map((ratio) => ({
    value: Math.round(maxValue * ratio),
    y: padTop + plotH - ratio * plotH,
  }));

  const labelStep = Math.max(1, Math.ceil(count / 7));

  return (
    <div className="rj-stack-sm" data-testid="recruitment-daily-chart">
      <div className="rec-legend-row" aria-label="Chú giải biểu đồ theo ngày">
        {DAILY_SERIES.map((series) => (
          <span key={series.key} className="rec-legend-item">
            <span className={series.swatchClass} aria-hidden="true" />
            <span>{series.label}</span>
          </span>
        ))}
      </div>

      <div className="rec-chart-svg-wrap">
        <svg
          className="rec-chart-svg"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Biểu đồ hiệu quả tuyển dụng theo ngày"
        >
          {gridTicks.map((tick) => (
            <g key={tick.value}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={width - padRight}
                y2={tick.y}
                className="rec-chart-gridline"
              />
              <text x={4} y={tick.y + 4} className="rec-chart-axis-text">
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
                {byDay.length > 1 && <polyline points={points} className={series.lineClass} />}
                {byDay.map((row, idx) => (
                  <circle
                    key={`${series.key}-${row.day}`}
                    cx={toX(idx)}
                    cy={toY(row[series.key])}
                    r={byDay.length > 20 ? 2 : 3}
                    className={series.dotClass}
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
            return (
              <text
                key={`axis-${row.day}`}
                x={toX(idx)}
                y={height - 8}
                textAnchor="middle"
                className="rec-chart-axis-text"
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
