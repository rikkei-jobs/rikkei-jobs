import React, { useId } from 'react';
import type { WeeklyAcceptedTask } from '../types';

export interface WeeklyTasksChartProps {
  readonly weeks: readonly WeeklyAcceptedTask[];
  readonly headingLevel?: 2 | 3 | 4;
  readonly title?: string;
  readonly nestedInWell?: boolean;
}

const formatFallbackWeekLabel = (weekStart: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(weekStart.trim());
  if (match) {
    return `${match[3]}/${match[2]}`;
  }
  return weekStart;
};

export const WeeklyTasksChart: React.FC<WeeklyTasksChartProps> = ({
  weeks,
  headingLevel = 3,
  title = 'Số task nghiệm thu theo tuần',
  nestedInWell = false,
}) => {
  const titleId = useId();
  const HeadingTag = headingLevel === 2 ? 'h2' : headingLevel === 4 ? 'h4' : 'h3';
  const safeWeeks = Array.isArray(weeks) ? weeks : [];
  const totalCount = safeWeeks.reduce((sum, item) => sum + item.acceptedCount, 0);

  if (safeWeeks.length === 0) {
    return (
      <section className="rj-stack-xs" aria-labelledby={titleId}>
        <HeadingTag id={titleId} className="rj-role-card-title">
          {title}
        </HeadingTag>
        <p className="rj-role-card-desc rj-mb-0">Chưa có task được nghiệm thu theo tuần.</p>
      </section>
    );
  }

  const maxCount = Math.max(1, ...safeWeeks.map((item) => item.acceptedCount));
  const leftPad = 38;
  const rightPad = 14;
  const topPad = 24;
  const chartHeight = 104;
  const bottomPad = 32;
  const barSlot = 62;
  const svgWidth = Math.max(320, leftPad + rightPad + safeWeeks.length * barSlot);
  const svgHeight = topPad + chartHeight + bottomPad;
  const plotWidth = svgWidth - leftPad - rightPad;
  const stepWidth = plotWidth / safeWeeks.length;
  const barWidth = Math.min(34, Math.max(18, stepWidth * 0.52));
  const yTicks = maxCount === 1 ? [0, 1] : [0, Math.ceil(maxCount / 2), maxCount];
  const baselineY = topPad + chartHeight;
  const ariaSummary = safeWeeks
    .map((item) => {
      const label = item.weekLabel || formatFallbackWeekLabel(item.weekStart);
      return `Tuần ${label}: ${item.acceptedCount} task`;
    })
    .join('; ');

  return (
    <section
      className={`${nestedInWell ? 'rj-divider-top' : 'rj-surface-card--inset'} rj-stack-sm`}
      aria-labelledby={titleId}
    >
      <div className="rj-row-between">
        <HeadingTag id={titleId} className="rj-role-card-title">
          {title}
        </HeadingTag>
        <span className="rj-badge rj-badge-neutral rj-tabular-nums">{totalCount} task</span>
      </div>

      <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
        <svg
          style={{
            display: 'block',
            width: '100%',
            height: 'auto',
            minWidth: safeWeeks.length > 5 ? `${svgWidth}px` : undefined,
          }}
          fontSize={14}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          role="img"
          aria-label={`${title}: ${ariaSummary}`}
        >
          {yTicks.map((tick) => {
            const y = baselineY - (tick / maxCount) * chartHeight;
            return (
              <g key={tick}>
                <line
                  x1={leftPad}
                  y1={y}
                  x2={svgWidth - rightPad}
                  y2={y}
                  stroke="var(--rj-color-border-hairline)"
                  strokeWidth="1"
                />
                <text
                  x={leftPad - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--rj-color-text-secondary)"
                  fontFamily="var(--rj-font-mono)"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {safeWeeks.map((week, index) => {
            const label = week.weekLabel || formatFallbackWeekLabel(week.weekStart);
            const barHeight =
              week.acceptedCount > 0
                ? Math.max(6, (week.acceptedCount / maxCount) * chartHeight)
                : 0;
            const centerX = leftPad + stepWidth * (index + 0.5);
            const barX = centerX - barWidth / 2;
            const barY = baselineY - barHeight;

            return (
              <g key={week.weekStart}>
                {barHeight > 0 && (
                  <rect
                    x={barX}
                    y={barY}
                    width={barWidth}
                    height={barHeight}
                    rx="4"
                    fill="var(--rj-color-brand-primary)"
                  />
                )}
                <text
                  x={centerX}
                  y={Math.max(14, barY - 6)}
                  textAnchor="middle"
                  fill="var(--rj-color-text-primary)"
                  fontFamily="var(--rj-font-mono)"
                  fontWeight="700"
                >
                  {week.acceptedCount}
                </text>
                <text
                  x={centerX}
                  y={baselineY + 18}
                  textAnchor="middle"
                  fill="var(--rj-color-text-secondary)"
                  fontFamily="var(--rj-font-mono)"
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};

export default WeeklyTasksChart;
