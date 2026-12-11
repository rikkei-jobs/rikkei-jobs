import React from 'react';
import { UserAvatar } from '../../../shared/components/Avatar';
import { Icon, type IconName } from '../../../shared/components/Icon';
import type { EvaluationContext, MentorEvaluationStatus, MentorEvaluationTask } from '../types';
import {
  formatEvaluationDeadline,
  formatEvaluationTaskContext,
} from '../utils/evaluationFormatters';

export interface MentorEvaluationRowProps {
  readonly task: MentorEvaluationTask;
  readonly context: EvaluationContext;
  readonly onCreate: (task: MentorEvaluationTask) => void;
  readonly onEdit: (task: MentorEvaluationTask) => void;
  readonly onView: (task: MentorEvaluationTask) => void;
}

const STATUS_META: Readonly<
  Record<MentorEvaluationStatus, { readonly label: string; readonly icon: IconName }>
> = {
  NOT_STARTED: { label: 'Chưa làm', icon: 'clock' },
  DRAFT: { label: 'Nháp', icon: 'pencil' },
  SUBMITTED: { label: 'Đã gửi', icon: 'check-circle' },
};

export const MentorEvaluationRow: React.FC<MentorEvaluationRowProps> = ({
  task,
  context,
  onCreate,
  onEdit,
  onView,
}) => {
  const statusSlug = task.status.toLowerCase().replace('_', '-');
  const statusMeta = STATUS_META[task.status];
  const contextName = formatEvaluationTaskContext(task, context);
  const deadlineLabel = formatEvaluationDeadline(task.deadline);
  const contextColumnLabel = context === 'INTERNSHIP' ? 'Đợt thực tập' : 'Vòng phỏng vấn';
  const emailAtIndex = task.email.indexOf('@');

  const handleEditOrCreate = () => {
    if (task.status === 'NOT_STARTED') {
      onCreate(task);
    } else if (task.status === 'DRAFT') {
      onEdit(task);
    }
  };

  return (
    <tr>
      <td data-label="Ứng viên">
        <div className="rj-row me-candidate-cell">
          <UserAvatar name={task.fullName} size="sm" />
          <div className="me-candidate">
            <strong>{task.fullName}</strong>
            <span>
              {emailAtIndex > 0 ? (
                <>
                  {task.email.slice(0, emailAtIndex + 1)}
                  <wbr />
                  {task.email.slice(emailAtIndex + 1)}
                </>
              ) : (
                task.email
              )}
            </span>
          </div>
        </div>
      </td>

      <td data-label={contextColumnLabel}>
        <span className="me-context-text">{contextName}</span>
      </td>

      <td data-label="Hạn">
        <span className="me-deadline rj-tabular-nums">{deadlineLabel}</span>
      </td>

      <td data-label="Trạng thái">
        <span
          className={`rj-badge ${
            statusSlug === 'submitted'
              ? 'rj-badge-success'
              : statusSlug === 'draft'
                ? 'rj-badge-warning'
                : 'rj-badge-error'
          }`}
        >
          <Icon name={statusMeta.icon} size={14} />
          <span>{statusMeta.label}</span>
        </span>
      </td>

      <td data-label="Thao tác" className="me-actions-cell">
        <div className="rj-row me-row-actions">
          {task.status !== 'SUBMITTED' && (
            <button
              type="button"
              className="rj-btn rj-btn-primary rj-btn-sm"
              onClick={handleEditOrCreate}
              aria-label={
                task.status === 'NOT_STARTED'
                  ? `Tạo phiếu đánh giá cho ${task.fullName} — ${contextName}`
                  : `Chỉnh sửa phiếu đánh giá cho ${task.fullName} — ${contextName}`
              }
              title={task.status === 'NOT_STARTED' ? 'Tạo phiếu' : 'Chỉnh sửa phiếu'}
            >
              <Icon name="pencil" size={16} />
              <span>{task.status === 'NOT_STARTED' ? 'Tạo phiếu' : 'Chấm điểm'}</span>
            </button>
          )}

          {task.status !== 'NOT_STARTED' && (
            <button
              type="button"
              className="rj-btn rj-btn-secondary rj-btn-sm"
              onClick={() => onView(task)}
              aria-label={`Xem phiếu đánh giá cho ${task.fullName} — ${contextName}`}
              title="Xem phiếu"
            >
              <Icon name="eye" size={16} />
              <span>Xem</span>
            </button>
          )}
        </div>
      </td>
    </tr>
  );
};
