import React from 'react';
import { EmptyState } from '../../../shared/components/EmptyState';
import type { GapItem, GapPriority } from '../types';
import { formatScore } from '../skillLabels';

const PRIORITY_META: Record<GapPriority, { readonly label: string; readonly badgeClass: string }> =
  {
    HIGH: { label: 'Cao', badgeClass: 'rj-badge-error' },
    MEDIUM: { label: 'Trung bình', badgeClass: 'rj-badge-warning' },
    LOW: { label: 'Thấp', badgeClass: 'rj-badge-info' },
  };

export interface GapSkillsTableProps {
  readonly items: readonly GapItem[];
  readonly headingLevel?: 2 | 3 | 4 | 'none';
}

export const GapSkillsTable: React.FC<GapSkillsTableProps> = ({ items, headingLevel = 3 }) => {
  if (items.length === 0) {
    return (
      <EmptyState
        compact
        icon="check-circle"
        headingLevel={headingLevel}
        title="Đạt toàn bộ yêu cầu kỹ năng"
        description="Bạn đã đáp ứng toàn bộ kỹ năng của mục tiêu này."
      />
    );
  }

  return (
    <div className="rj-table-wrap">
      <table className="rj-data-table" aria-label="Kỹ năng còn thiếu">
        <thead>
          <tr>
            <th scope="col">Kỹ năng</th>
            <th scope="col" className="is-numeric">
              Yêu cầu
            </th>
            <th scope="col" className="is-numeric">
              Hiện tại
            </th>
            <th scope="col" className="is-numeric">
              Thiếu
            </th>
            <th scope="col">Ưu tiên</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const priorityMeta = PRIORITY_META[item.priority];
            return (
              <tr key={item.skillCode} data-testid={`gap-${item.skillCode}`}>
                <th scope="row">
                  <div>{item.skillName}</div>
                  <span className="gap-skill-code">{item.skillCode}</span>
                </th>
                <td className="is-numeric">{formatScore(item.required)}</td>
                <td className="is-numeric">{formatScore(item.current)}</td>
                <td className="is-numeric gap-deficit">{formatScore(item.gap)}</td>
                <td>
                  <span
                    className={`rj-badge ${priorityMeta.badgeClass} gap-priority gap-priority-${item.priority.toLowerCase()}`}
                  >
                    {priorityMeta.label}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
