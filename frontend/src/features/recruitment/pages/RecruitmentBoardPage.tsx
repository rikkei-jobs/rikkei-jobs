import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { useAuth } from '../../identity/context/useAuth';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  getJobBoard,
  getMyCompanyJobs,
  getStaffCompanies,
  getStaffCompanyJobs,
  transitionApplicationStatus,
} from '../api/recruitmentApi';
import { BoardApplicationDrawer } from '../components/BoardApplicationDrawer';
import '../styles/recruitment.css';
import type {
  ApplicationStatus,
  BoardCardItem,
  BoardColumn,
  CompanyJobOption,
  CompanySummaryOption,
  JobBoardData,
} from '../types';
import { KANBAN_COLUMN_LABELS, applyOptimisticMove } from '../utils/kanbanUtils';

function KanbanCardView({
  item,
  readOnly,
  isDragging = false,
  onSelect,
  dragHandleProps,
}: {
  readonly item: BoardCardItem;
  readonly readOnly: boolean;
  readonly isDragging?: boolean;
  readonly onSelect?: (applicationId: number) => void;
  readonly dragHandleProps?: Record<string, unknown>;
}) {
  return (
    <div
      className={[
        'rj-rec-kanban-card',
        isDragging ? 'rj-rec-kanban-card-dragging' : '',
        readOnly ? 'rj-rec-kanban-card-readonly' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="rj-rec-kanban-card-top">
        <button
          type="button"
          className="rj-rec-btn rj-rec-btn-secondary"
          style={{
            padding: '4px 8px',
            minHeight: 'auto',
            border: 'none',
            background: 'transparent',
            textAlign: 'left',
            fontWeight: 700,
          }}
          onClick={() => onSelect?.(item.applicationId)}
        >
          <span className="rj-rec-kanban-card-name">
            {item.candidateName || `Ứng viên #${item.candidateUserId}`}
          </span>
        </button>
        <span className="rj-rec-badge rj-rec-badge-success rj-rec-tabular">{item.matchScore}%</span>
      </div>

      <div className="rj-rec-kanban-card-meta">
        <span>{item.candidateEmail}</span>
        <span className="rj-rec-tabular">
          Nộp: {new Date(item.appliedAt).toLocaleDateString('vi-VN')}
        </span>
        {item.nextInterviewAt && (
          <span className="rj-rec-tabular" style={{ color: 'var(--rj-color-status-info-text)' }}>
            PV: {new Date(item.nextInterviewAt).toLocaleString('vi-VN')}
          </span>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span className="rj-rec-subtitle" style={{ fontSize: '0.75rem', margin: 0 }}>
            #{item.applicationId}
          </span>
          {!readOnly && dragHandleProps && (
            <button
              type="button"
              className="rj-rec-kanban-drag-handle"
              aria-label={`Di chuyển ${item.candidateName || `Ứng viên #${item.candidateUserId}`}`}
              {...dragHandleProps}
            >
              Kéo
            </button>
          )}
        </div>
        <button
          type="button"
          className="rj-rec-btn rj-rec-btn-secondary"
          style={{ minHeight: '30px', padding: '4px 10px', fontSize: '0.75rem' }}
          onClick={() => onSelect?.(item.applicationId)}
        >
          <Icon name="eye" size={12} />
          <span>Chi tiết</span>
        </button>
      </div>
    </div>
  );
}

function DraggableKanbanCard({
  item,
  status,
  readOnly,
  onSelect,
}: {
  readonly item: BoardCardItem;
  readonly status: ApplicationStatus;
  readonly readOnly: boolean;
  readonly onSelect: (applicationId: number) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `card-${item.applicationId}`,
    data: { applicationId: item.applicationId, status, item },
    disabled: readOnly,
  });

  const handleProps = readOnly ? undefined : { ...attributes, ...listeners };

  return (
    <div ref={setNodeRef} data-testid={`kanban-card-${item.applicationId}`}>
      <KanbanCardView
        item={item}
        readOnly={readOnly}
        isDragging={isDragging}
        onSelect={onSelect}
        dragHandleProps={handleProps}
      />
    </div>
  );
}

function DroppableKanbanColumn({
  column,
  filteredItems,
  readOnly,
  onSelectCard,
}: {
  readonly column: BoardColumn;
  readonly filteredItems: readonly BoardCardItem[];
  readonly readOnly: boolean;
  readonly onSelectCard: (applicationId: number) => void;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `col-${column.status}`,
    data: { status: column.status },
    disabled: readOnly,
  });

  const label = KANBAN_COLUMN_LABELS[column.status] ?? column.status;

  return (
    <section
      ref={setNodeRef}
      data-testid={`kanban-col-${column.status}`}
      aria-label={`Cột ${label}`}
      className={isOver ? 'rj-rec-kanban-col rj-rec-kanban-col-over' : 'rj-rec-kanban-col'}
    >
      <div className="rj-rec-kanban-col-head">
        <h3 className="rj-rec-kanban-col-title">{label}</h3>
        <span
          className="rj-rec-badge rj-rec-badge-muted rj-rec-tabular"
          data-testid={`kanban-count-${column.status}`}
        >
          {filteredItems.length}
        </span>
      </div>

      {filteredItems.length === 0 ? (
        <p className="rj-rec-week-empty">Chưa có ứng viên</p>
      ) : (
        <div className="rj-rec-kanban-list">
          {filteredItems.map((item) => (
            <DraggableKanbanCard
              key={item.applicationId}
              item={item}
              status={column.status}
              readOnly={readOnly}
              onSelect={onSelectCard}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export const RecruitmentBoardPage: React.FC = () => {
  const { user } = useAuth();
  const isStaff = user?.role === 'STAFF';

  const [companies, setCompanies] = useState<readonly CompanySummaryOption[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | ''>('');
  const [jobs, setJobs] = useState<readonly CompanyJobOption[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<number | ''>('');

  const [board, setBoard] = useState<JobBoardData | null>(null);
  const [loadingSelectors, setLoadingSelectors] = useState(true);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [searchText, setSearchText] = useState('');
  const [minMatchScore, setMinMatchScore] = useState<number>(0);
  const [activeCard, setActiveCard] = useState<BoardCardItem | null>(null);
  const [drawerApplicationId, setDrawerApplicationId] = useState<number | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  // 1. Load initial options (Companies for STAFF; own company JDs for HR)
  useEffect(() => {
    type SelectorResult =
      | { readonly kind: 'staff'; readonly companyList: readonly CompanySummaryOption[] }
      | { readonly kind: 'hr'; readonly jobList: readonly CompanyJobOption[] };

    const controller = new AbortController();
    let active = true;

    Promise.resolve()
      .then(async (): Promise<SelectorResult | null> => {
        if (!active) return null;
        setLoadingSelectors(true);
        setError(null);
        if (isStaff) {
          const companyList = await getStaffCompanies(controller.signal);
          return { kind: 'staff', companyList };
        }
        const jobList = await getMyCompanyJobs(controller.signal);
        return { kind: 'hr', jobList };
      })
      .then((res) => {
        if (!active || !res) return;
        if (res.kind === 'staff') {
          setCompanies(res.companyList);
          if (res.companyList.length > 0) {
            setSelectedCompanyId(res.companyList[0].id);
          } else {
            setLoadingSelectors(false);
          }
        } else {
          setJobs(res.jobList);
          if (res.jobList.length > 0) {
            setSelectedJobId(res.jobList[0].id);
          }
          setLoadingSelectors(false);
        }
      })
      .catch((err: unknown) => {
        if (!active || (err instanceof Error && err.name === 'AbortError')) return;
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : isStaff
              ? 'Không thể tải danh sách doanh nghiệp.'
              : 'Không thể tải danh sách tin tuyển dụng của công ty.',
        );
        setLoadingSelectors(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [isStaff]);

  // 2. When STAFF picks a company, load its JDs
  useEffect(() => {
    if (!isStaff || selectedCompanyId === '') {
      return;
    }

    const controller = new AbortController();
    let active = true;

    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLoadingSelectors(true);
        setBoard(null);
        setSelectedJobId('');
        return getStaffCompanyJobs(Number(selectedCompanyId), controller.signal);
      })
      .then((jobList) => {
        if (!active || !jobList) return;
        setJobs(jobList);
        if (jobList.length > 0) {
          setSelectedJobId(jobList[0].id);
        }
        setLoadingSelectors(false);
      })
      .catch((err: unknown) => {
        if (!active || (err instanceof Error && err.name === 'AbortError')) return;
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Không thể tải danh sách tin tuyển dụng của doanh nghiệp.',
        );
        setLoadingSelectors(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [isStaff, selectedCompanyId]);

  const loadBoard = useCallback(async (jobId: number, signal?: AbortSignal) => {
    setLoadingBoard(true);
    setError(null);
    try {
      const data = await getJobBoard(jobId, signal);
      setBoard(data);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể tải dữ liệu bảng Kanban tuyển dụng.',
      );
    } finally {
      setLoadingBoard(false);
    }
  }, []);

  // 3. Load Kanban board whenever selectedJobId changes
  useEffect(() => {
    if (selectedJobId === '') {
      return;
    }
    const controller = new AbortController();
    Promise.resolve()
      .then(() => loadBoard(Number(selectedJobId), controller.signal))
      .catch(() => {
        // Error handled inside loadBoard
      });
    return () => controller.abort();
  }, [selectedJobId, loadBoard]);

  const effectiveReadOnly = Boolean(isStaff || board?.readOnly);

  const handleCardMove = useCallback(
    async (applicationId: number, fromStatus: ApplicationStatus, toStatus: ApplicationStatus) => {
      if (!board || effectiveReadOnly || fromStatus === toStatus) {
        return;
      }

      const previousBoard = board;
      setActionError(null);
      setActionSuccess(null);

      // Optimistic UI update immediately
      setBoard(applyOptimisticMove(board, applicationId, fromStatus, toStatus));

      try {
        await transitionApplicationStatus(applicationId, { toStatus });
        setActionSuccess(
          `Đã chuyển ứng viên #${applicationId} từ ${KANBAN_COLUMN_LABELS[fromStatus] ?? fromStatus} sang ${KANBAN_COLUMN_LABELS[toStatus] ?? toStatus}.`,
        );
        if (selectedJobId !== '') {
          await loadBoard(Number(selectedJobId));
        }
      } catch (err: unknown) {
        // Automatic rollback on invalid rule or API error
        setBoard(previousBoard);
        setActionError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Không thể chuyển trạng thái do vi phạm quy tắc nghiệp vụ.',
        );
      }
    },
    [board, effectiveReadOnly, loadBoard, selectedJobId],
  );

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as { readonly item?: BoardCardItem } | undefined;
    if (data?.item) {
      setActiveCard(data.item);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveCard(null);
    if (!event.over || effectiveReadOnly) {
      return;
    }

    const activeData = event.active.data.current as
      { readonly applicationId?: number; readonly status?: ApplicationStatus } | undefined;
    const overData = event.over.data.current as { readonly status?: ApplicationStatus } | undefined;

    if (!activeData?.applicationId || !activeData?.status || !overData?.status) {
      return;
    }

    void handleCardMove(activeData.applicationId, activeData.status, overData.status);
  };

  const filteredColumns = useMemo(() => {
    if (!board) {
      return [];
    }
    const query = searchText.trim().toLowerCase();
    return board.columns.map((col) => {
      const items = col.items.filter((item) => {
        if (item.matchScore < minMatchScore) {
          return false;
        }
        if (query !== '') {
          const matchesName = item.candidateName.toLowerCase().includes(query);
          const matchesEmail = item.candidateEmail.toLowerCase().includes(query);
          return matchesName || matchesEmail;
        }
        return true;
      });
      return { column: col, items };
    });
  }, [board, searchText, minMatchScore]);

  return (
    <RoleHomeLayout
      roleTitle={isStaff ? 'Cán bộ đào tạo (Staff)' : 'Doanh nghiệp (HR)'}
      roleBadgeClass={isStaff ? 'rj-role-staff' : 'rj-role-hr'}
      roleIcon={isStaff ? 'briefcase' : 'building'}
      description="Bảng Kanban quản lý ứng viên theo từng tin tuyển dụng (UT-04)"
      density="dense"
      hideAccountCard
    >
      <div className="rj-rec-page">
        <div className="rj-rec-top-bar">
          <div className="rj-rec-header">
            <h1 className="rj-rec-title">Bảng tuyển dụng Kanban (UT-04)</h1>
            <p className="rj-rec-subtitle">
              {effectiveReadOnly
                ? 'Chế độ chỉ xem cho Cán bộ: chọn doanh nghiệp và tin tuyển dụng để giám sát.'
                : 'Kéo thả thẻ ứng viên giữa các cột hợp lệ hoặc mở ngăn chi tiết để đặt lịch, chấm vòng phỏng vấn và gửi Offer.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Link
              to={isStaff ? '/staff/applications' : '/hr/recruitment'}
              className="rj-rec-btn rj-rec-btn-secondary"
            >
              <Icon name="arrow-left" size={16} />
              <span>Danh sách dạng bảng</span>
            </Link>
            {selectedJobId !== '' && (
              <button
                type="button"
                className="rj-rec-btn rj-rec-btn-primary"
                onClick={() => void loadBoard(Number(selectedJobId))}
              >
                <Icon name="refresh" size={16} />
                <span>Làm mới bảng</span>
              </button>
            )}
          </div>
        </div>

        <section className="rj-rec-card" aria-label="Chọn tin tuyển dụng và bộ lọc Kanban">
          <div className="rj-rec-kanban-toolbar">
            {isStaff && (
              <div className="rj-rec-field" style={{ minWidth: '240px', flex: 1 }}>
                <label htmlFor="board-company-select" className="rj-rec-label">
                  Chọn doanh nghiệp
                </label>
                <select
                  id="board-company-select"
                  className="rj-rec-select"
                  value={selectedCompanyId}
                  onChange={(e) => {
                    const nextVal = e.target.value ? Number(e.target.value) : '';
                    setSelectedCompanyId(nextVal);
                    if (nextVal === '') {
                      setJobs([]);
                      setSelectedJobId('');
                      setBoard(null);
                    }
                  }}
                  disabled={loadingSelectors}
                >
                  {companies.length === 0 ? (
                    <option value="">Không có doanh nghiệp</option>
                  ) : (
                    companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.taxCode})
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            <div className="rj-rec-field" style={{ minWidth: '260px', flex: 1 }}>
              <label htmlFor="board-job-select" className="rj-rec-label">
                Chọn tin tuyển dụng (JD)
              </label>
              <select
                id="board-job-select"
                className="rj-rec-select"
                value={selectedJobId}
                onChange={(e) => {
                  const nextJob = e.target.value ? Number(e.target.value) : '';
                  setSelectedJobId(nextJob);
                  if (nextJob === '') {
                    setBoard(null);
                  }
                }}
                disabled={loadingSelectors}
              >
                {jobs.length === 0 ? (
                  <option value="">Chưa có tin tuyển dụng</option>
                ) : (
                  jobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      #{job.id} - {job.title} ({job.status})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="rj-rec-field" style={{ minWidth: '220px', flex: 1 }}>
              <label htmlFor="board-search-candidate" className="rj-rec-label">
                Tìm theo tên / email ứng viên
              </label>
              <input
                id="board-search-candidate"
                type="search"
                className="rj-rec-input"
                placeholder="Nhập tên hoặc email..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </div>

            <div className="rj-rec-field" style={{ minWidth: '180px' }}>
              <label htmlFor="board-score-filter" className="rj-rec-label">
                Lọc điểm matching
              </label>
              <select
                id="board-score-filter"
                className="rj-rec-select"
                value={minMatchScore}
                onChange={(e) => setMinMatchScore(Number(e.target.value))}
              >
                <option value={0}>Tất cả điểm</option>
                <option value={75}>Từ 75% trở lên</option>
                <option value={80}>Từ 80% trở lên</option>
                <option value={85}>Từ 85% trở lên</option>
                <option value={90}>Từ 90% trở lên</option>
              </select>
            </div>
          </div>
        </section>

        {actionError && (
          <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
            <Icon name="alert-circle" size={18} />
            <div>
              <strong>Chuyển trạng thái không hợp lệ:</strong> {actionError}
            </div>
          </div>
        )}

        {actionSuccess && (
          <div className="rj-rec-banner rj-rec-banner-success" role="status">
            <Icon name="check-circle" size={18} />
            <span>{actionSuccess}</span>
          </div>
        )}

        {error && (
          <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
            <Icon name="alert-circle" size={18} />
            <span>{error}</span>
          </div>
        )}

        {(loadingSelectors || loadingBoard) && (
          <div className="rj-rec-banner rj-rec-banner-info" role="status">
            <Icon name="spinner" size={18} />
            <span>Đang tải dữ liệu bảng Kanban...</span>
          </div>
        )}

        {!loadingSelectors && !loadingBoard && !error && !board && (
          <div className="rj-rec-banner rj-rec-banner-info">
            <Icon name="briefcase" size={18} />
            <span>Vui lòng chọn một tin tuyển dụng để hiển thị bảng Kanban.</span>
          </div>
        )}

        {!loadingBoard && !error && board && (
          <>
            <div className="rj-rec-banner rj-rec-banner-info">
              <Icon name={effectiveReadOnly ? 'eye' : 'briefcase'} size={18} />
              <span>
                <strong>{board.jobTitle}</strong> &bull; {board.companyName}
                {effectiveReadOnly
                  ? ' — Chế độ chỉ đọc (STAFF không thể kéo thả hay chỉnh sửa)'
                  : ''}
              </span>
            </div>

            <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
              <div className="rj-rec-kanban-board" role="region" aria-label="Bảng 6 cột Kanban">
                {filteredColumns.map(({ column, items }) => (
                  <DroppableKanbanColumn
                    key={column.status}
                    column={column}
                    filteredItems={items}
                    readOnly={effectiveReadOnly}
                    onSelectCard={(id) => setDrawerApplicationId(id)}
                  />
                ))}
              </div>

              <DragOverlay>
                {activeCard ? <KanbanCardView item={activeCard} readOnly={false} /> : null}
              </DragOverlay>
            </DndContext>
          </>
        )}

        <BoardApplicationDrawer
          key={drawerApplicationId ?? 'drawer-closed'}
          applicationId={drawerApplicationId}
          readOnly={effectiveReadOnly}
          onClose={() => setDrawerApplicationId(null)}
          onBoardChanged={() => {
            if (selectedJobId !== '') {
              void loadBoard(Number(selectedJobId));
            }
          }}
        />
      </div>
    </RoleHomeLayout>
  );
};

export default RecruitmentBoardPage;
