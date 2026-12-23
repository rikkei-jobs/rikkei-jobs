import React, { useEffect, useState } from 'react';
import { Icon } from '../../../shared/components/Icon';
import { Pagination } from '../../../shared/components/Pagination';
import {
  fetchCompanyHistory,
  lockStaffCompany,
  unlockStaffCompany,
  type CompanyHistoryEntry,
  type CompanyHistoryPage,
} from '../api/staffModerationApi';
import { formatDateTimeVi } from '../utils/formatDateTime';
import { ModerationDialog } from './ModerationDialog';

const ACTION_LABELS: Record<CompanyHistoryEntry['action'], string> = {
  LOCK: 'Khóa doanh nghiệp',
  UNLOCK: 'Mở khóa doanh nghiệp',
  APPROVE_JD: 'Duyệt JD',
  REJECT_JD: 'Trả lại JD',
};

export interface CompanyModerationPanelProps {
  readonly companyId: number;
  readonly companyName: string;
  readonly locked: boolean;
  /** Called after a lock or unlock so the page can reload the company. */
  readonly onChanged: () => void;
}

export const CompanyModerationPanel: React.FC<CompanyModerationPanelProps> = ({
  companyId,
  companyName,
  locked,
  onChanged,
}) => {
  const [page, setPage] = useState(1);
  const [nonce, setNonce] = useState(0);
  const [history, setHistory] = useState<CompanyHistoryPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchCompanyHistory(companyId, page, controller.signal)
      .then((result) => {
        setHistory(result);
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setFailed(true);
        }
      });
    return () => controller.abort();
  }, [companyId, page, nonce]);

  const confirm = async (reason: string) => {
    if (locked) {
      await unlockStaffCompany(companyId);
    } else {
      await lockStaffCompany(companyId, reason);
    }
    setConfirming(false);
    setPage(1);
    setNonce((n) => n + 1);
    onChanged();
  };

  return (
    <section className="rj-docked-panel" aria-labelledby="company-history-heading">
      <div className="rj-docked-panel-head">
        <h2 id="company-history-heading" className="rj-docked-panel-title">
          Lịch sử thao tác
        </h2>
        <button
          type="button"
          className={`rj-btn rj-btn-sm ${locked ? 'rj-btn-primary' : 'rj-btn-secondary'}`}
          onClick={() => setConfirming(true)}
        >
          <Icon name={locked ? 'check-circle' : 'alert-circle'} size={16} />
          <span>{locked ? 'Mở khóa doanh nghiệp' : 'Khóa doanh nghiệp'}</span>
        </button>
      </div>
      <div className="rj-docked-panel-body rj-stack-sm">
        {failed ? (
          <div className="rj-alert rj-alert-danger" role="alert">
            <Icon name="alert-circle" size={16} />
            <span>Lỗi: Không thể tải lịch sử thao tác.</span>
          </div>
        ) : !history ? (
          <p role="status">Đang tải lịch sử...</p>
        ) : history.items.length === 0 ? (
          <p>Chưa có thao tác nào với doanh nghiệp này.</p>
        ) : (
          <>
            <ul className="rj-list-reset rj-stack-sm">
              {history.items.map((entry) => (
                <li key={entry.id} className="rj-fact-box">
                  <span className="rj-fact-label">
                    {formatDateTimeVi(entry.createdAt)} · {entry.staffName ?? 'Cán bộ'}
                  </span>
                  <span className="rj-fact-value">
                    {ACTION_LABELS[entry.action]}
                    {entry.targetTitle ? `: ${entry.targetTitle}` : ''}
                  </span>
                  {entry.reason && <span>Lý do: {entry.reason}</span>}
                </li>
              ))}
            </ul>
            {history.totalPages > 1 && (
              <Pagination
                currentPage={page}
                totalPages={history.totalPages}
                onPageChange={setPage}
                ariaLabel="Phân trang lịch sử thao tác"
              />
            )}
          </>
        )}
      </div>
      {confirming && (
        <ModerationDialog
          title={locked ? 'Mở khóa doanh nghiệp' : 'Khóa doanh nghiệp'}
          subtitle={
            locked
              ? `${companyName}: HR đăng nhập lại được và JD đã duyệt hiện trở lại.`
              : `${companyName}: mọi HR không đăng nhập được và JD đã duyệt bị ẩn.`
          }
          confirmLabel={locked ? 'Mở khóa' : 'Khóa'}
          reasonLabel={locked ? undefined : 'Lý do khóa'}
          onConfirm={confirm}
          onClose={() => setConfirming(false)}
        />
      )}
    </section>
  );
};
