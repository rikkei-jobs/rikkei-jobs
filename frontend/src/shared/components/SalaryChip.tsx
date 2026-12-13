import React from 'react';
import { Icon } from './Icon';

export interface SalaryChipProps {
  readonly salaryRange?: string | null;
  readonly showIcon?: boolean;
  readonly className?: string;
}

export const SalaryChip: React.FC<SalaryChipProps> = ({
  salaryRange,
  showIcon = true,
  className,
}) => {
  const trimmed = typeof salaryRange === 'string' ? salaryRange.trim() : '';
  const hasSalary = trimmed.length > 0;
  const displayText = hasSalary ? trimmed : 'Thỏa thuận';

  const classes = [
    'rj-salary-chip',
    'rj-tabular-nums',
    hasSalary ? '' : 'rj-salary-chip--neutral',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span className={classes}>
      {showIcon && <Icon name="banknote" size={16} />}
      <span>{displayText}</span>
    </span>
  );
};
