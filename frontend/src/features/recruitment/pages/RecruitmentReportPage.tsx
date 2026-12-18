import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { Select } from '../../../shared/components/Select';
import { useAuth } from '../../identity/context/useAuth';
import { isAbortError, mapRecruitmentError, recruitmentApi } from '../api/recruitmentApi';
import {
  RecruitmentDailyChart,
  RecruitmentFunnelChart,
} from '../components/RecruitmentReportCharts';
import { TruncatedCellText } from '../components/TruncatedCellText';
import '../styles/recruitment.css';
import type { RecruitmentReportData, RecruitmentReportFilterParams } from '../types';

interface DraftFilters {
  readonly from: string;
  readonly to: string;
  readonly companyId: string;
  readonly jobId: string;
  readonly courseName: string;
}

const MAX_REPORT_RANGE_DAYS = 366;

function countInclusiveDays(fromIso: string, toIso: string): number | null {
  const fromMs = Date.parse(`${fromIso}T00:00:00Z`);
  const toMs = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) {
    return null;
  }
  return Math.floor((toMs - fromMs) / 86_400_000) + 1;
}

function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createDefaultDraftFilters(): DraftFilters {
  const end = new Date();
  const start = new Date(end);
  start.setDate(end.getDate() - 29);
  return {
    from: formatLocalIsoDate(start),
    to: formatLocalIsoDate(end),
    companyId: '',
    jobId: '',
    courseName: '',
  };
}

function toApiParams(draft: DraftFilters, isStaff: boolean): RecruitmentReportFilterParams {
  const parsedCompanyId = Number(draft.companyId);
  const parsedJobId = Number(draft.jobId);
  return {
    from: draft.from || undefined,
    to: draft.to || undefined,
    companyId:
      isStaff && Number.isInteger(parsedCompanyId) && parsedCompanyId > 0
        ? parsedCompanyId
        : undefined,
    jobId: Number.isInteger(parsedJobId) && parsedJobId > 0 ? parsedJobId : undefined,
    courseName: isStaff && draft.courseName.trim() ? draft.courseName.trim() : undefined,
  };
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
}

export const RecruitmentReportPage: React.FC = () => {
  const { user } = useAuth();
  const isStaff = user?.role === 'STAFF';

  const initialDefaults = useMemo(() => createDefaultDraftFilters(), []);
  const [draft, setDraft] = useState<DraftFilters>(initialDefaults);
  const [activeParams, setActiveParams] = useState<RecruitmentReportFilterParams>(() =>
    toApiParams(initialDefaults, isStaff),
  );

  const [report, setReport] = useState<RecruitmentReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;

    recruitmentApi
      .getRecruitmentReport(activeParams, controller.signal)
      .then((data) => {
        if (seq !== requestSeqRef.current || controller.signal.aborted) {
          return;
        }
        setReport(data);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (seq !== requestSeqRef.current || controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setError(mapRecruitmentError(err, 'jobs'));
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [activeParams, reloadNonce]);

  const companyOptions = useMemo(() => {
    const items = report?.availableCompanies ?? [];
    return [
      { value: '', label: 'Tất cả doanh nghiệp' },
      ...items.map((company) => ({ value: String(company.id), label: company.name })),
    ];
  }, [report?.availableCompanies]);

  const jobOptions = useMemo(() => {
    const selectedCompanyId = isStaff && draft.companyId ? Number(draft.companyId) : undefined;
    const items = (report?.availableJobs ?? []).filter(
      (job) => !selectedCompanyId || job.companyId === selectedCompanyId,
    );
    return [
      { value: '', label: 'Tất cả tin tuyển dụng' },
      ...items.map((job) => ({
        value: String(job.id),
        label: isStaff ? `${job.title} (${job.companyName})` : job.title,
      })),
    ];
  }, [draft.companyId, isStaff, report?.availableJobs]);

  const courseOptions = useMemo(() => {
    const items = report?.availableCourses ?? [];
    return [
      { value: '', label: 'Tất cả khóa học' },
      ...items.map((course) => ({ value: course, label: course })),
    ];
  }, [report?.availableCourses]);

  const handleApplyFilters = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);
    setExportMessage(null);
    setExportError(null);

    if (!draft.from || !draft.to) {
      setValidationError('Vui lòng chọn đầy đủ ngày bắt đầu và ngày kết thúc.');
      return;
    }
    if (draft.from > draft.to) {
      setValidationError('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
      return;
    }
    const inclusiveDays = countInclusiveDays(draft.from, draft.to);
    if (inclusiveDays === null || inclusiveDays > MAX_REPORT_RANGE_DAYS) {
      setValidationError(`Khoảng thời gian báo cáo tối đa ${MAX_REPORT_RANGE_DAYS} ngày.`);
      return;
    }

    setLoading(true);
    setError(null);
    setActiveParams(toApiParams(draft, isStaff));
  };

  const handleResetFilters = () => {
    const nextDefaults = createDefaultDraftFilters();
    setValidationError(null);
    setExportMessage(null);
    setExportError(null);
    setLoading(true);
    setError(null);
    setDraft(nextDefaults);
    setActiveParams(toApiParams(nextDefaults, isStaff));
  };

  const handleCompanyChange = (nextCompanyId: string) => {
    setDraft((prev) => {
      const selectedCompanyNum = Number(nextCompanyId);
      const currentJobStillMatches =
        !nextCompanyId ||
        !prev.jobId ||
        (report?.availableJobs ?? []).some(
          (job) => String(job.id) === prev.jobId && job.companyId === selectedCompanyNum,
        );
      return {
        ...prev,
        companyId: nextCompanyId,
        jobId: currentJobStillMatches ? prev.jobId : '',
      };
    });
  };

  const handleExportExcel = async () => {
    if (exporting) {
      return;
    }
    setExportError(null);
    setExportMessage(null);
    setExporting(true);
    try {
      const result = await recruitmentApi.exportRecruitmentReport(activeParams);
      const fallbackName = `bao-cao-tuyen-dung-${activeParams.from ?? 'tat-ca'}-den-${activeParams.to ?? 'hien-tai'}.xlsx`;
      const filename = result.filename ?? fallbackName;
      triggerBrowserDownload(result.blob, filename);
      setExportMessage(`Đã tải xuống ${filename}`);
    } catch (err: unknown) {
      setExportError(mapRecruitmentError(err, 'download'));
    } finally {
      setExporting(false);
    }
  };

  const totals = report?.totals ?? {
    views: 0,
    applied: 0,
    interview: 0,
    offer: 0,
    hired: 0,
    viewToApplyRate: 0,
    applyToInterviewRate: 0,
    interviewToOfferRate: 0,
    offerToHiredRate: 0,
    overallConversionRate: 0,
  };

  return (
    <section className="rj-page rj-stack-lg" aria-label="Báo cáo tuyển dụng">
      <PageHeader
        headingLevel={1}
        kicker={isStaff ? 'Cán bộ phụ trách' : 'Doanh nghiệp (HR)'}
        title="Báo cáo tuyển dụng"
        subtitle={
          isStaff
            ? 'Tổng hợp lượt xem JD, ứng tuyển, phỏng vấn, offer và nhận việc theo thời gian, JD, doanh nghiệp và khóa học.'
            : 'Tổng hợp lượt xem JD, ứng tuyển, phỏng vấn, offer và nhận việc thuộc doanh nghiệp của bạn.'
        }
        actions={
          <button
            type="button"
            className="rj-btn rj-btn-primary rj-btn-sm"
            disabled={loading || exporting || Boolean(error)}
            onClick={() => void handleExportExcel()}
          >
            <Icon name="download" size={16} />
            <span>{exporting ? 'Đang xuất Excel...' : 'Xuất Excel'}</span>
          </button>
        }
      />

      <section className="rj-docked-panel" aria-labelledby="report-filter-heading">
        <div className="rj-docked-panel-head">
          <div>
            <h2 id="report-filter-heading" className="rj-docked-panel-title">
              Bộ lọc báo cáo
            </h2>
            <p className="rj-cmd-sub">
              Mặc định 30 ngày gần nhất. Điều chỉnh bộ lọc và nhấn Áp dụng để cập nhật số liệu.
            </p>
          </div>
        </div>

        <div className="rj-docked-panel-body rj-stack-sm">
          <form
            onSubmit={handleApplyFilters}
            noValidate
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(11rem, 1fr))',
              gap: 'var(--rj-primitive-space-3)',
              alignItems: 'end',
            }}
          >
            <div className="rj-form-group">
              <label htmlFor="report-from-date" className="rj-label">
                Từ ngày
              </label>
              <input
                id="report-from-date"
                type="date"
                className="rj-input"
                value={draft.from}
                onChange={(e) => setDraft((prev) => ({ ...prev, from: e.target.value }))}
              />
            </div>

            <div className="rj-form-group">
              <label htmlFor="report-to-date" className="rj-label">
                Đến ngày
              </label>
              <input
                id="report-to-date"
                type="date"
                className="rj-input"
                value={draft.to}
                onChange={(e) => setDraft((prev) => ({ ...prev, to: e.target.value }))}
              />
            </div>

            {isStaff && (
              <div className="rj-form-group">
                <label htmlFor="report-company-select" className="rj-label">
                  Doanh nghiệp
                </label>
                <Select
                  id="report-company-select"
                  value={draft.companyId}
                  onChange={(e) => handleCompanyChange(e.target.value)}
                >
                  {companyOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div className="rj-form-group">
              <label htmlFor="report-job-select" className="rj-label">
                Tin tuyển dụng (JD)
              </label>
              <Select
                id="report-job-select"
                value={draft.jobId}
                onChange={(e) => setDraft((prev) => ({ ...prev, jobId: e.target.value }))}
              >
                {jobOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>

            {isStaff && (
              <div className="rj-form-group">
                <label htmlFor="report-course-select" className="rj-label">
                  Khóa học ứng viên
                </label>
                <Select
                  id="report-course-select"
                  value={draft.courseName}
                  onChange={(e) => setDraft((prev) => ({ ...prev, courseName: e.target.value }))}
                >
                  {courseOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div className="rj-row" style={{ flexWrap: 'wrap' }}>
              <button type="submit" className="rj-btn rj-btn-primary" disabled={loading}>
                <Icon name="sliders" size={16} />
                <span>Áp dụng bộ lọc</span>
              </button>
              <button
                type="button"
                className="rj-btn rj-btn-secondary"
                disabled={loading}
                onClick={handleResetFilters}
              >
                <Icon name="refresh" size={16} />
                <span>Đặt lại bộ lọc</span>
              </button>
            </div>
          </form>

          {validationError && (
            <div className="rj-alert rj-alert-danger" role="alert">
              <Icon name="alert-circle" size={16} />
              <span>{validationError}</span>
            </div>
          )}

          {exportMessage && (
            <div className="rj-alert rj-alert-success" role="status" aria-live="polite">
              <Icon name="check-circle" size={16} />
              <span>{exportMessage}</span>
            </div>
          )}

          {exportError && (
            <div className="rj-alert rj-alert-danger" role="alert">
              <Icon name="alert-circle" size={16} />
              <span>{exportError}</span>
            </div>
          )}
        </div>
      </section>

      {loading && !report ? (
        <ListSkeleton
          variant="table-row"
          count={6}
          columns={5}
          label="Đang tải dữ liệu báo cáo tuyển dụng"
        />
      ) : error ? (
        <ErrorState
          headingLevel={2}
          title="Không thể tải báo cáo tuyển dụng"
          message={error}
          onRetry={() => {
            setLoading(true);
            setError(null);
            setReloadNonce((prev) => prev + 1);
          }}
        />
      ) : report ? (
        <>
          <section className="rj-kpi-ribbon" aria-label="Chỉ số tổng quan tuyển dụng">
            <div className="rj-kpi-cell" data-testid="kpi-views">
              <span className="rj-kpi-label">Tổng lượt xem JD</span>
              <strong className="rj-kpi-val rj-tabular-nums">
                {totals.views.toLocaleString('vi-VN')}
              </strong>
              <span className="rj-kpi-meta">
                Từ {report.from} đến {report.to}
              </span>
            </div>

            <div className="rj-kpi-cell" data-testid="kpi-applied">
              <span className="rj-kpi-label">Ứng tuyển</span>
              <strong className="rj-kpi-val rj-tabular-nums">
                {totals.applied.toLocaleString('vi-VN')}
              </strong>
              <span className="rj-kpi-meta rj-tabular-nums">
                Xem sang Nộp: {totals.viewToApplyRate.toFixed(2)}%
              </span>
            </div>

            <div className="rj-kpi-cell" data-testid="kpi-interview">
              <span className="rj-kpi-label">Vào phỏng vấn</span>
              <strong className="rj-kpi-val rj-tabular-nums">
                {totals.interview.toLocaleString('vi-VN')}
              </strong>
              <span className="rj-kpi-meta rj-tabular-nums">
                Nộp sang PV: {totals.applyToInterviewRate.toFixed(2)}%
              </span>
            </div>

            <div className="rj-kpi-cell" data-testid="kpi-offer">
              <span className="rj-kpi-label">Offer đã gửi</span>
              <strong className="rj-kpi-val rj-tabular-nums">
                {totals.offer.toLocaleString('vi-VN')}
              </strong>
              <span className="rj-kpi-meta rj-tabular-nums">
                PV sang Offer: {totals.interviewToOfferRate.toFixed(2)}%
              </span>
            </div>

            <div className="rj-kpi-cell" data-testid="kpi-hired">
              <span className="rj-kpi-label">Nhận việc</span>
              <strong className="rj-kpi-val rj-tabular-nums">
                {totals.hired.toLocaleString('vi-VN')}
              </strong>
              <span className="rj-kpi-meta rj-tabular-nums">
                Offer sang Nhận: {totals.offerToHiredRate.toFixed(2)}%
              </span>
            </div>
          </section>

          <div className="rj-grid-8-4">
            <section className="rj-docked-panel" aria-labelledby="report-daily-heading">
              <div className="rj-docked-panel-head">
                <div>
                  <h2 id="report-daily-heading" className="rj-docked-panel-title">
                    Diễn biến theo ngày
                  </h2>
                  <p className="rj-cmd-sub">
                    Hiển thị đầy đủ từng ngày trong kỳ lọc (ngày trống hiển thị 0).
                  </p>
                </div>
              </div>
              <div className="rj-docked-panel-body">
                <RecruitmentDailyChart byDay={report.byDay} />
              </div>
            </section>

            <section className="rj-docked-panel" aria-labelledby="report-funnel-heading">
              <div className="rj-docked-panel-head">
                <div>
                  <h2 id="report-funnel-heading" className="rj-docked-panel-title">
                    Phễu tuyển dụng
                  </h2>
                  <p className="rj-cmd-sub">Tỷ lệ chuyển đổi từng bước từ dữ liệu thực tế.</p>
                </div>
              </div>
              <div className="rj-docked-panel-body">
                <RecruitmentFunnelChart funnel={report.funnel} />
              </div>
            </section>
          </div>

          <section className="rj-docked-panel" aria-labelledby="report-by-job-heading">
            <div className="rj-docked-panel-head">
              <div>
                <h2 id="report-by-job-heading" className="rj-docked-panel-title">
                  Báo cáo theo tin tuyển dụng ({report.byJob.length})
                </h2>
                <p className="rj-cmd-sub">
                  Số liệu tổng hợp theo từng vị trí tuyển dụng trong phạm vi bộ lọc.
                </p>
              </div>
            </div>
            <div className="rj-docked-panel-body">
              {report.byJob.length === 0 ? (
                <EmptyState
                  compact
                  headingLevel={3}
                  icon="briefcase"
                  title="Chưa có dữ liệu theo JD trong kỳ lọc"
                  description="Thử mở rộng khoảng ngày hoặc đặt lại bộ lọc để xem các vị trí khác."
                />
              ) : (
                <div className="rj-table-wrap">
                  <table className="rj-data-table rj-data-table--compact">
                    <thead>
                      <tr>
                        <th scope="col">Tin tuyển dụng</th>
                        <th scope="col">Doanh nghiệp</th>
                        <th scope="col" className="is-numeric">
                          Lượt xem
                        </th>
                        <th scope="col" className="is-numeric">
                          Ứng tuyển
                        </th>
                        <th scope="col" className="is-numeric">
                          Phỏng vấn
                        </th>
                        <th scope="col" className="is-numeric">
                          Offer
                        </th>
                        <th scope="col" className="is-numeric">
                          Nhận việc
                        </th>
                        <th scope="col" className="is-numeric">
                          Xem sang Nộp
                        </th>
                        <th scope="col" className="is-numeric">
                          Nhận / Nộp
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.byJob.map((row) => (
                        <tr key={row.jobId}>
                          <td>
                            <TruncatedCellText text={row.jobTitle} className="rec-cell-ellipsis" />
                          </td>
                          <td>
                            <TruncatedCellText
                              text={row.companyName}
                              className="rec-cell-ellipsis"
                            />
                          </td>
                          <td className="is-numeric rj-tabular-nums">
                            {row.views.toLocaleString('vi-VN')}
                          </td>
                          <td className="is-numeric rj-tabular-nums">
                            {row.applied.toLocaleString('vi-VN')}
                          </td>
                          <td className="is-numeric rj-tabular-nums">
                            {row.interview.toLocaleString('vi-VN')}
                          </td>
                          <td className="is-numeric rj-tabular-nums">
                            {row.offer.toLocaleString('vi-VN')}
                          </td>
                          <td className="is-numeric rj-tabular-nums">
                            {row.hired.toLocaleString('vi-VN')}
                          </td>
                          <td className="is-numeric rj-tabular-nums">
                            {row.viewToApplyRate.toFixed(2)}%
                          </td>
                          <td className="is-numeric rj-tabular-nums">
                            {row.conversionRate.toFixed(2)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          {isStaff && (
            <section className="rj-docked-panel" aria-labelledby="report-by-company-heading">
              <div className="rj-docked-panel-head">
                <div>
                  <h2 id="report-by-company-heading" className="rj-docked-panel-title">
                    Báo cáo theo doanh nghiệp ({report.byCompany.length})
                  </h2>
                  <p className="rj-cmd-sub">
                    So sánh hiệu quả thu hút và tuyển dụng giữa các doanh nghiệp.
                  </p>
                </div>
              </div>
              <div className="rj-docked-panel-body">
                {report.byCompany.length === 0 ? (
                  <EmptyState
                    compact
                    headingLevel={3}
                    icon="building"
                    title="Chưa có dữ liệu theo doanh nghiệp"
                    description="Không ghi nhận lượt xem hoặc hồ sơ trong khoảng thời gian đã chọn."
                  />
                ) : (
                  <div className="rj-table-wrap">
                    <table className="rj-data-table rj-data-table--compact">
                      <thead>
                        <tr>
                          <th scope="col">Doanh nghiệp</th>
                          <th scope="col" className="is-numeric">
                            Lượt xem
                          </th>
                          <th scope="col" className="is-numeric">
                            Ứng tuyển
                          </th>
                          <th scope="col" className="is-numeric">
                            Phỏng vấn
                          </th>
                          <th scope="col" className="is-numeric">
                            Offer
                          </th>
                          <th scope="col" className="is-numeric">
                            Nhận việc
                          </th>
                          <th scope="col" className="is-numeric">
                            Xem sang Nộp
                          </th>
                          <th scope="col" className="is-numeric">
                            Nhận / Nộp
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.byCompany.map((row) => (
                          <tr key={row.companyId}>
                            <td>
                              <TruncatedCellText
                                text={row.companyName}
                                className="rec-cell-ellipsis"
                              />
                            </td>
                            <td className="is-numeric rj-tabular-nums">
                              {row.views.toLocaleString('vi-VN')}
                            </td>
                            <td className="is-numeric rj-tabular-nums">
                              {row.applied.toLocaleString('vi-VN')}
                            </td>
                            <td className="is-numeric rj-tabular-nums">
                              {row.interview.toLocaleString('vi-VN')}
                            </td>
                            <td className="is-numeric rj-tabular-nums">
                              {row.offer.toLocaleString('vi-VN')}
                            </td>
                            <td className="is-numeric rj-tabular-nums">
                              {row.hired.toLocaleString('vi-VN')}
                            </td>
                            <td className="is-numeric rj-tabular-nums">
                              {row.viewToApplyRate.toFixed(2)}%
                            </td>
                            <td className="is-numeric rj-tabular-nums">
                              {row.conversionRate.toFixed(2)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      ) : null}
    </section>
  );
};

export default RecruitmentReportPage;
