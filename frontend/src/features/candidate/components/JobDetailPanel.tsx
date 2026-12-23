import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { jobMatchApi, type JobMatchResponse } from '../../../shared/api/jobMatch';
import { CompanyAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { MatchScoreCard } from '../../../shared/components/MatchScoreCard';
import { SalaryChip } from '../../../shared/components/SalaryChip';
import { SectionTitle } from '../../../shared/components/SectionTitle';
import { ApplyDialog, recruitmentApi } from '../../recruitment';
import { fetchGapAnalysis, fetchJobDetail, setMyTarget } from '../api/gapAnalysis';
import { describeGapError } from '../gapUtils';
import { formatDate, formatScore } from '../skillLabels';
import type { GapAnalysisResponse, JobDetail } from '../types';
import { GapSkillsTable } from './GapSkillsTable';
import '../gapAnalysis.css';

/** Statuses for which the server refuses a second application to the same JD. */
const OPEN_APPLICATION_STATUSES = ['SUBMITTED', 'SCREENING', 'INTERVIEW', 'OFFER'];

export interface JobDetailPanelProps {
  readonly jobId: number;
}

/** JD detail with the DT-01 "Phân tích so với JD này" action and UT-01 "Ứng tuyển". */
export const JobDetailPanel: React.FC<JobDetailPanelProps> = ({ jobId }) => {
  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<GapAnalysisResponse | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [applyOpen, setApplyOpen] = useState(false);
  const [jobReloadSeq, setJobReloadSeq] = useState(0);
  const [matchReloadToken, setMatchReloadToken] = useState(0);
  const [appliedJobId, setAppliedJobId] = useState<number | null>(null);
  const applied = appliedJobId === jobId;
  const currentMatchKey = `${jobId}:${matchReloadToken}`;
  const [matchResult, setMatchResult] = useState<{
    readonly key: string;
    readonly data: JobMatchResponse;
  } | null>(null);
  const [matchErrorState, setMatchErrorState] = useState<{
    readonly key: string;
    readonly message: string;
  } | null>(null);

  const matchLoading =
    matchResult?.key !== currentMatchKey && matchErrorState?.key !== currentMatchKey;
  const activeMatch = matchResult?.key === currentMatchKey ? matchResult.data : null;
  const activeMatchError =
    matchErrorState?.key === currentMatchKey ? matchErrorState.message : null;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    jobMatchApi
      .getMyJobMatch(jobId, controller.signal)
      .then((res) => {
        if (!active) {
          return;
        }
        setMatchErrorState(null);
        setMatchResult({ key: currentMatchKey, data: res });
      })
      .catch((err: unknown) => {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        const message = describeGapError(err);
        if (message) {
          setMatchErrorState({ key: currentMatchKey, message });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [jobId, currentMatchKey]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const load = async () => {
      try {
        const detail = await fetchJobDetail(jobId, controller.signal);
        if (active) {
          setJob(detail);
        }
      } catch (err: unknown) {
        const message = describeGapError(err);
        if (active && message) {
          setError(message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [jobId, jobReloadSeq]);

  useEffect(() => {
    const controller = new AbortController();

    recruitmentApi
      .listMyApplications({ size: 100 }, controller.signal)
      .then((page) => {
        const open = page.items.some(
          (item) => item.jobId === jobId && OPEN_APPLICATION_STATUSES.includes(item.status),
        );
        if (open) {
          setAppliedJobId(jobId);
        }
      })
      // The button stays enabled; the server still refuses a duplicate with 409.
      .catch(() => undefined);

    return () => controller.abort();
  }, [jobId]);

  const analyze = async () => {
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      await setMyTarget({ jobId });
      setAnalysis(await fetchGapAnalysis());
    } catch (err: unknown) {
      const message = describeGapError(err);
      if (message) {
        setAnalysisError(message);
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const mandatoryCount = job ? job.requiredSkills.filter((skill) => skill.mandatory).length : 0;

  return (
    <section className="rj-stack-md rj-page" aria-labelledby="jd-heading">
      <nav aria-label="Đường dẫn" className="rj-row rj-min-w-0">
        <Link to="/candidate" className="rj-btn rj-btn-quiet rj-btn-sm">
          <Icon name="arrow-left" size={16} />
          <span>Quay lại trang ứng viên</span>
        </Link>
      </nav>

      {loading && <ListSkeleton variant="card" count={2} label="Đang tải chi tiết JD..." />}

      {!loading && error && (
        <ErrorState
          headingLevel={1}
          title="Không thể tải chi tiết JD"
          message={error}
          onRetry={() => {
            setError(null);
            setLoading(true);
            setJobReloadSeq((seq) => seq + 1);
          }}
        />
      )}

      {!loading && !error && job && (
        <div className="rj-detail-rail-grid">
          <div className="rj-stack-md rj-min-w-0">
            <article className="rj-surface-card rj-card-accent-top jd-header-card">
              <div className="rj-row-between rj-items-start">
                <div className="rj-row-start rj-flex-1">
                  <CompanyAvatar name={job.companyName} size="lg" />
                  <div className="rj-min-w-0 rj-flex-1">
                    <p className="rj-page-header-kicker">Chi tiết JD</p>
                    <h1 id="jd-heading" className="jd-title">
                      {job.title}
                    </h1>
                    <p className="jd-company">{job.companyName}</p>
                  </div>
                </div>

                <div className="rj-stack-sm jd-actions">
                  <button
                    type="button"
                    className="rj-btn rj-btn-primary"
                    onClick={() => setApplyOpen(true)}
                    disabled={applied}
                  >
                    <Icon name={applied ? 'check' : 'send'} size={18} />
                    <span>{applied ? 'Đã ứng tuyển' : 'Ứng tuyển'}</span>
                  </button>
                  <button
                    type="button"
                    className="rj-btn rj-btn-secondary"
                    onClick={analyze}
                    disabled={analyzing}
                  >
                    <Icon name="sparkles" size={18} />
                    <span>{analyzing ? 'Đang phân tích...' : 'Phân tích so với JD này'}</span>
                  </button>
                </div>
              </div>

              <div className="rj-facts-grid rj-divider-top">
                <div className="rj-fact-box">
                  <Icon name="banknote" size={20} className="rj-fact-icon" />
                  <div>
                    <span className="rj-fact-label">Mức lương</span>
                    <SalaryChip salaryRange={job.salaryRange} showIcon={false} />
                  </div>
                </div>

                <div className="rj-fact-box">
                  <Icon name="map-pin" size={20} className="rj-fact-icon" />
                  <div>
                    <span className="rj-fact-label">Địa điểm</span>
                    <span className="rj-fact-value">{job.location || 'Chưa cập nhật'}</span>
                  </div>
                </div>

                <div className="rj-fact-box">
                  <Icon name="calendar" size={20} className="rj-fact-icon" />
                  <div>
                    <span className="rj-fact-label">Hạn nộp</span>
                    <span className="rj-fact-value rj-tabular-nums">
                      {formatDate(job.deadline)}
                    </span>
                  </div>
                </div>
              </div>
            </article>

            <MatchScoreCard
              match={activeMatch}
              loading={matchLoading}
              error={activeMatchError}
              onRetry={() => setMatchReloadToken((prev) => prev + 1)}
              headingLevel={2}
            />

            <section className="rj-surface-card rj-stack-md" aria-label="Nội dung tuyển dụng">
              <SectionTitle title="Mô tả công việc" headingLevel={2} />
              {job.description ? (
                <p className="rj-role-card-desc jd-desc">{job.description}</p>
              ) : (
                <EmptyState
                  compact
                  headingLevel={3}
                  icon="file-text"
                  title="Chưa có mô tả chi tiết cho vị trí này"
                />
              )}

              <div className="rj-divider-top rj-stack-sm">
                <SectionTitle
                  title="Kỹ năng yêu cầu"
                  count={job.requiredSkills.length}
                  headingLevel={2}
                />
                {job.requiredSkills.length > 0 ? (
                  <ul className="rj-list-reset rj-row" aria-label="Kỹ năng yêu cầu của JD">
                    {job.requiredSkills.map((skill) => (
                      <li key={skill.skillCode} className="jd-requirement">
                        <strong>{skill.skillName}</strong>
                        <span className="jd-requirement-score rj-tabular-nums">
                          {formatScore(skill.requiredLevel)}
                        </span>
                        {skill.mandatory && (
                          <span className="rj-badge rj-badge-brand">Bắt buộc</span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    compact
                    headingLevel={3}
                    icon="award"
                    title="Chưa khai báo kỹ năng yêu cầu"
                  />
                )}
              </div>

              {analysisError && (
                <div className="rj-divider-top">
                  <ErrorState message={analysisError} headingLevel={3} />
                </div>
              )}

              {analysis && (
                <div className="rj-divider-top rj-stack-sm" aria-label="Kết quả phân tích JD">
                  <SectionTitle title="Kết quả đối chiếu năng lực" headingLevel={3} />
                  <div className="gap-target-line">
                    <span className="gap-target-name">JD: {analysis.target.name}</span>
                    <span
                      className={`rj-badge ${analysis.readiness >= 70 ? 'rj-badge-success' : 'rj-badge-brand'} rj-tabular-nums gap-readiness`}
                      data-testid="jd-gap-readiness"
                    >
                      <Icon name="badge-check" size={14} />
                      <span>Sẵn sàng {analysis.readiness}%</span>
                    </span>
                  </div>
                  <GapSkillsTable items={analysis.items} headingLevel={4} />
                </div>
              )}
            </section>
          </div>

          <aside className="rj-stack-md rj-min-w-0 jd-aside-rail" aria-label="Thông tin chung">
            <div className="rj-surface-card rj-min-w-0">
              <SectionTitle title="Thông tin chung" headingLevel={2} />
              <dl className="rj-stack-sm rj-mb-0">
                <div className="jd-summary-row">
                  <dt className="rj-fact-label">Mức lương</dt>
                  <dd className="rj-tabular-nums">{job.salaryRange || 'Thỏa thuận'}</dd>
                </div>
                <div className="jd-summary-row">
                  <dt className="rj-fact-label">Địa điểm</dt>
                  <dd>{job.location || 'Chưa cập nhật'}</dd>
                </div>
                <div className="jd-summary-row">
                  <dt className="rj-fact-label">Hạn nộp hồ sơ</dt>
                  <dd className="rj-tabular-nums">{formatDate(job.deadline)}</dd>
                </div>
                <div className="jd-summary-row">
                  <dt>Kỹ năng yêu cầu</dt>
                  <dd className="rj-tabular-nums">
                    {job.requiredSkills.length} kỹ năng ({mandatoryCount} bắt buộc)
                  </dd>
                </div>
              </dl>
            </div>
          </aside>

          <ApplyDialog
            isOpen={applyOpen}
            job={{
              jobId: job.id,
              title: job.title,
              companyName: job.companyName,
            }}
            onClose={() => setApplyOpen(false)}
            onSuccess={() => setAppliedJobId(job.id)}
          />
        </div>
      )}
    </section>
  );
};

export default JobDetailPanel;
