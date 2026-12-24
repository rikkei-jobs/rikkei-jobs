import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../../../../shared/api/auth';
import { CompanyAvatar } from '../../../../shared/components/Avatar';
import { EmptyState } from '../../../../shared/components/EmptyState';
import { ErrorState } from '../../../../shared/components/ErrorState';
import { Icon, type IconName } from '../../../../shared/components/Icon';
import { ListSkeleton } from '../../../../shared/components/ListSkeleton';
import { MatchScoreBadge } from '../../../../shared/components/MatchScoreBadge';
import { SalaryChip } from '../../../../shared/components/SalaryChip';
import { SectionTitle } from '../../../../shared/components/SectionTitle';
import {
  getShowcaseStaggerStyle,
  hasPlayedMotionOnce,
  markMotionPlayed,
  navigateWithTransition,
  useCountUp,
  useInViewOnce,
} from '../../../../shared/utils/motion';
import { preloadRouteForPath } from '../../../../shared/utils/routeLazy';
import { fetchCandidateEvaluations } from '../../../candidate/api/candidateEvaluations';
import { fetchGapAnalysis, fetchMyTarget } from '../../../candidate/api/gapAnalysis';
import { fetchJobRecommendations } from '../../../candidate/api/jobRecommendations';
import { fetchMySkills, type SkillProfileItem } from '../../../candidate/api/skillProfile';
import { GROUP_LABELS, GROUP_ORDER, formatDate, formatScore } from '../../../candidate/skillLabels';
import type {
  CandidateEvaluation,
  GapAnalysisResponse,
  JobRecommendation,
} from '../../../candidate/types';
import { CompetencyRadarVisual } from '../../components/CompetencyRadarVisual';
import { useAuth } from '../../context/useAuth';
import { RoleHomeLayout } from './RoleHomeLayout';

interface PriorityLabel {
  readonly label: string;
  readonly className: string;
}

function getPriorityDisplay(priority: string): PriorityLabel {
  switch (priority) {
    case 'HIGH':
      return { label: 'Ưu tiên cao', className: 'is-high' };
    case 'MEDIUM':
      return { label: 'Trung bình', className: 'is-medium' };
    default:
      return { label: 'Cần lưu ý', className: 'is-low' };
  }
}

interface AnimatedMetricProps {
  readonly value: number;
  readonly suffix?: string;
  readonly active: boolean;
}

const AnimatedMetric: React.FC<AnimatedMetricProps> = ({ value, suffix = '', active }) => {
  const display = useCountUp(value, active);
  return (
    <span className="rj-metric-slot rj-tabular-nums">
      <span className="rj-metric-slot-reserve" aria-hidden="true">
        {value}
        {suffix}
      </span>
      <span className="rj-metric-slot-live">
        {display}
        {suffix}
      </span>
    </span>
  );
};

interface AnimatedBarProps {
  readonly percent: number;
  readonly active: boolean;
  readonly label: string;
}

const AnimatedProgressBar: React.FC<AnimatedBarProps> = ({ percent, active, label }) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const scale = active ? Number((clamped / 100).toFixed(3)) : 0;

  return (
    <div
      className="rj-progress-track"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
    >
      <span
        className="rj-progress-fill"
        style={{
          transform: `scaleX(${scale})`,
          backgroundColor: 'var(--rj-color-positive-fill)',
        }}
      />
    </div>
  );
};

export const CandidateHomePage: React.FC = () => {
  const { user, accessToken } = useAuth();
  const navigate = useNavigate();
  const [quickQuery, setQuickQuery] = useState('');

  const [playEntrance] = useState<boolean>(() => !hasPlayedMotionOnce('candidate-home-entrance'));

  useEffect(() => {
    markMotionPlayed('candidate-home-entrance');
  }, []);

  const canFetchLiveData = Boolean(
    accessToken && accessToken !== 'dev-preview-token' && user?.role === 'CANDIDATE',
  );

  const [isLoading, setIsLoading] = useState<boolean>(canFetchLiveData);
  const [skills, setSkills] = useState<readonly SkillProfileItem[]>([]);
  const [skillsError, setSkillsError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<readonly JobRecommendation[]>([]);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [targetState, setTargetState] = useState<'loading' | 'none' | 'ready' | 'error'>(
    canFetchLiveData ? 'loading' : 'none',
  );
  const [gapData, setGapData] = useState<GapAnalysisResponse | null>(null);
  const [evaluations, setEvaluations] = useState<readonly CandidateEvaluation[]>([]);
  const [evaluationsError, setEvaluationsError] = useState<string | null>(null);

  const heroStatsRef = useRef<HTMLDivElement | null>(null);
  const skillsSectionRef = useRef<HTMLElement | null>(null);
  const jobsSectionRef = useRef<HTMLElement | null>(null);
  const gapSectionRef = useRef<HTMLElement | null>(null);
  const evalSectionRef = useRef<HTMLElement | null>(null);

  const heroStatsVisible = useInViewOnce(heroStatsRef, !isLoading);
  const skillsVisible = useInViewOnce(skillsSectionRef, !isLoading);
  const jobsVisible = useInViewOnce(jobsSectionRef, !isLoading);
  const gapVisible = useInViewOnce(gapSectionRef, !isLoading);
  const evalVisible = useInViewOnce(evalSectionRef, !isLoading);

  const [reloadSeq, setReloadSeq] = useState(0);
  const reload = () => {
    setIsLoading(true);
    setTargetState('loading');
    setReloadSeq((seq) => seq + 1);
  };

  useEffect(() => {
    if (!canFetchLiveData) {
      return undefined;
    }

    let cancelled = false;
    const controller = new AbortController();
    const { signal } = controller;

    const loadDashboard = async () => {
      const [skillsRes, jobsRes, targetRes, evalRes] = await Promise.allSettled([
        fetchMySkills(signal),
        fetchJobRecommendations(3, false, signal),
        fetchMyTarget(signal),
        user?.id
          ? fetchCandidateEvaluations(user.id)
          : Promise.resolve({ userId: 0, evaluations: [] }),
      ]);

      if (cancelled || signal.aborted) {
        return;
      }

      if (skillsRes.status === 'fulfilled') {
        setSkills(Array.isArray(skillsRes.value) ? skillsRes.value : []);
        setSkillsError(null);
      } else {
        setSkills([]);
        setSkillsError('Chưa thể tải hồ sơ năng lực lúc này.');
      }

      if (jobsRes.status === 'fulfilled') {
        const items = jobsRes.value?.items;
        setJobs(Array.isArray(items) ? items.slice(0, 3) : []);
        setJobsError(null);
      } else {
        setJobs([]);
        setJobsError('Chưa thể tải danh sách việc làm gợi ý.');
      }

      if (evalRes.status === 'fulfilled') {
        const list = evalRes.value?.evaluations;
        setEvaluations(Array.isArray(list) ? list : []);
        setEvaluationsError(null);
      } else {
        setEvaluations([]);
        setEvaluationsError('Chưa thể tải phiếu đánh giá từ mentor.');
      }

      if (
        targetRes.status === 'fulfilled' &&
        targetRes.value &&
        typeof targetRes.value === 'object' &&
        'id' in targetRes.value
      ) {
        try {
          const analysis = await fetchGapAnalysis(undefined, signal);
          if (!cancelled && !signal.aborted) {
            if (
              analysis &&
              typeof analysis === 'object' &&
              analysis.target &&
              typeof analysis.target.name === 'string'
            ) {
              setGapData({
                target: analysis.target,
                readiness: typeof analysis.readiness === 'number' ? analysis.readiness : 0,
                items: Array.isArray(analysis.items) ? analysis.items : [],
              });
              setTargetState('ready');
            } else {
              setTargetState('none');
            }
          }
        } catch (err: unknown) {
          if (!cancelled && !signal.aborted) {
            if (err instanceof ApiError && err.status === 404) {
              setTargetState('none');
            } else {
              setTargetState('error');
            }
          }
        }
      } else if (targetRes.status === 'rejected') {
        const reason = targetRes.reason;
        if (reason instanceof ApiError && reason.status === 404) {
          setTargetState('none');
        } else {
          setTargetState('error');
        }
      } else {
        setTargetState('none');
      }

      if (!cancelled && !signal.aborted) {
        setIsLoading(false);
      }
    };

    void loadDashboard();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [canFetchLiveData, user?.id, reloadSeq]);

  const verifiedSkills = useMemo(
    () => skills.filter((item) => typeof item.verifiedScore === 'number'),
    [skills],
  );

  const groupMetrics = useMemo(() => {
    const sums: Record<string, { total: number; count: number }> = {};
    GROUP_ORDER.forEach((key) => {
      sums[key] = { total: 0, count: 0 };
    });

    verifiedSkills.forEach((item) => {
      const groupKey = item.skill?.group;
      if (groupKey && sums[groupKey] && typeof item.verifiedScore === 'number') {
        sums[groupKey].total += item.verifiedScore;
        sums[groupKey].count += 1;
      }
    });

    const averages: Record<string, number> = {};
    GROUP_ORDER.forEach((key) => {
      const entry = sums[key];
      averages[key] = entry.count > 0 ? Math.round(entry.total / entry.count) : 0;
    });

    const totalScore = verifiedSkills.reduce((acc, item) => acc + (item.verifiedScore ?? 0), 0);
    const overallAvg =
      verifiedSkills.length > 0 ? Math.round(totalScore / verifiedSkills.length) : 0;

    return { averages, sums, overallAvg };
  }, [verifiedSkills]);

  const latestEvaluation = evaluations.length > 0 ? evaluations[0] : null;
  const highPriorityGaps = useMemo(
    () => (gapData?.items ?? []).filter((item) => item.priority === 'HIGH'),
    [gapData],
  );

  const nextAction = useMemo<{
    readonly title: string;
    readonly detail: string;
    readonly ctaLabel: string;
    readonly ctaTo: string;
    readonly icon: IconName;
  }>(() => {
    if (verifiedSkills.length === 0) {
      return {
        title: 'Đồng bộ và kiểm tra hồ sơ năng lực của bạn',
        detail:
          'Xem bảng điểm xác thực từ LMS, bài thi và thực tập IOC hoặc tự đánh giá để hệ thống gợi ý việc làm chính xác.',
        ctaLabel: 'Xem hồ sơ năng lực',
        ctaTo: '/candidate/skills',
        icon: 'check-circle',
      };
    }
    if (targetState === 'none') {
      return {
        title: 'Chọn vị trí mục tiêu để đo mức độ sẵn sàng',
        detail: `Bạn đã có ${verifiedSkills.length} kỹ năng được xác thực. Hãy chọn một vị trí mục tiêu để biết chính xác kỹ năng nào cần bổ sung.`,
        ctaLabel: 'Phân tích khoảng thiếu',
        ctaTo: '/candidate/gap-analysis',
        icon: 'sparkles',
      };
    }
    if (gapData && highPriorityGaps.length > 0) {
      return {
        title: `Bổ sung ${highPriorityGaps.length} kỹ năng ưu tiên cho mục tiêu ${gapData.target.name}`,
        detail: `Mức độ sẵn sàng hiện tại là ${Math.round(gapData.readiness)}%. Tập trung cải thiện các kỹ năng còn thiếu để tăng cơ hội trúng tuyển.`,
        ctaLabel: 'Phân tích khoảng thiếu',
        ctaTo: '/candidate/gap-analysis',
        icon: 'sparkles',
      };
    }
    if (jobs.length > 0) {
      return {
        title: `Xem ${jobs.length} vị trí việc làm phù hợp với bạn`,
        detail: `Vị trí phù hợp nhất đạt mức phù hợp ${Math.round(jobs[0].score)}% dựa trên hồ sơ kỹ năng đã xác thực.`,
        ctaLabel: 'Xem việc làm gợi ý',
        ctaTo: '/candidate/jobs',
        icon: 'briefcase',
      };
    }
    return {
      title: 'Theo dõi hồ sơ năng lực và đánh giá từ mentor',
      detail:
        'Kiểm tra điểm kỹ năng mới nhất và phản hồi từ mentor để chuẩn bị cho đợt tuyển dụng.',
      ctaLabel: 'Xem hồ sơ năng lực',
      ctaTo: '/candidate/skills',
      icon: 'check-circle',
    };
  }, [verifiedSkills.length, targetState, gapData, highPriorityGaps.length, jobs]);

  const handleRouteLink = (event: React.MouseEvent<HTMLAnchorElement>, to: string) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    void navigateWithTransition(
      () => navigate(to),
      () => preloadRouteForPath(to),
    );
  };

  const handleRoutePreload = (to: string) => {
    void preloadRouteForPath(to);
  };

  return (
    <RoleHomeLayout
      roleTitle="Ứng viên"
      roleBadgeClass="rj-role-candidate"
      roleIcon="user"
      description="Theo dõi hồ sơ năng lực, việc làm gợi ý, kỹ năng còn thiếu và đánh giá từ mentor."
      isLoading={isLoading}
    >
      <div className={`rj-cand-home${playEntrance ? ' is-entering' : ''}`}>
        {/* 1. Option 1 Deep-Red Career Hero + Quick Job Search + Next Action + KPI Strip */}
        <section className="rj-cand-hero rj-stack-md" aria-label="Tổng quan ứng viên">
          <div
            className="rj-stack-md"
            style={{
              background: 'var(--rj-hero-bg)',
              color: 'var(--rj-brand-mark-contrast)',
              padding: 'var(--rj-primitive-space-6)',
              borderRadius: 'var(--rj-radius-xl)',
              boxShadow: 'var(--rj-shadow-2)',
            }}
          >
            <header className="rj-mb-0 rj-stack-xs">
              <p
                style={{
                  margin: 0,
                  fontSize: 'var(--rj-text-xs)',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  color: 'var(--rj-hero-card-text)',
                }}
              >
                Không gian ứng viên
              </p>
              <h1
                style={{
                  margin: 0,
                  fontSize: 'clamp(1.375rem, 2.5vw, 1.875rem)',
                  fontWeight: 800,
                  lineHeight: 1.25,
                  color: 'var(--rj-brand-mark-contrast)',
                }}
              >
                {`Chào mừng, ${user?.fullName || 'Người dùng'}!`}
              </h1>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.9375rem',
                  lineHeight: 1.5,
                  color: 'var(--rj-hero-card-text)',
                  maxWidth: '46rem',
                }}
              >
                Theo dõi năng lực đã xác thực, việc làm phù hợp và lộ trình phát triển tiếp theo của
                bạn.
              </p>
            </header>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = quickQuery.trim();
                const target = trimmed ? `/jobs?q=${encodeURIComponent(trimmed)}` : '/jobs';
                preloadRouteForPath('/jobs');
                void navigateWithTransition(() => navigate(target));
              }}
              role="search"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.5rem',
                backgroundColor: 'var(--rj-color-surface-card)',
                padding: '0.5rem',
                borderRadius: 'var(--rj-radius-lg)',
                border: '1px solid var(--rj-color-border-subtle)',
              }}
            >
              <label className="rj-sr-only" htmlFor="cand-hero-job-search">
                Tìm việc làm theo vị trí hoặc tên doanh nghiệp
              </label>
              <div
                style={{
                  flex: '1 1 15rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0 0.75rem',
                  minHeight: '2.75rem',
                  backgroundColor: 'var(--rj-color-surface-input)',
                  borderRadius: 'var(--rj-radius-md)',
                  border: '1px solid var(--rj-color-border-subtle)',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    color: 'var(--rj-color-text-muted)',
                    flexShrink: 0,
                  }}
                >
                  <Icon name="search" size={18} />
                </span>
                <input
                  id="cand-hero-job-search"
                  type="search"
                  className="rj-cand-hero-search-input"
                  placeholder="Tìm vị trí, công ty..."
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="rj-btn rj-btn-primary"
                style={{ minHeight: '2.75rem', flex: '0 0 auto' }}
              >
                <Icon name="search" size={16} />
                <span>Tìm việc làm</span>
              </button>
            </form>
          </div>

          <div key={isLoading ? 'cand-hero-loading' : 'cand-hero-ready'} className="rj-stack-md">
            <div
              className="rj-surface-card rj-surface-card--elevated rj-cand-next-box"
              style={getShowcaseStaggerStyle(1)}
            >
              <div className="rj-cand-next-content">
                <span className="rj-page-header-kicker">Bước tiếp theo cho bạn</span>
                <h2 className="rj-role-card-title">{nextAction.title}</h2>
                <p className="rj-role-card-desc">{nextAction.detail}</p>
              </div>
              <div className="rj-row">
                <Link
                  to={nextAction.ctaTo}
                  className="rj-btn rj-btn-primary"
                  onMouseEnter={() => handleRoutePreload(nextAction.ctaTo)}
                  onFocus={() => handleRoutePreload(nextAction.ctaTo)}
                  onClick={(e) => handleRouteLink(e, nextAction.ctaTo)}
                >
                  <Icon name={nextAction.icon} size={18} />
                  <span>{nextAction.ctaLabel}</span>
                </Link>
                <Link
                  to="/candidate/interviews"
                  className="rj-btn rj-btn-secondary"
                  onMouseEnter={() => handleRoutePreload('/candidate/interviews')}
                  onFocus={() => handleRoutePreload('/candidate/interviews')}
                  onClick={(e) => handleRouteLink(e, '/candidate/interviews')}
                >
                  <Icon name="calendar" size={18} />
                  <span>Lịch phỏng vấn</span>
                </Link>
              </div>
            </div>

            <div ref={heroStatsRef} className="rj-metrics-strip rj-metrics-strip--4">
              <div className="rj-surface-card rj-cand-kpi-card rj-stack-xs">
                <span className="rj-page-header-kicker">Kỹ năng đã xác thực</span>
                <strong className="rj-cand-metric-val">
                  {isLoading ? (
                    <span className="rj-skeleton rj-skeleton-inline" aria-hidden="true" />
                  ) : (
                    <AnimatedMetric value={verifiedSkills.length} active={heroStatsVisible} />
                  )}
                </strong>
              </div>
              <div className="rj-surface-card rj-cand-kpi-card rj-stack-xs">
                <span className="rj-page-header-kicker">Điểm trung bình</span>
                <strong className="rj-cand-metric-val">
                  {isLoading ? (
                    <span className="rj-skeleton rj-skeleton-inline" aria-hidden="true" />
                  ) : verifiedSkills.length > 0 ? (
                    <AnimatedMetric
                      value={groupMetrics.overallAvg}
                      suffix="/100"
                      active={heroStatsVisible}
                    />
                  ) : (
                    <span className="rj-cand-muted">Chưa có</span>
                  )}
                </strong>
              </div>
              <div className="rj-surface-card rj-cand-kpi-card rj-stack-xs">
                <span className="rj-page-header-kicker">Mức sẵn sàng mục tiêu</span>
                <strong className="rj-cand-metric-val">
                  {isLoading ? (
                    <span className="rj-skeleton rj-skeleton-inline" aria-hidden="true" />
                  ) : gapData ? (
                    <AnimatedMetric
                      value={Math.round(gapData.readiness)}
                      suffix="%"
                      active={heroStatsVisible}
                    />
                  ) : (
                    <span className="rj-cand-muted">Chưa chọn</span>
                  )}
                </strong>
              </div>
              <div className="rj-surface-card rj-cand-kpi-card rj-stack-xs">
                <span className="rj-page-header-kicker">Đánh giá từ mentor</span>
                <strong className="rj-cand-metric-val">
                  {isLoading ? (
                    <span className="rj-skeleton rj-skeleton-inline" aria-hidden="true" />
                  ) : (
                    <AnimatedMetric value={evaluations.length} active={heroStatsVisible} />
                  )}
                </strong>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Asymmetric 65/35 Main Grid */}
        <div key={isLoading ? 'cand-grid-loading' : 'cand-grid-ready'} className="rj-cand-grid">
          <div className="rj-stack-lg">
            {/* Top Job Recommendations */}
            <section
              ref={jobsSectionRef}
              className={`rj-surface-card rj-stack-md rj-scroll-reveal${jobsVisible ? ' is-in-view' : ''}`}
              aria-labelledby="cand-jobs-heading"
            >
              <SectionTitle
                id="cand-jobs-heading"
                title="Việc làm gợi ý"
                count={!isLoading && jobs.length > 0 ? jobs.length : undefined}
                subtitle="Xếp hạng theo mức độ tương thích thực tế với kỹ năng đã xác thực."
                actions={
                  <Link
                    to="/candidate/jobs"
                    className="rj-btn rj-btn-secondary rj-btn-sm"
                    onMouseEnter={() => handleRoutePreload('/candidate/jobs')}
                    onFocus={() => handleRoutePreload('/candidate/jobs')}
                    onClick={(e) => handleRouteLink(e, '/candidate/jobs')}
                  >
                    <Icon name="briefcase" size={16} />
                    <span>Xem việc làm gợi ý</span>
                  </Link>
                }
              />

              {isLoading ? (
                <ListSkeleton variant="card" count={2} label="Đang tải việc làm gợi ý" />
              ) : jobsError ? (
                <ErrorState message={jobsError} headingLevel={3} onRetry={reload} />
              ) : jobs.length === 0 ? (
                <EmptyState
                  icon="briefcase"
                  headingLevel={3}
                  title="Chưa có việc làm gợi ý phù hợp"
                  description="Chưa có việc làm gợi ý phù hợp. Hãy cập nhật hoặc kiểm tra lại hồ sơ kỹ năng để nhận đề xuất."
                  action={
                    <Link
                      to="/candidate/skills"
                      className="rj-btn rj-btn-secondary"
                      onMouseEnter={() => handleRoutePreload('/candidate/skills')}
                      onFocus={() => handleRoutePreload('/candidate/skills')}
                      onClick={(e) => handleRouteLink(e, '/candidate/skills')}
                    >
                      <span>Xem hồ sơ năng lực</span>
                    </Link>
                  }
                />
              ) : (
                <ul className="rj-list-reset rj-stack-sm">
                  {jobs.map((job, idx) => {
                    const score = Math.round(job.score);
                    const jobDetailUrl = `/candidate/jobs/${job.jobId}`;
                    return (
                      <li
                        key={job.jobId}
                        className="rj-surface-card--inset rj-stack-sm rj-surface-card--interactive rj-stagger-item"
                        style={getShowcaseStaggerStyle(idx)}
                      >
                        <div
                          className="rj-row-between rj-min-w-0"
                          style={{ alignItems: 'flex-start' }}
                        >
                          <div className="rj-row-start rj-flex-1">
                            <CompanyAvatar name={job.companyName} size="md" />
                            <div className="rj-flex-1">
                              <h3 className="rj-role-card-title">
                                <Link
                                  to={jobDetailUrl}
                                  className="rj-cand-job-link"
                                  onMouseEnter={() => handleRoutePreload(jobDetailUrl)}
                                  onFocus={() => handleRoutePreload(jobDetailUrl)}
                                  onClick={(e) => handleRouteLink(e, jobDetailUrl)}
                                >
                                  {job.title}
                                </Link>
                              </h3>
                              <p className="rj-cand-job-company">{job.companyName}</p>
                            </div>
                          </div>
                          <MatchScoreBadge score={score} />
                        </div>

                        <div className="rj-row rj-min-w-0">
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
                              <span>Hạn nộp: {formatDate(job.deadline)}</span>
                            </span>
                          )}
                        </div>

                        <AnimatedProgressBar
                          percent={score}
                          active={jobsVisible}
                          label={`Mức độ phù hợp ${job.title}: ${score}%`}
                        />

                        {(job.matchingSkills.length > 0 || job.missingSkills.length > 0) && (
                          <div className="rj-stack-2">
                            {job.matchingSkills.length > 0 && (
                              <div className="rj-row">
                                {job.matchingSkills.slice(0, 4).map((skillName) => (
                                  <span key={skillName} className="rj-badge rj-badge-success">
                                    <Icon name="check" size={12} />
                                    <span>{skillName}</span>
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Always display missingSkills prominently even if rounded score === 100 */}
                            {job.missingSkills.length > 0 && (
                              <div className="rj-row rj-cand-missing-row">
                                <span className="rj-cand-missing-label">Còn thiếu:</span>
                                {job.missingSkills.map((skillName) => (
                                  <span key={skillName} className="rj-badge rj-badge-warning">
                                    <Icon name="alert-circle" size={12} />
                                    <span>{skillName}</span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Target & Gap Analysis */}
            <section
              ref={gapSectionRef}
              className={`rj-surface-card rj-stack-md rj-scroll-reveal${gapVisible ? ' is-in-view' : ''}`}
              aria-labelledby="cand-gap-heading"
            >
              <SectionTitle
                id="cand-gap-heading"
                title="Khoảng thiếu hụt năng lực"
                subtitle="So sánh điểm kỹ năng hiện có với yêu cầu vị trí mục tiêu của bạn."
                actions={
                  <Link
                    to="/candidate/gap-analysis"
                    className="rj-btn rj-btn-secondary rj-btn-sm"
                    onMouseEnter={() => handleRoutePreload('/candidate/gap-analysis')}
                    onFocus={() => handleRoutePreload('/candidate/gap-analysis')}
                    onClick={(e) => handleRouteLink(e, '/candidate/gap-analysis')}
                  >
                    <Icon name="sparkles" size={16} />
                    <span>Phân tích khoảng thiếu</span>
                  </Link>
                }
              />

              {isLoading || targetState === 'loading' ? (
                <ListSkeleton variant="card" count={1} label="Đang tải phân tích khoảng thiếu" />
              ) : targetState === 'ready' && gapData ? (
                <div className="rj-stack-sm">
                  <div className="rj-row-between">
                    <div>
                      <p className="rj-page-header-kicker rj-mb-0">Mục tiêu hiện tại</p>
                      <strong className="rj-role-card-title">{gapData.target.name}</strong>
                    </div>
                    <MatchScoreBadge
                      score={gapData.readiness}
                      label={`Sẵn sàng ${Math.round(gapData.readiness)}%`}
                    />
                  </div>

                  <AnimatedProgressBar
                    percent={gapData.readiness}
                    active={gapVisible}
                    label={`Mức độ sẵn sàng mục tiêu ${gapData.target.name}: ${Math.round(gapData.readiness)}%`}
                  />

                  {gapData.items.length > 0 ? (
                    <ul className="rj-list-reset rj-stack-sm">
                      {gapData.items.slice(0, 3).map((item) => {
                        const badge = getPriorityDisplay(item.priority);
                        return (
                          <li key={item.skillId} className="rj-cand-tile rj-row-between">
                            <div className="rj-row">
                              <span className="rj-cand-skill">{item.skillName}</span>
                              <span className={`rj-cand-priority-badge ${badge.className}`}>
                                {badge.label}
                              </span>
                            </div>
                            <span className="rj-cand-meta rj-tabular-nums">
                              Hiện có {formatScore(item.current)} / Yêu cầu{' '}
                              {formatScore(item.required)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="rj-role-card-desc">
                      Bạn đã đạt toàn bộ ngưỡng kỹ năng cho vị trí mục tiêu này.
                    </p>
                  )}
                </div>
              ) : targetState === 'error' ? (
                <ErrorState
                  message="Không thể tải thông tin vị trí mục tiêu lúc này."
                  headingLevel={3}
                  onRetry={reload}
                />
              ) : (
                <EmptyState
                  compact
                  headingLevel={3}
                  icon="sparkles"
                  title="Chưa chọn vị trí mục tiêu"
                  description="Bạn chưa chọn vị trí mục tiêu. Hãy chọn mục tiêu nghề nghiệp để xem khoảng thiếu kỹ năng."
                />
              )}
            </section>

            {/* Mentor Evaluations */}
            <section
              ref={evalSectionRef}
              className={`rj-surface-card rj-stack-md rj-scroll-reveal${evalVisible ? ' is-in-view' : ''}`}
              aria-labelledby="cand-eval-heading"
            >
              <SectionTitle
                id="cand-eval-heading"
                title="Đánh giá từ mentor"
                subtitle="Nhận xét và điểm tiêu chí sau thực tập hoặc phỏng vấn thử."
                actions={
                  <Link
                    to="/candidate/evaluations"
                    className="rj-btn rj-btn-secondary rj-btn-sm"
                    onMouseEnter={() => handleRoutePreload('/candidate/evaluations')}
                    onFocus={() => handleRoutePreload('/candidate/evaluations')}
                    onClick={(e) => handleRouteLink(e, '/candidate/evaluations')}
                  >
                    <Icon name="file-check" size={16} />
                    <span>Xem đánh giá</span>
                  </Link>
                }
              />

              {isLoading ? (
                <ListSkeleton variant="card" count={1} label="Đang tải đánh giá mentor" />
              ) : evaluationsError ? (
                <ErrorState message={evaluationsError} headingLevel={3} onRetry={reload} />
              ) : latestEvaluation ? (
                <div className="rj-stack-sm">
                  <div className="rj-row-between">
                    <span className="rj-badge rj-badge-brand">
                      {latestEvaluation.context === 'INTERNSHIP' ? 'Thực tập' : 'Phỏng vấn'}
                    </span>
                    <span className="rj-cand-meta rj-tabular-nums">
                      Mentor: {latestEvaluation.mentor.name} •{' '}
                      {formatDate(latestEvaluation.submittedAt)}
                    </span>
                  </div>
                  {latestEvaluation.overallComment && (
                    <p className="rj-mb-0">{latestEvaluation.overallComment}</p>
                  )}
                  {latestEvaluation.scores.length > 0 && (
                    <div className="rj-stack-sm">
                      {latestEvaluation.scores.slice(0, 4).map((sc) => (
                        <div key={sc.criterionId} className="rj-cand-tile rj-row-between">
                          <span>{sc.criterionDescription}</span>
                          <strong className="rj-tabular-nums">{sc.score}/100</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <EmptyState
                  compact
                  headingLevel={3}
                  icon="file-check"
                  title="Chưa có đánh giá từ mentor"
                  description="Chưa có phiếu đánh giá nào được mentor gửi cho hồ sơ của bạn."
                />
              )}
            </section>
          </div>

          {/* Right 4fr Utility Rail: Real Competency Radar & Roadmap */}
          <aside
            className="rj-stack-lg"
            aria-label="Tổng quan năng lực và lộ trình"
            style={{ position: 'sticky', top: '5rem', alignSelf: 'start' }}
          >
            <section
              ref={skillsSectionRef}
              className={`rj-surface-card rj-stack-md rj-scroll-reveal${skillsVisible ? ' is-in-view' : ''}`}
              aria-labelledby="cand-radar-heading"
            >
              <SectionTitle
                id="cand-radar-heading"
                title="Hồ sơ năng lực"
                subtitle="Tổng hợp điểm trung bình từ các kỹ năng đã xác thực."
              />

              {isLoading ? (
                <div className="rj-stack-sm" role="status" aria-label="Đang tải hồ sơ năng lực">
                  <div className="rj-skeleton rj-skeleton-radar" />
                </div>
              ) : skillsError ? (
                <ErrorState message={skillsError} headingLevel={3} onRetry={reload} />
              ) : verifiedSkills.length > 0 ? (
                <>
                  <CompetencyRadarVisual
                    scoresByGroup={groupMetrics.averages}
                    caption="Điểm trung bình 6 nhóm kỹ năng từ dữ liệu đã xác thực của bạn"
                  />

                  <ul className="rj-list-reset rj-stack-sm">
                    {GROUP_ORDER.map((groupKey) => {
                      const avg = groupMetrics.averages[groupKey] ?? 0;
                      const count = groupMetrics.sums[groupKey]?.count ?? 0;
                      return (
                        <li key={groupKey} className="rj-stack-xs">
                          <div className="rj-row-between rj-cand-group-head">
                            <span>{GROUP_LABELS[groupKey]}</span>
                            <span className="rj-tabular-nums">
                              {count > 0 ? (
                                <AnimatedMetric value={avg} suffix="/100" active={skillsVisible} />
                              ) : (
                                'Chưa có'
                              )}
                            </span>
                          </div>
                          <AnimatedProgressBar
                            percent={avg}
                            active={skillsVisible}
                            label={`${GROUP_LABELS[groupKey]}: ${avg} trên 100`}
                          />
                        </li>
                      );
                    })}
                  </ul>

                  <Link
                    to="/candidate/skills"
                    className="rj-btn rj-btn-secondary rj-btn-block"
                    onMouseEnter={() => handleRoutePreload('/candidate/skills')}
                    onFocus={() => handleRoutePreload('/candidate/skills')}
                    onClick={(e) => handleRouteLink(e, '/candidate/skills')}
                  >
                    <Icon name="check-circle" size={16} />
                    <span>Xem hồ sơ năng lực</span>
                  </Link>
                </>
              ) : (
                <EmptyState
                  compact
                  headingLevel={3}
                  icon="check-circle"
                  title="Chưa có điểm kỹ năng xác thực"
                  description="Chưa có điểm kỹ năng xác thực để vẽ biểu đồ. Mở hồ sơ năng lực để đồng bộ kết quả LMS, bài thi và thực tập IOC."
                  action={
                    <Link
                      to="/candidate/skills"
                      className="rj-btn rj-btn-primary rj-btn-block"
                      onMouseEnter={() => handleRoutePreload('/candidate/skills')}
                      onFocus={() => handleRoutePreload('/candidate/skills')}
                      onClick={(e) => handleRouteLink(e, '/candidate/skills')}
                    >
                      <Icon name="check-circle" size={16} />
                      <span>Xem hồ sơ năng lực</span>
                    </Link>
                  }
                />
              )}
            </section>

            <section className="rj-surface-card rj-stack-md" aria-labelledby="cand-roadmap-heading">
              <SectionTitle id="cand-roadmap-heading" title="Tính năng sắp ra mắt" />
              <ul className="rj-list-reset rj-stack-sm">
                <li className="rj-cand-tile rj-row-between">
                  <div>
                    <strong className="rj-cand-skill">Trợ lý AI</strong>
                    <p className="rj-cand-meta">
                      Hỏi đáp lộ trình nghề nghiệp, góp ý CV và luyện phỏng vấn thử theo tin tuyển
                      dụng.
                    </p>
                  </div>
                  <Link
                    to="/candidate/ai"
                    className="rj-btn rj-btn-secondary rj-btn-sm"
                    onMouseEnter={() => handleRoutePreload('/candidate/ai')}
                    onFocus={() => handleRoutePreload('/candidate/ai')}
                    onClick={(e) => handleRouteLink(e, '/candidate/ai')}
                  >
                    <span>Mở Trợ lý AI</span>
                  </Link>
                </li>
                <li className="rj-cand-tile rj-row-between">
                  <div>
                    <strong className="rj-cand-skill">Khóa học bổ sung trên LMS</strong>
                    <p className="rj-cand-meta">
                      Gợi ý học phần bù đắp kỹ năng còn thiếu trực tiếp trên LMS.
                    </p>
                  </div>
                  <span className="rj-card-soon-badge">Sắp ra mắt</span>
                </li>
              </ul>
            </section>
          </aside>
        </div>
      </div>
    </RoleHomeLayout>
  );
};

export default CandidateHomePage;
