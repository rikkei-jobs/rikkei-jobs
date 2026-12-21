import React, { useEffect, useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  downloadStaffUpskillingExport,
  fetchSkillOptions,
  fetchStaffUpskilling,
  fetchStaffUpskillingSummary,
} from '../api/staffUpskilling';
import type { SkillOption } from '../api/staffUpskilling';
import { StaffUpskillingPathDialog } from '../components/StaffUpskillingPathDialog';
import type {
  EnrollmentStatus,
  StaffMissingSkill,
  StaffUpskillingCandidate,
  StaffUpskillingSummary,
} from '../types';

const PAGE_SIZE = 20;

const ENROLLMENT_STATUS_LABEL: Record<EnrollmentStatus, string> = {
  ENROLLED: 'Đã ghi danh',
  IN_PROGRESS: 'Đang học',
  COMPLETED: 'Hoàn thành',
};

const ENROLLMENT_BADGE_CLASS: Record<EnrollmentStatus, string> = {
  ENROLLED: 'rj-badge-info',
  IN_PROGRESS: 'rj-badge-warning',
  COMPLETED: 'rj-badge-success',
};

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message.trim().length > 0) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

const formatScore = (value: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, '');

const MissingSkillsCell: React.FC<{
  skills: readonly StaffMissingSkill[];
  hasTarget: boolean;
}> = ({ skills, hasTarget }) => {
  if (skills.length === 0) {
    return (
      <span className="rj-cand-meta">
        {hasTarget ? 'Không còn kỹ năng thiếu' : 'Chưa có mục tiêu để đối chiếu'}
      </span>
    );
  }
  return (
    <span className="rj-stack-xs">
      {skills.map((skill) => (
        <span key={skill.skillId} className="rj-badge rj-badge-warning">
          {skill.skillName} · thiếu{' '}
          <span className="rj-tabular-nums">{formatScore(skill.gap)}</span>
        </span>
      ))}
    </span>
  );
};

/**
 * DT-04: STAFF cohort monitoring screen — KPI totals, top-5 missing skills bar chart, and the
 * class/course/status/skill filtered table with per-candidate learning-path drill-down and
 * XLSX export that mirrors the active filters.
 */
export const StaffUpskillingPage: React.FC = () => {
  const [classCodeInput, setClassCodeInput] = useState('');
  const [courseNameInput, setCourseNameInput] = useState('');
  const [statusInput, setStatusInput] = useState<EnrollmentStatus | ''>('');
  const [skillInput, setSkillInput] = useState<number | 0>(0);
  const [appliedClassCode, setAppliedClassCode] = useState('');
  const [appliedCourseName, setAppliedCourseName] = useState('');
  const [appliedStatus, setAppliedStatus] = useState<EnrollmentStatus | ''>('');
  const [appliedSkillId, setAppliedSkillId] = useState<number | 0>(0);
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [candidates, setCandidates] = useState<readonly StaffUpskillingCandidate[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loadedKey, setLoadedKey] = useState('');
  const [errorState, setErrorState] = useState<{
    readonly key: string;
    readonly message: string;
  } | null>(null);

  const [summary, setSummary] = useState<StaffUpskillingSummary | null>(null);
  const [skillOptions, setSkillOptions] = useState<readonly SkillOption[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<StaffUpskillingCandidate | null>(
    null,
  );
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const listKey = `${appliedClassCode}::${appliedCourseName}::${appliedStatus}::${appliedSkillId}::${page}::${reloadNonce}`;
  const summaryKey = `${appliedClassCode}::${appliedCourseName}::${reloadNonce}`;
  const [loadedSummaryKey, setLoadedSummaryKey] = useState('');
  const loading = loadedKey !== listKey && errorState?.key !== listKey;
  const loadError = errorState?.key === listKey ? errorState.message : null;
  const summaryLoading = loadedSummaryKey !== summaryKey;
  const hasActiveFilter =
    appliedClassCode.length > 0 ||
    appliedCourseName.length > 0 ||
    appliedStatus !== '' ||
    appliedSkillId !== 0;

  useEffect(() => {
    const controller = new AbortController();
    fetchSkillOptions(controller.signal)
      .then(setSkillOptions)
      .catch((error: unknown) => {
        if (!isAbortError(error)) {
          setSkillOptions([]);
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchStaffUpskillingSummary(
      { courseName: appliedCourseName, classCode: appliedClassCode },
      controller.signal,
    )
      .then((result) => {
        setSummary(result);
        setLoadedSummaryKey(summaryKey);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        setSummary(null);
        setLoadedSummaryKey(summaryKey);
      });
    return () => controller.abort();
  }, [appliedClassCode, appliedCourseName, summaryKey]);

  useEffect(() => {
    const controller = new AbortController();
    fetchStaffUpskilling(
      {
        classCode: appliedClassCode,
        courseName: appliedCourseName,
        status: appliedStatus,
        skillId: appliedSkillId === 0 ? null : appliedSkillId,
        page,
        size: PAGE_SIZE,
      },
      controller.signal,
    )
      .then((res) => {
        setCandidates(res.items);
        setTotalItems(res.totalItems);
        setTotalPages(Math.max(1, res.totalPages));
        setErrorState(null);
        setLoadedKey(listKey);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        setErrorState({
          key: listKey,
          message: extractErrorMessage(
            error,
            'Không thể tải danh sách đào tạo bổ sung.',
          ),
        });
      });
    return () => controller.abort();
  }, [
    appliedClassCode,
    appliedCourseName,
    appliedSkillId,
    appliedStatus,
    page,
    listKey,
  ]);

  const handleFilterSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAppliedClassCode(classCodeInput.trim());
    setAppliedCourseName(courseNameInput.trim());
    setAppliedStatus(statusInput);
    setAppliedSkillId(skillInput);
    setPage(1);
  };

  const handleResetFilters = () => {
    setClassCodeInput('');
    setCourseNameInput('');
    setStatusInput('');
    setSkillInput(0);
    setAppliedClassCode('');
    setAppliedCourseName('');
    setAppliedStatus('');
    setAppliedSkillId(0);
    setPage(1);
  };

  const handleExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const { blob, filename } = await downloadStaffUpskillingExport({
        classCode: appliedClassCode,
        courseName: appliedCourseName,
        status: appliedStatus,
        skillId: appliedSkillId === 0 ? null : appliedSkillId,
      });
      const objectUrl = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = filename || 'dao-tao-bo-sung.xlsx';
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (error: unknown) {
      setExportError(
        extractErrorMessage(error, 'Không thể xuất file Excel. Hãy thử lại sau.'),
      );
    } finally {
      setExporting(false);
    }
  };

  const topMissing = summary?.topMissingSkills ?? [];
  const maxTopCount = topMissing.reduce((max, skill) => Math.max(max, skill.candidateCount), 0);

  return (
    <RoleHomeLayout
      roleTitle="Nhân viên vận hành"
      roleBadgeClass="rj-role-staff"
      roleIcon="graduation-cap"
      hideAccountCard
      density="dense"
      isLoading={loading}
    >
      <div className="rj-page rj-stack-md">
        <header className="rj-cmd-header">
          <div className="rj-cmd-header-main">
            <span className="rj-cmd-kicker">Đào tạo bổ sung</span>
            <h1 className="rj-cmd-title">Theo dõi đào tạo bổ sung theo lớp, khoá</h1>
            <p className="rj-cmd-sub">
              Xem tiến độ học bổ sung của từng ứng viên theo lớp và khoá, kỹ năng còn thiếu so với
              mục tiêu và lộ trình học của ứng viên.
            </p>
          </div>
        </header>

        <section className="rj-kpi-ribbon" aria-label="Số liệu tổng đào tạo bổ sung">
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Tổng ứng viên</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {summaryLoading || !summary ? '—' : summary.totalCandidates}
            </strong>
            <span className="rj-kpi-meta">Trong tệp theo dõi</span>
          </div>
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Đang học</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {summaryLoading || !summary ? '—' : summary.inProgressCandidates}
            </strong>
            <span className="rj-kpi-meta">Đã ghi danh hoặc đang học dở</span>
          </div>
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Đã hoàn thành</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {summaryLoading || !summary ? '—' : summary.completedCandidates}
            </strong>
            <span className="rj-kpi-meta">Hoàn thành ít nhất một khoá bổ sung</span>
          </div>
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Khoá đã ghi danh</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {summaryLoading || !summary ? '—' : summary.totalEnrollments}
            </strong>
            <span className="rj-kpi-meta">Tổng lượt ghi danh bổ sung</span>
          </div>
        </section>

        <section className="rj-docked-panel" aria-labelledby="upskilling-top-skills-heading">
          <div className="rj-docked-panel-head">
            <h2 id="upskilling-top-skills-heading" className="rj-docked-panel-title">
              Kỹ năng thiếu nhiều nhất
            </h2>
          </div>
          <div className="rj-docked-panel-body">
            {summaryLoading ? (
              <ListSkeleton
                variant="table-row"
                count={3}
                columns={2}
                label="Đang tải bảng xếp hạng kỹ năng..."
              />
            ) : topMissing.length === 0 ? (
              <p className="rj-cand-meta">
                Chưa có kỹ năng nào còn thiếu trong tệp theo dõi hiện tại.
              </p>
            ) : (
              <ul className="rj-stack-xs" aria-label="Top 5 kỹ năng còn thiếu nhiều nhất">
                {topMissing.map((skill) => (
                  <li
                    key={skill.skillId}
                    className="rj-row"
                    style={{ alignItems: 'center', gap: '0.75rem' }}
                  >
                    <span style={{ flex: '0 1 14rem', minWidth: 0 }}>
                      <strong>{skill.skillName}</strong>{' '}
                      <span className="rj-mono rj-cand-meta">{skill.skillCode}</span>
                    </span>
                    <span
                      aria-hidden="true"
                      style={{
                        flex: '1 1 8rem',
                        minWidth: '4rem',
                        height: '0.75rem',
                        borderRadius: '999px',
                        background: 'var(--rj-color-surface-inset)',
                        overflow: 'hidden',
                      }}
                    >
                      <span
                        style={{
                          display: 'block',
                          height: '100%',
                          borderRadius: '999px',
                          background: 'var(--rj-brand-core)',
                          width:
                            maxTopCount > 0
                              ? `${Math.round((skill.candidateCount / maxTopCount) * 100)}%`
                              : '0%',
                        }}
                      />
                    </span>
                    <span className="rj-tabular-nums" style={{ flex: '0 0 auto' }}>
                      {skill.candidateCount} ứng viên
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="rj-docked-panel" aria-labelledby="upskilling-list-heading">
          <form className="rj-docked-toolbar" onSubmit={handleFilterSubmit}>
            <div className="rj-form-group" style={{ flex: '1 1 10rem' }}>
              <label htmlFor="upskilling-class" className="rj-label">
                Lớp
              </label>
              <input
                id="upskilling-class"
                type="search"
                className="rj-input"
                value={classCodeInput}
                placeholder="VD: KS25-CNTT1"
                onChange={(event) => setClassCodeInput(event.target.value)}
              />
            </div>
            <div className="rj-form-group" style={{ flex: '1 1 8rem' }}>
              <label htmlFor="upskilling-course" className="rj-label">
                Khoá
              </label>
              <input
                id="upskilling-course"
                type="search"
                className="rj-input"
                value={courseNameInput}
                placeholder="VD: K25"
                onChange={(event) => setCourseNameInput(event.target.value)}
              />
            </div>
            <div className="rj-form-group" style={{ minWidth: '11rem' }}>
              <label htmlFor="upskilling-status" className="rj-label">
                Trạng thái học
              </label>
              <select
                id="upskilling-status"
                className="rj-select"
                value={statusInput}
                onChange={(event) =>
                  setStatusInput(event.target.value as EnrollmentStatus | '')
                }
              >
                <option value="">Tất cả</option>
                <option value="ENROLLED">Đã ghi danh</option>
                <option value="IN_PROGRESS">Đang học</option>
                <option value="COMPLETED">Hoàn thành</option>
              </select>
            </div>
            <div className="rj-form-group" style={{ minWidth: '13rem' }}>
              <label htmlFor="upskilling-skill" className="rj-label">
                Kỹ năng còn thiếu
              </label>
              <select
                id="upskilling-skill"
                className="rj-select"
                value={skillInput}
                onChange={(event) => setSkillInput(Number(event.target.value))}
              >
                <option value={0}>Tất cả kỹ năng</option>
                {skillOptions.map((skill) => (
                  <option key={skill.id} value={skill.id}>
                    {skill.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="rj-row" style={{ alignSelf: 'flex-end' }}>
              <button type="submit" className="rj-btn rj-btn-primary">
                <Icon name="search" size={16} />
                <span>Lọc</span>
              </button>
              {hasActiveFilter && (
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  onClick={handleResetFilters}
                >
                  Đặt lại
                </button>
              )}
              <button
                type="button"
                className="rj-btn rj-btn-secondary"
                onClick={() => void handleExport()}
                disabled={exporting || loading}
              >
                <Icon name="download" size={16} />
                <span>{exporting ? 'Đang xuất...' : 'Xuất Excel'}</span>
              </button>
            </div>
          </form>

          {exportError && (
            <div className="rj-alert rj-alert-danger" role="alert">
              <Icon name="alert-circle" size={16} />
              <span>Lỗi: {exportError}</span>
            </div>
          )}

          <div className="rj-docked-panel-head">
            <h2 id="upskilling-list-heading" className="rj-docked-panel-title">
              Ứng viên theo lớp, khoá
            </h2>
            {!loading && !loadError && (
              <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                {totalItems} ứng viên
              </span>
            )}
          </div>

          <div className="rj-docked-panel-body">
            {loading ? (
              <ListSkeleton
                variant="table-row"
                count={5}
                columns={6}
                label="Đang tải danh sách đào tạo bổ sung..."
              />
            ) : loadError ? (
              <ErrorState
                headingLevel={2}
                title="Không thể tải danh sách đào tạo bổ sung"
                message={loadError}
                onRetry={() => setReloadNonce((n) => n + 1)}
              />
            ) : candidates.length === 0 ? (
              <EmptyState
                headingLevel={2}
                icon="graduation-cap"
                title="Không tìm thấy ứng viên phù hợp"
                description={
                  hasActiveFilter
                    ? 'Hãy thử thay đổi lớp, khoá, trạng thái hoặc kỹ năng còn thiếu.'
                    : 'Hiện chưa có ứng viên nào trong tệp theo dõi đào tạo bổ sung.'
                }
                action={
                  hasActiveFilter ? (
                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary"
                      onClick={handleResetFilters}
                    >
                      Xóa bộ lọc
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="rj-stack-md">
                <div className="rj-table-wrap">
                  <table className="rj-data-table">
                    <thead>
                      <tr>
                        <th scope="col">Ứng viên</th>
                        <th scope="col">Lớp · Khoá</th>
                        <th scope="col">Mục tiêu</th>
                        <th scope="col" className="is-numeric">
                          Sẵn sàng
                        </th>
                        <th scope="col">Kỹ năng còn thiếu</th>
                        <th scope="col">Khoá đã ghi danh</th>
                        <th scope="col">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {candidates.map((candidate) => (
                        <tr key={candidate.candidateId}>
                          <td>
                            <strong>{candidate.candidateName}</strong>
                          </td>
                          <td>
                            <div className="rj-stack-xs">
                              <span className="rj-mono">{candidate.classCode ?? '—'}</span>
                              <span className="rj-cand-meta">{candidate.courseName ?? '—'}</span>
                            </div>
                          </td>
                          <td>{candidate.target ? candidate.target.name : 'Chưa chọn mục tiêu'}</td>
                          <td className="is-numeric rj-tabular-nums">
                            {candidate.readiness == null ? '—' : `${candidate.readiness}%`}
                          </td>
                          <td>
                            <MissingSkillsCell
                              skills={candidate.missingSkills}
                              hasTarget={candidate.target !== null}
                            />
                          </td>
                          <td>
                            {candidate.enrollments.length === 0 ? (
                              <span className="rj-cand-meta">Chưa ghi danh khoá nào</span>
                            ) : (
                              <span className="rj-stack-xs">
                                {candidate.enrollments.map((enrollment) => (
                                  <span
                                    key={enrollment.lmsCourseId}
                                    className={`rj-badge ${ENROLLMENT_BADGE_CLASS[enrollment.status]}`}
                                  >
                                    {enrollment.courseName ?? enrollment.lmsCourseId} ·{' '}
                                    {ENROLLMENT_STATUS_LABEL[enrollment.status]} ·{' '}
                                    <span className="rj-tabular-nums">
                                      {enrollment.progress}%
                                    </span>
                                    {enrollment.score != null && (
                                      <>
                                        {' '}
                                        · điểm{' '}
                                        <span className="rj-tabular-nums">
                                          {formatScore(enrollment.score)}
                                        </span>
                                      </>
                                    )}
                                  </span>
                                ))}
                              </span>
                            )}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="rj-btn rj-btn-secondary rj-btn-sm"
                              onClick={() => setSelectedCandidate(candidate)}
                            >
                              <Icon name="eye" size={14} />
                              <span>Xem lộ trình</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  currentPage={page}
                  totalPages={totalPages}
                  totalItems={totalItems}
                  onPageChange={setPage}
                  ariaLabel="Phân trang danh sách đào tạo bổ sung"
                />
              </div>
            )}
          </div>
        </section>
      </div>

      {selectedCandidate && (
        <StaffUpskillingPathDialog
          candidate={selectedCandidate}
          onClose={() => setSelectedCandidate(null)}
        />
      )}
    </RoleHomeLayout>
  );
};

export default StaffUpskillingPage;
