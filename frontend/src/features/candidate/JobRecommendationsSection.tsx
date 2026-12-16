import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CompanyAvatar } from '../../shared/components/Avatar';
import { EmptyState } from '../../shared/components/EmptyState';
import { ErrorState } from '../../shared/components/ErrorState';
import { Icon } from '../../shared/components/Icon';
import { ListSkeleton } from '../../shared/components/ListSkeleton';
import { MatchScoreBadge } from '../../shared/components/MatchScoreBadge';
import { SalaryChip } from '../../shared/components/SalaryChip';
import { SectionTitle } from '../../shared/components/SectionTitle';
import { ApplyDialog, type JobApplyTarget } from '../recruitment';
import type { JobRecommendation, JobRecommendationsResponse } from './types';
import { fetchJobRecommendations } from './api/jobRecommendations';
import './styles/jobRecommendations.css';

export const JobRecommendationsSection: React.FC = () => {
  const [recommendations, setRecommendations] = useState<JobRecommendation[]>([]);
  const [meta, setMeta] = useState<JobRecommendationsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [applyTarget, setApplyTarget] = useState<JobApplyTarget | null>(null);

  useEffect(() => {
    let ignore = false;

    const loadData = async () => {
      try {
        const data = await fetchJobRecommendations(10, false);
        if (!ignore) {
          setRecommendations(data && Array.isArray(data.items) ? data.items : []);
          setMeta(data ?? null);
          setError(null);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(
            err instanceof Error
              ? err.message
              : 'Đã xảy ra lỗi không xác định khi tải việc làm gợi ý',
          );
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    void loadData();

    return () => {
      ignore = true;
    };
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const data = await fetchJobRecommendations(10, true);
      if (data && Array.isArray(data.items)) {
        setRecommendations(data.items);
        setMeta(data);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Đã xảy ra lỗi không xác định khi làm mới dữ liệu',
      );
    } finally {
      setRefreshing(false);
    }
  };

  const handleRetry = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchJobRecommendations(10, false);
      if (data && Array.isArray(data.items)) {
        setRecommendations(data.items);
        setMeta(data);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Đã xảy ra lỗi không xác định khi tải lại dữ liệu',
      );
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (isoStr: string) => {
    if (!isoStr) return '';
    try {
      const date = new Date(isoStr);
      return date.toLocaleDateString('vi-VN');
    } catch {
      return isoStr;
    }
  };

  return (
    <section
      className="rj-surface-card rj-stack-md jr-section"
      aria-label="Việc làm phù hợp với bạn"
    >
      <SectionTitle
        title="Việc làm phù hợp với bạn"
        count={
          !loading && !error && recommendations.length > 0 ? recommendations.length : undefined
        }
        subtitle="Gợi ý các vị trí dựa trên điểm kỹ năng đã xác thực của bạn."
        actions={
          <button
            type="button"
            className="rj-btn rj-btn-secondary rj-btn-sm"
            onClick={handleRefresh}
            disabled={loading || refreshing}
            aria-label="Làm mới danh sách gợi ý"
          >
            <Icon name="refresh" size={16} className={refreshing ? 'rj-spin' : undefined} />
            <span>{refreshing ? 'Đang tính toán...' : 'Làm mới'}</span>
          </button>
        }
      />

      {meta && (
        <div className="rj-surface-card--inset jr-meta-bar">
          <div className="rj-tabular-nums">
            Tìm thấy <strong>{recommendations.length}</strong> vị trí phù hợp với kỹ năng của bạn
          </div>
          <div className="rj-row">
            {meta.isCached ? (
              <span className="rj-badge rj-badge-brand">
                <Icon name="clock" size={14} />
                <span>Cập nhật trong ngày</span>
              </span>
            ) : (
              <span className="rj-badge rj-badge-success">
                <Icon name="sparkles" size={14} />
                <span>Vừa cập nhật</span>
              </span>
            )}
          </div>
        </div>
      )}

      {loading && !refreshing && (
        <ListSkeleton
          variant="card"
          count={3}
          label="Đang phân tích hồ sơ kỹ năng và tìm vị trí phù hợp..."
        />
      )}

      {error && <ErrorState message={error} headingLevel={3} onRetry={handleRetry} />}

      {!loading && !error && recommendations.length === 0 && (
        <EmptyState
          icon="briefcase"
          headingLevel={3}
          title="Chưa có việc làm gợi ý phù hợp"
          description={
            meta?.message ||
            'Hiện chưa có tin tuyển dụng nào phù hợp với hồ sơ kỹ năng hiện tại của bạn.'
          }
          action={
            <Link to="/jobs" className="rj-btn rj-btn-secondary">
              <Icon name="search" size={16} />
              <span>Khám phá việc làm công khai</span>
            </Link>
          }
        />
      )}

      {!loading && !error && recommendations.length > 0 && (
        <>
          {meta?.message && (
            <div className="rj-alert rj-alert-warning rj-mb-0" role="status">
              <Icon name="alert-circle" size={18} />
              <span>{meta.message}</span>
            </div>
          )}

          <div className="jr-grid">
            {recommendations.map((job) => {
              const clampedScore = Math.max(0, Math.min(100, Math.round(job.score)));
              const hasRequiredSkills = Boolean(
                job.requiredSkills && job.requiredSkills.length > 0,
              );
              const hasMatchingSkills = Boolean(
                job.matchingSkills && job.matchingSkills.length > 0,
              );
              const hasMissingSkills = Boolean(job.missingSkills && job.missingSkills.length > 0);

              return (
                <article
                  key={job.jobId}
                  className="rj-surface-card rj-surface-card--interactive jr-card"
                >
                  <div className="rj-stack-sm">
                    {/* Zone 1: Identity & Match Score */}
                    <div className="rj-row-between rj-items-start">
                      <div className="rj-row-start rj-flex-1">
                        <CompanyAvatar name={job.companyName} size="md" />
                        <div className="rj-min-w-0 rj-flex-1">
                          <div className="rj-row">
                            <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                              #{job.rank}
                            </span>
                            <span className="jr-company">{job.companyName}</span>
                          </div>
                          <h3 className="rj-role-card-title">{job.title}</h3>
                        </div>
                      </div>
                      <div className="jr-score-col">
                        <MatchScoreBadge score={clampedScore} />
                        <span className="jr-score-text rj-tabular-nums">{clampedScore}% khớp</span>
                      </div>
                    </div>

                    {/* Zone 2: Facts, Emerald Progress, Explanation & Skills (including missingSkills) */}
                    <div className="rj-row">
                      <SalaryChip salaryRange={job.salaryRange} />
                      {job.location && (
                        <span className="rj-badge rj-badge-neutral">
                          <Icon name="map-pin" size={14} />
                          <span>{job.location}</span>
                        </span>
                      )}
                      {job.deadline && (
                        <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                          <Icon name="calendar" size={14} />
                          <span>Hạn: {formatDate(job.deadline)}</span>
                        </span>
                      )}
                    </div>

                    <div
                      className="rj-progress-track"
                      role="progressbar"
                      aria-label={`Mức độ phù hợp ${job.title}: ${clampedScore}%`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={clampedScore}
                    >
                      <span
                        className="rj-progress-fill"
                        style={{ transform: `scaleX(${(clampedScore / 100).toFixed(3)})` }}
                      />
                    </div>

                    <div className="rj-surface-card--inset rj-accent-left rj-stack-xs">
                      <div className="rj-row">
                        {job.isAiGenerated ? (
                          <span className="rj-badge rj-badge-brand ai-label">
                            <Icon name="sparkles" size={14} />
                            <span>Do AI tạo</span>
                          </span>
                        ) : (
                          <span className="rj-badge rj-badge-neutral system-label">
                            <Icon name="network" size={14} />
                            <span>Gợi ý hệ thống</span>
                          </span>
                        )}
                      </div>
                      <p className="rj-role-card-desc">{job.explanation}</p>
                    </div>

                    {(hasRequiredSkills || hasMatchingSkills || hasMissingSkills) && (
                      <div className="rj-stack-xs">
                        {hasRequiredSkills ? (
                          <div className="rj-stack-xs">
                            <div className="rj-page-header-kicker rj-mb-0">Kỹ năng phân tích:</div>
                            <div className="rj-row">
                              {job.requiredSkills.map((sk) => (
                                <span
                                  key={sk.skillCode}
                                  className={`rj-badge ${sk.satisfied ? 'rj-badge-success' : 'rj-badge-warning'}`}
                                  title={sk.satisfied ? 'Đã đạt yêu cầu' : 'Chưa đạt mức yêu cầu'}
                                >
                                  <Icon name={sk.satisfied ? 'check' : 'x'} size={12} />
                                  <span className="rj-tabular-nums">
                                    {sk.skillName} ({sk.candidateScore}/{sk.requiredLevel})
                                  </span>
                                </span>
                              ))}
                            </div>
                          </div>
                        ) : (
                          hasMatchingSkills && (
                            <div className="rj-stack-xs">
                              <div className="rj-page-header-kicker rj-mb-0">
                                Kỹ năng đạt yêu cầu:
                              </div>
                              <div className="rj-row">
                                {job.matchingSkills.map((skillName) => (
                                  <span key={skillName} className="rj-badge rj-badge-success">
                                    <Icon name="check" size={12} />
                                    <span>{skillName}</span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          )
                        )}

                        {/* Always show missingSkills prominently even when rounded score === 100 */}
                        {hasMissingSkills && (
                          <div className="rj-stack-xs jr-missing-group">
                            <div className="jr-missing-label">
                              <Icon name="alert-circle" size={14} />
                              <span>Kỹ năng còn thiếu:</span>
                            </div>
                            <div className="rj-row">
                              {job.missingSkills.map((skillName) => (
                                <span key={skillName} className="rj-badge rj-badge-warning">
                                  <Icon name="alert-circle" size={12} />
                                  <span>{skillName}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Zone 3: Primary & Secondary Actions */}
                  <div className="rj-row rj-divider-top jr-card-actions">
                    <button
                      type="button"
                      className="rj-btn rj-btn-primary rj-flex-1"
                      onClick={() =>
                        setApplyTarget({
                          jobId: job.jobId,
                          title: job.title,
                          companyName: job.companyName,
                        })
                      }
                    >
                      Ứng tuyển
                    </button>
                    <Link to={`/candidate/jobs/${job.jobId}`} className="rj-btn rj-btn-secondary">
                      Chi tiết JD
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <ApplyDialog
        isOpen={applyTarget !== null}
        job={applyTarget}
        onClose={() => setApplyTarget(null)}
      />
    </section>
  );
};
