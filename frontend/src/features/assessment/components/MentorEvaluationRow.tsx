import React from 'react';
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
      </td>

      <td data-label={contextColumnLabel}>
        <span className="me-context-text">{contextName}</span>
      </td>

      <td data-label="Hạn">
        <span className="me-deadline rj-tabular-nums">{deadlineLabel}</span>
      </td>

      <td data-label="Trạng thái">
        <span className={`me-badge me-badge--${statusSlug}`}>
          <Icon name={statusMeta.icon} size={14} />
          <span>{statusMeta.label}</span>
        </span>
      </td>

      <td data-label="Thao tác">
        <div className="me-actions">
          {task.status !== 'SUBMITTED' && (
            <button
              type="button"
              className="me-action-btn"
              onClick={handleEditOrCreate}
              aria-label={
                task.status === 'NOT_STARTED'
                  ? `Tạo phiếu đánh giá cho ${task.fullName} — ${contextName}`
                  : `Chỉnh sửa phiếu đánh giá cho ${task.fullName} — ${contextName}`
              }
              title={task.status === 'NOT_STARTED' ? 'Tạo phiếu' : 'Chỉnh sửa phiếu'}
            >
              <Icon name="pencil" size={18} />
            </button>
          )}

          {task.status !== 'NOT_STARTED' && (
            <button
              type="button"
              className="me-action-btn"
              onClick={() => onView(task)}
              aria-label={`Xem phiếu đánh giá cho ${task.fullName} — ${contextName}`}
              title="Xem phiếu"
            >
              <Icon name="eye" size={18} />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
};
