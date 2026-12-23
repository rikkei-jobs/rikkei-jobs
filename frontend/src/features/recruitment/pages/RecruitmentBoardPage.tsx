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
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { MatchScoreBadge } from '../../../shared/components/MatchScoreBadge';
import { Select } from '../../../shared/components/Select';
import { useAuth } from '../../identity/context/useAuth';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  formatApplicationDate,
  formatApplicationDateTime,
  isAbortError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import { BoardApplicationDrawer } from '../components/BoardApplicationDrawer';
import '../styles/recruitment.css';
import type {
  ApplicationStatus,
  BoardCardItem,
  BoardColumn,
  CompanySummaryOption,
  HrJobSummaryResponse,
  JobBoardData,
} from '../types';
import { KANBAN_COLUMN_LABELS, applyOptimisticMove } from '../utils/kanbanUtils';

const KANBAN_TRANSITION_NOTE = 'Chuyển trạng thái từ bảng Kanban';
const HR_JOBS_PAGE_SIZE = 100;

async function listAllHrJobs(signal?: AbortSignal): Promise<readonly HrJobSummaryResponse[]> {
  const firstPage = await recruitmentApi.listHrJobs({ page: 1, size: HR_JOBS_PAGE_SIZE }, signal);
  const items = [...firstPage.items];
  const totalPages = Math.max(firstPage.totalPages, 1);

  for (let page = 2; page <= totalPages; page += 1) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const nextPage = await recruitmentApi.listHrJobs({ page, size: HR_JOBS_PAGE_SIZE }, signal);
    items.push(...nextPage.items);
  }

  return items;
}

/** Opens the board on a JD that still receives applications, not merely the newest one. */
function pickDefaultJobId(jobs: readonly HrJobSummaryResponse[]): number {
  return (jobs.find((job) => job.status === 'APPROVED' && !job.expired) ?? jobs[0]).id;
}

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
  const candidateLabel = item.candidateName || `Ứng viên #${item.candidateUserId}`;

  return (
    <article
      className={[isDragging ? 'rj-surface-card--inset' : 'rj-surface-card', 'rj-stack-2'].join(
        ' ',
      )}
    >
      <div className="rj-row-between">
        <button
          type="button"
          className="rj-btn rj-btn-ghost rj-btn-sm"
          onClick={() => onSelect?.(item.applicationId)}
        >
          <span>{candidateLabel}</span>
        </button>
        <MatchScoreBadge score={item.matchScore} />
      </div>

      <div className="rj-stack-2xs">
        <span className="rec-cell-subtext rec-cell-ellipsis" title={item.candidateEmail}>
          {item.candidateEmail}
        </span>
        <span className="rec-cell-subtext rj-tabular-nums">
          Nộp: {formatApplicationDate(item.appliedAt)}
        </span>
        {item.nextInterviewAt && (
          <span className="rj-badge rj-badge-info rj-tabular-nums">
            PV: {formatApplicationDateTime(item.nextInterviewAt)}
          </span>
        )}
      </div>

      <div className="rj-row-between">
        <div className="rj-row">
          <span className="rec-cell-subtext rj-tabular-nums">#{item.applicationId}</span>
          {!readOnly && dragHandleProps && (
            <button
              type="button"
              className="rj-btn rj-btn-secondary rj-btn-sm rec-table-action-btn"
              aria-label={`Di chuyển ${candidateLabel}`}
              {...dragHandleProps}
            >
              <Icon name="sliders" size={13} />
              <span>Kéo</span>
            </button>
          )}
        </div>
        <button
          type="button"
          className="rj-btn rj-btn-secondary rj-btn-sm rec-table-action-btn"
          onClick={() => onSelect?.(item.applicationId)}
        >
          <Icon name="eye" size={13} />
          <span>Chi tiết</span>
        </button>
      </div>
    </article>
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
      className={`rj-surface-card--inset rj-stack-2 rec-kanban-col${isOver ? ' is-selected' : ''}`}
    >
      <div className="rj-row-between">
        <h3 className="rec-section-heading">{label}</h3>
        <span
          className="rj-badge rj-badge-neutral rj-tabular-nums"
          data-testid={`kanban-count-${column.status}`}
        >
          {filteredItems.length}
        </span>
      </div>

      {filteredItems.length === 0 ? (
        <p className="rec-cell-subtext">Chưa có ứng viên</p>
      ) : (
        <div className="rj-stack-sm">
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
  const [jobs, setJobs] = useState<readonly HrJobSummaryResponse[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<number | ''>('');

  const [board, setBoard] = useState<JobBoardData | null>(null);
  const [loadingSelectors, setLoadingSelectors] = useState(true);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [selectorReloadSeq, setSelectorReloadSeq] = useState(0);

  const [searchText, setSearchText] = useState('');
  const [minMatchScore, setMinMatchScore] = useState<number>(0);
  const [activeCard, setActiveCard] = useState<BoardCardItem | null>(null);
  const [drawerApplicationId, setDrawerApplicationId] = useState<number | null>(null);

  const inFlightRef = useRef(false);
  const actionErrorRef = useRef<HTMLDivElement | null>(null);
  const boardLoadAbortRef = useRef<AbortController | null>(null);
  const boardRequestSeqRef = useRef(0);
  const selectedJobIdRef = useRef<number | ''>(selectedJobId);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  useEffect(() => {
    if (actionError && actionErrorRef.current) {
      actionErrorRef.current.focus();
    }
  }, [actionError]);

  // 1. Load initial options (Companies for STAFF; own company JDs for HR)
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadInitialOptions = async () => {
      setLoadingSelectors(true);
      setError(null);
      try {
        if (isStaff) {
          const companyList = await recruitmentApi.getStaffCompanies(controller.signal);
          if (!active || controller.signal.aborted) {
            return;
          }
          setCompanies(companyList);
          if (companyList.length > 0) {
            setSelectedCompanyId(companyList[0].id);
          } else {
            setJobs([]);
            setSelectedJobId('');
            setLoadingBoard(false);
            setLoadingSelectors(false);
          }
        } else {
          const jobList = await listAllHrJobs(controller.signal);
          if (!active || controller.signal.aborted) {
            return;
          }
          setJobs(jobList);
          if (jobList.length > 0) {
            setSelectedJobId(pickDefaultJobId(jobList));
          } else {
            setSelectedJobId('');
            setLoadingBoard(false);
          }
          setLoadingSelectors(false);
        }
      } catch (err: unknown) {
        if (!active || controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setError(mapRecruitmentError(err, 'jobs'));
        setLoadingSelectors(false);
      }
    };

    void loadInitialOptions();

    return () => {
      active = false;
      controller.abort();
    };
  }, [isStaff, selectorReloadSeq]);

  // 2. When STAFF picks a company, load its JDs
  useEffect(() => {
    if (!isStaff || selectedCompanyId === '') {
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    const loadCompanyJobs = async () => {
      setLoadingSelectors(true);
      setError(null);
      setBoard(null);
      setSelectedJobId('');
      setLoadingBoard(false);
      try {
        const jobList = await recruitmentApi.getStaffCompanyJobs(
          Number(selectedCompanyId),
          controller.signal,
        );
        if (!active || controller.signal.aborted) {
          return;
        }
        setJobs(jobList);
        if (jobList.length > 0) {
          setSelectedJobId(pickDefaultJobId(jobList));
        }
        setLoadingSelectors(false);
      } catch (err: unknown) {
        if (!active || controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setError(mapRecruitmentError(err, 'jobs'));
        setLoadingSelectors(false);
      }
    };

    void loadCompanyJobs();

    return () => {
      active = false;
      controller.abort();
    };
  }, [isStaff, selectedCompanyId]);

  const loadBoard = useCallback(async (jobId: number) => {
    boardLoadAbortRef.current?.abort();
    const controller = new AbortController();
    boardLoadAbortRef.current = controller;
    const seq = ++boardRequestSeqRef.current;

    setLoadingBoard(true);
    setError(null);
    try {
      const data = await recruitmentApi.getJobBoard(jobId, controller.signal);
      if (
        controller.signal.aborted ||
        seq !== boardRequestSeqRef.current ||
        selectedJobIdRef.current !== jobId
      ) {
        return;
      }
      setBoard(data);
    } catch (err: unknown) {
      if (
        controller.signal.aborted ||
        isAbortError(err) ||
        seq !== boardRequestSeqRef.current ||
        selectedJobIdRef.current !== jobId
      ) {
        return;
      }
      setError(mapRecruitmentError(err, 'list'));
    } finally {
      if (!controller.signal.aborted && seq === boardRequestSeqRef.current) {
        setLoadingBoard(false);
      }
    }
  }, []);

  // 3. Load Kanban board whenever selectedJobId changes
  useEffect(() => {
    selectedJobIdRef.current = selectedJobId;
    if (selectedJobId === '') {
      boardLoadAbortRef.current?.abort();
      boardRequestSeqRef.current += 1;
      return undefined;
    }
    const jobId = Number(selectedJobId);
    void Promise.resolve().then(() => {
      if (selectedJobIdRef.current === jobId) {
        return loadBoard(jobId);
      }
      return undefined;
    });
    return () => {
      boardLoadAbortRef.current?.abort();
    };
  }, [selectedJobId, loadBoard]);

  const effectiveReadOnly = Boolean(isStaff || board?.readOnly);

  const handleCardMove = useCallback(
    async (applicationId: number, fromStatus: ApplicationStatus, toStatus: ApplicationStatus) => {
      if (!board || effectiveReadOnly || fromStatus === toStatus || inFlightRef.current) {
        return;
      }

      inFlightRef.current = true;
      const originJobId = board.jobId;
      const previousBoard = board;
      setActionError(null);
      setActionSuccess(null);

      // Optimistic UI update immediately
      setBoard(applyOptimisticMove(board, applicationId, fromStatus, toStatus));

      try {
        await recruitmentApi.transitionApplicationStatus(applicationId, {
          toStatus,
          note: KANBAN_TRANSITION_NOTE,
        });
        if (selectedJobIdRef.current !== originJobId) {
          return;
        }
        setActionSuccess(
          `Đã chuyển ứng viên #${applicationId} từ ${KANBAN_COLUMN_LABELS[fromStatus] ?? fromStatus} sang ${KANBAN_COLUMN_LABELS[toStatus] ?? toStatus}.`,
        );
        await loadBoard(originJobId);
      } catch (err: unknown) {
        if (selectedJobIdRef.current !== originJobId) {
          return;
        }
        // Automatic rollback on invalid rule or API error
        setBoard(previousBoard);
        const backendRuleMessage =
          err instanceof ApiError && err.message.trim().length > 0 ? err.message : null;
        setActionError(backendRuleMessage ?? mapRecruitmentError(err, 'transition'));
      } finally {
        inFlightRef.current = false;
      }
    },
    [board, effectiveReadOnly, loadBoard],
  );

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as { readonly item?: BoardCardItem } | undefined;
    if (data?.item) {
      setActiveCard(data.item);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveCard(null);
    if (!event.over || effectiveReadOnly || inFlightRef.current) {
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

  const hasActiveFilters = searchText.trim().length > 0 || minMatchScore > 0;

  return (
    <RoleHomeLayout
      roleTitle={isStaff ? 'Nhân viên' : 'HR'}
      roleBadgeClass={isStaff ? 'rj-role-staff' : 'rj-role-hr'}
      roleIcon={isStaff ? 'briefcase' : 'building'}
      description="Bảng Kanban quản lý ứng viên theo từng tin tuyển dụng"
      density="dense"
      hideAccountCard
    >
      <section className="rj-stack-md rj-page" aria-labelledby="rec-board-heading">
        <header className="rj-cmd-header">
          <div className="rj-cmd-header-main">
            <div className="rj-cmd-kicker">Điều phối tuyển dụng</div>
            <h1 id="rec-board-heading" className="rj-cmd-title">
              Bảng tuyển dụng Kanban
            </h1>
            <p className="rj-cmd-sub">
              {effectiveReadOnly
                ? 'Chế độ chỉ đọc cho Cán bộ: chọn doanh nghiệp và tin tuyển dụng để giám sát.'
                : 'Kéo thả thẻ ứng viên giữa các cột hợp lệ hoặc mở ngăn chi tiết để đặt lịch, chấm vòng phỏng vấn và gửi Offer.'}
            </p>
          </div>

          <div className="rj-cmd-actions">
            {effectiveReadOnly && (
              <span className="rj-role-badge rj-role-staff">
                <Icon name="eye" size={14} />
                <span>Chế độ chỉ đọc</span>
              </span>
            )}
            <Link
              to={isStaff ? '/staff/applications' : '/hr/recruitment'}
              className="rj-btn rj-btn-secondary rj-btn-sm"
            >
              <Icon name="arrow-left" size={16} />
              <span>Danh sách dạng bảng</span>
            </Link>
            {selectedJobId !== '' && (
              <button
                type="button"
                className="rj-btn rj-btn-primary rj-btn-sm"
                disabled={loadingBoard}
                onClick={() => void loadBoard(Number(selectedJobId))}
              >
                <Icon
                  name={loadingBoard ? 'spinner' : 'refresh'}
                  size={16}
                  className={loadingBoard ? 'rj-spin' : undefined}
                />
                <span>Làm mới bảng</span>
              </button>
            )}
          </div>
        </header>

        <section className="rj-docked-panel" aria-label="Chọn tin tuyển dụng và bộ lọc Kanban">
          <div className="rj-docked-toolbar">
            {isStaff && (
              <Select
                id="board-company-select"
                label="Chọn doanh nghiệp"
                wrapperClassName="rec-filter-control"
                value={selectedCompanyId === '' ? '' : String(selectedCompanyId)}
                onChange={(e) => {
                  const nextVal = e.target.value ? Number(e.target.value) : '';
                  setSelectedCompanyId(nextVal);
                  if (nextVal === '') {
                    setJobs([]);
                    setSelectedJobId('');
                    setBoard(null);
                    setLoadingBoard(false);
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
              </Select>
            )}

            <Select
              id="board-job-select"
              label="Chọn tin tuyển dụng (JD)"
              wrapperClassName="rec-filter-control"
              value={selectedJobId === '' ? '' : String(selectedJobId)}
              onChange={(e) => {
                const nextJob = e.target.value ? Number(e.target.value) : '';
                setSelectedJobId(nextJob);
                if (nextJob === '') {
                  setBoard(null);
                  setLoadingBoard(false);
                }
              }}
              disabled={loadingSelectors}
            >
              {jobs.length === 0 ? (
                <option value="">Chưa có tin tuyển dụng</option>
              ) : (
                jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    #{job.id} - {job.title}
                  </option>
                ))
              )}
            </Select>

            <div className="rj-form-group rec-filter-control">
              <label htmlFor="board-search-candidate" className="rj-label">
                Tìm theo tên / email ứng viên
              </label>
              <input
                id="board-search-candidate"
                type="search"
                className="rj-input"
                placeholder="Nhập tên hoặc email..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </div>

            <Select
              id="board-score-filter"
              label="Lọc điểm matching"
              wrapperClassName="rec-filter-control"
              value={String(minMatchScore)}
              onChange={(e) => setMinMatchScore(Number(e.target.value))}
            >
              <option value="0">Tất cả điểm</option>
              <option value="75">Từ 75% trở lên</option>
              <option value="80">Từ 80% trở lên</option>
              <option value="85">Từ 85% trở lên</option>
              <option value="90">Từ 90% trở lên</option>
            </Select>

            {hasActiveFilters && (
              <button
                type="button"
                className="rj-btn rj-btn-secondary rj-btn-sm"
                onClick={() => {
                  setSearchText('');
                  setMinMatchScore(0);
                }}
              >
                <Icon name="x" size={14} />
                <span>Xóa bộ lọc</span>
              </button>
            )}
          </div>

          <div className="rj-docked-panel-body rj-stack-md">
            {actionError && (
              <div
                ref={actionErrorRef}
                tabIndex={-1}
                className="rj-alert rj-alert-danger"
                role="alert"
              >
                <Icon name="alert-circle" size={18} />
                <div>
                  <span className="rj-error-state-prefix">Lỗi:</span>{' '}
                  <strong>Chuyển trạng thái không hợp lệ:</strong> {actionError}
                </div>
              </div>
            )}

            {actionSuccess && (
              <div className="rj-alert rj-alert-success" role="status" aria-live="polite">
                <Icon name="check-circle" size={18} />
                <span>{actionSuccess}</span>
              </div>
            )}

            {(loadingSelectors || loadingBoard) && (
              <ListSkeleton variant="card" count={3} label="Đang tải dữ liệu bảng Kanban" />
            )}

            {!loadingSelectors && !loadingBoard && error && (
              <ErrorState
                title="Không thể tải dữ liệu bảng Kanban"
                message={error}
                onRetry={() => {
                  if (selectedJobId !== '') {
                    void loadBoard(Number(selectedJobId));
                  } else {
                    setSelectorReloadSeq((s) => s + 1);
                  }
                }}
              />
            )}

            {!loadingSelectors && !loadingBoard && !error && !board && (
              <EmptyState
                icon="briefcase"
                title="Chưa có dữ liệu bảng Kanban"
                description="Vui lòng chọn một tin tuyển dụng để hiển thị bảng Kanban."
              />
            )}

            {!loadingBoard && !error && board && (
              <>
                <div className="rj-alert rj-alert-info" role="note">
                  <Icon name={effectiveReadOnly ? 'eye' : 'briefcase'} size={18} />
                  <span>
                    <strong>{board.jobTitle}</strong> • {board.companyName}
                    {effectiveReadOnly
                      ? ' — Chế độ chỉ đọc (STAFF không thể kéo thả hay chỉnh sửa)'
                      : ''}
                  </span>
                </div>

                <DndContext
                  sensors={sensors}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                >
                  <div
                    className="rj-metrics-strip rec-table-scroll rec-kanban-board"
                    role="region"
                    aria-label="Bảng 6 cột Kanban"
                  >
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
          </div>
        </section>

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
      </section>
    </RoleHomeLayout>
  );
};

export default RecruitmentBoardPage;
