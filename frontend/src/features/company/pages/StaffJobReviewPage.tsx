import React, { useEffect, useRef, useState } from 'react';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { Select } from '../../../shared/components/Select';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  approveStaffJob,
  closeStaffJob,
  fetchStaffJob,
  fetchStaffJobs,
  rejectStaffJob,
  type ModerationStatus,
  type StaffJobDetail,
  type StaffJobPage,
} from '../api/staffModerationApi';
import { ModerationDialog } from '../components/ModerationDialog';
import { formatDateTimeVi } from '../utils/formatDateTime';

const STATUS_LABELS: Record<ModerationStatus, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Đã trả lại',
  CLOSED: 'Đã đóng',
};

type Action = 'approve' | 'reject' | 'close';

const DIALOGS: Record<Action, { title: string; confirm: string; reason?: string }> = {
  approve: { title: 'Duyệt JD', confirm: 'Duyệt' },
  reject: { title: 'Trả lại JD', confirm: 'Trả lại', reason: 'Lý do trả lại' },
  close: { title: 'Đóng JD', confirm: 'Đóng JD' },
};

const TextBlock: React.FC<{ readonly label: string; readonly text: string | null }> = ({
  label,
  text,
}) => (
  <div className="rj-stack-xs">
    <h3 className="rj-fact-label">{label}</h3>
    <p className="rj-fact-value" style={{ whiteSpace: 'pre-line' }}>
      {text?.trim() || 'Chưa cập nhật'}
    </p>
  </div>
);

export const StaffJobReviewPage: React.FC = () => {
  const [status, setStatus] = useState<ModerationStatus>('PENDING');
  const [page, setPage] = useState(1);
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<{ key: string; data: StaffJobPage | null } | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<StaffJobDetail | null>(null);
  const [detailFailed, setDetailFailed] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const loadKey = `${status}:${page}:${nonce}`;
  const loading = result?.key !== loadKey;
  const list = result?.data ?? null;
  const noticeRef = useRef<HTMLDivElement | null>(null);

  // The action button leaves the page with the handled JD, so move focus to the outcome.
  useEffect(() => {
    if (notice) {
      noticeRef.current?.focus();
    }
  }, [notice]);

  useEffect(() => {
    const controller = new AbortController();
    fetchStaffJobs(status, page, controller.signal)
      .then((data) => setResult({ key: loadKey, data }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setResult({ key: loadKey, data: null });
        }
      });
    return () => controller.abort();
  }, [status, page, loadKey]);

  useEffect(() => {
    if (selectedId === null) {
      return;
    }
    const controller = new AbortController();
    fetchStaffJob(selectedId, controller.signal)
      .then((data) => {
        setDetail(data);
        setDetailFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setDetailFailed(true);
        }
      });
    return () => controller.abort();
  }, [selectedId, nonce]);

  const select = (id: number | null) => {
    setSelectedId(id);
    setDetail(null);
    setDetailFailed(false);
  };

  const confirm = async (reason: string) => {
    if (!detail || !action) {
      return;
    }
    if (action === 'approve') {
      await approveStaffJob(detail.id);
      setNotice(`Đã duyệt JD "${detail.title}".`);
    } else if (action === 'reject') {
      await rejectStaffJob(detail.id, reason);
      setNotice(`Đã trả lại JD "${detail.title}".`);
    } else {
      await closeStaffJob(detail.id);
      setNotice(`Đã đóng JD "${detail.title}".`);
    }
    setAction(null);
    select(null);
    setNonce((n) => n + 1);
  };

  return (
    <RoleHomeLayout
      roleTitle="Nhân viên vận hành"
      roleBadgeClass="rj-role-staff"
      roleIcon="building"
      hideAccountCard
      density="dense"
    >
      <div className="rj-page rj-stack-md">
        <header className="rj-cmd-header">
          <div className="rj-cmd-header-main">
            <h1 className="rj-cmd-title">Duyệt JD</h1>
            <p className="rj-cmd-sub">Kiểm tra tin tuyển dụng trước khi hiển thị với ứng viên.</p>
          </div>
          <div className="rj-cmd-actions">
            <Select
              label="Trạng thái"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as ModerationStatus);
                setPage(1);
                select(null);
              }}
            >
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        </header>

        {notice && (
          <div ref={noticeRef} tabIndex={-1} className="rj-alert rj-alert-success" role="status">
            <Icon name="check-circle" size={16} />
            <span>{notice}</span>
          </div>
        )}

        <div className="rj-grid-8-4">
          <section className="rj-docked-panel" aria-label="Chi tiết JD">
            <div className="rj-docked-panel-body rj-stack-md">
              {selectedId === null ? (
                <p>Chọn một JD trong danh sách để xem chi tiết.</p>
              ) : detailFailed ? (
                <div className="rj-alert rj-alert-danger" role="alert">
                  <Icon name="alert-circle" size={16} />
                  <span>Lỗi: Không thể tải chi tiết JD.</span>
                </div>
              ) : !detail ? (
                <ListSkeleton count={3} label="Đang tải chi tiết JD..." />
              ) : (
                <>
                  <div className="rj-stack-xs">
                    <h2 className="rj-docked-panel-title">{detail.title}</h2>
                    <p>{detail.companyName}</p>
                  </div>
                  <dl className="rj-facts-grid rj-list-reset">
                    <div className="rj-fact-box">
                      <dt className="rj-fact-label">Địa điểm</dt>
                      <dd className="rj-fact-value">{detail.location || 'Chưa cập nhật'}</dd>
                    </div>
                    <div className="rj-fact-box">
                      <dt className="rj-fact-label">Mức lương</dt>
                      <dd className="rj-fact-value">{detail.salaryRange || 'Thoả thuận'}</dd>
                    </div>
                    <div className="rj-fact-box">
                      <dt className="rj-fact-label">Số lượng</dt>
                      <dd className="rj-fact-value">{detail.quantity ?? 1}</dd>
                    </div>
                    <div className="rj-fact-box">
                      <dt className="rj-fact-label">Hạn nộp</dt>
                      <dd className="rj-fact-value">{formatDateTimeVi(detail.deadline)}</dd>
                    </div>
                  </dl>
                  <TextBlock label="Mô tả công việc" text={detail.description} />
                  <TextBlock label="Yêu cầu ứng viên" text={detail.requirements} />
                  <TextBlock label="Quyền lợi" text={detail.benefits} />
                  <div className="rj-stack-xs">
                    <h3 className="rj-fact-label">Kỹ năng yêu cầu</h3>
                    <ul>
                      {detail.skills.map((skill) => (
                        <li key={skill.skillCode}>
                          {skill.skillName}: tối thiểu {skill.minScore} điểm
                          {skill.required ? ' (bắt buộc)' : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {detail.rejectionReason && (
                    <TextBlock label="Lý do trả lại" text={detail.rejectionReason} />
                  )}
                  <div className="rj-row">
                    {detail.status === 'PENDING' && (
                      <>
                        <button
                          type="button"
                          className="rj-btn rj-btn-primary"
                          onClick={() => setAction('approve')}
                        >
                          Duyệt
                        </button>
                        <button
                          type="button"
                          className="rj-btn rj-btn-secondary"
                          onClick={() => setAction('reject')}
                        >
                          Trả lại
                        </button>
                      </>
                    )}
                    {detail.status === 'APPROVED' && (
                      <button
                        type="button"
                        className="rj-btn rj-btn-secondary"
                        onClick={() => setAction('close')}
                      >
                        Đóng JD
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="rj-docked-panel" aria-label="Danh sách JD">
            <div className="rj-docked-panel-head">
              <h2 className="rj-docked-panel-title">
                {STATUS_LABELS[status]} ({list?.totalItems ?? 0})
              </h2>
            </div>
            <div className="rj-docked-panel-body rj-stack-sm">
              {loading ? (
                <ListSkeleton count={4} label="Đang tải danh sách JD..." />
              ) : !list ? (
                <ErrorState
                  headingLevel={3}
                  title="Không thể tải danh sách JD"
                  message="Vui lòng thử lại."
                  onRetry={() => setNonce((n) => n + 1)}
                />
              ) : list.items.length === 0 ? (
                <EmptyState
                  headingLevel={3}
                  icon="file-check"
                  title="Không có JD nào"
                  description="Chưa có JD ở trạng thái này."
                />
              ) : (
                <ul className="rj-list-reset rj-stack-sm">
                  {list.items.map((job) => (
                    <li key={job.id}>
                      <button
                        type="button"
                        className={`rj-btn rj-btn-block ${
                          job.id === selectedId ? 'rj-btn-primary' : 'rj-btn-secondary'
                        }`}
                        aria-pressed={job.id === selectedId}
                        onClick={() => select(job.id)}
                      >
                        <span>
                          {job.title}
                          <br />
                          {job.companyName} · {formatDateTimeVi(job.submittedAt)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {list && list.totalPages > 1 && (
                <Pagination
                  currentPage={page}
                  totalPages={list.totalPages}
                  onPageChange={(next) => {
                    setPage(next);
                    select(null);
                  }}
                  ariaLabel="Phân trang danh sách JD"
                />
              )}
            </div>
          </section>
        </div>

        {action && detail && (
          <ModerationDialog
            title={DIALOGS[action].title}
            subtitle={`${detail.title} · ${detail.companyName}`}
            confirmLabel={DIALOGS[action].confirm}
            reasonLabel={DIALOGS[action].reason}
            onConfirm={confirm}
            onClose={() => setAction(null)}
          />
        )}
      </div>
    </RoleHomeLayout>
  );
};

export default StaffJobReviewPage;
