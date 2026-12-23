import React, { useContext, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { jobMatchApi, type JobMatchResponse } from '../../../shared/api/jobMatch';
import { CompanyAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { MatchScoreCard } from '../../../shared/components/MatchScoreCard';
import { SalaryChip } from '../../../shared/components/SalaryChip';
import { preloadRouteForPath } from '../../../shared/utils/routeLazy';
import { AuthContext } from '../../identity/context/authContextDef';
import { fetchPublicJobDetail } from '../api/publicJobsApi';
import { PublicTopBar } from '../components/PublicTopBar';
import '../styles/publicJobs.css';
import type { PublicJobDetailResponse } from '../types';

function formatDeadline(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  return parsed.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getSafeExternalUrl(url?: string | null): string | null {
  if (typeof url !== 'string') {
    return null;
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    return trimmed;
  }
  return null;
}

export const PublicJobDetailPage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const auth = useContext(AuthContext);

  const parsedJobId = Number.parseInt(jobId ?? '', 10);
  const isValidJobId =
    Number.isInteger(parsedJobId) &&
    parsedJobId > 0 &&
    String(parsedJobId) === (jobId ?? '').trim();

  const [detail, setDetail] = useState<PublicJobDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isValidJobId);
  const [isNotFound, setIsNotFound] = useState<boolean>(!isValidJobId);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [matchReloadToken, setMatchReloadToken] = useState(0);
  const [matchResult, setMatchResult] = useState<{
    readonly key: string;
    readonly data: JobMatchResponse;
  } | null>(null);
  const [matchErrorState, setMatchErrorState] = useState<{
    readonly key: string;
    readonly message: string;
  } | null>(null);

  const viewsAsCandidate = auth?.user?.role === 'CANDIDATE';

  useEffect(() => {
    if (!isValidJobId) {
      return undefined;
    }

    const controller = new AbortController();
    let isActive = true;

    const loadDetail = async () => {
      setIsLoading(true);
      setIsNotFound(false);
      setLoadError(null);
      try {
        const res = await fetchPublicJobDetail(
          parsedJobId,
          controller.signal,
          ...(viewsAsCandidate ? ([true] as const) : []),
        );
        if (isActive) {
          setDetail(res);
        }
      } catch (err) {
        if (!isActive || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        if (err instanceof ApiError && (err.status === 404 || err.code === 'NOT_FOUND')) {
          setIsNotFound(true);
          setDetail(null);
        } else if (err instanceof ApiError) {
          setLoadError(err.message);
        } else if (err instanceof Error && err.message.trim()) {
          setLoadError(err.message);
        } else {
          setLoadError('Không thể tải chi tiết tin tuyển dụng. Vui lòng thử lại.');
        }
      } finally {
        if (isActive) {
          setIsLoading(false);
        }
      }
    };

    void loadDetail();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [isValidJobId, parsedJobId, reloadToken, viewsAsCandidate]);

  const showLoading = isValidJobId && isLoading;
  const showNotFound = !isValidJobId || isNotFound;
  const activeError = isValidJobId ? loadError : null;
  const userRole = auth?.user?.role?.toUpperCase() ?? null;
  const isAuthenticated = Boolean(auth?.isAuthenticated && auth.user);
  const canShowCandidateMatch = Boolean(isAuthenticated && userRole === 'CANDIDATE' && detail);
  const currentMatchKey = detail ? `${detail.id}:${matchReloadToken}` : '';
  const matchLoading =
    canShowCandidateMatch &&
    matchResult?.key !== currentMatchKey &&
    matchErrorState?.key !== currentMatchKey;
  const activeMatch =
    canShowCandidateMatch && matchResult?.key === currentMatchKey ? matchResult.data : null;
  const activeMatchError =
    canShowCandidateMatch && matchErrorState?.key === currentMatchKey
      ? matchErrorState.message
      : null;
  const candidateJobPath = detail ? `/candidate/jobs/${detail.id}` : '/candidate';
  const loginRedirectUrl = `/login?redirect=${encodeURIComponent(candidateJobPath)}`;
  const companyWebsite = getSafeExternalUrl(detail?.company?.website);

  useEffect(() => {
    if (!canShowCandidateMatch || !detail) {
      return undefined;
    }

    const controller = new AbortController();
    let isActive = true;
    const key = `${detail.id}:${matchReloadToken}`;

    jobMatchApi
      .getMyJobMatch(detail.id, controller.signal)
      .then((res) => {
        if (!isActive) {
          return;
        }
        setMatchErrorState(null);
        setMatchResult({ key, data: res });
      })
      .catch((err: unknown) => {
        if (!isActive || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        const message =
          err instanceof ApiError && err.message.trim()
            ? err.message
            : err instanceof Error && err.message.trim()
              ? err.message
              : 'Không thể tải phân tích khớp kỹ năng lúc này.';
        setMatchErrorState({ key, message });
      });

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [canShowCandidateMatch, detail, matchReloadToken]);

  return (
    <div className="rj-pub-shell">
      <PublicTopBar />

      <main className="rj-flex-1">
        <div className="rj-pub-container">
          <Link
            to="/jobs"
            className="rj-pub-back-link"
            onMouseEnter={() => preloadRouteForPath('/jobs')}
          >
            <Icon name="arrow-left" size={16} />
            <span>Quay lại danh sách việc làm</span>
          </Link>

          {showLoading ? (
            <ListSkeleton variant="card" count={3} label="Đang tải chi tiết việc làm..." />
          ) : showNotFound ? (
            <EmptyState
              headingLevel={1}
              title="Tin tuyển dụng không tồn tại hoặc đã đóng"
              description="Vị trí này hiện không còn mở công khai hoặc đường dẫn không hợp lệ."
              icon="briefcase"
              action={
                <Link to="/jobs" className="rj-btn rj-btn-primary rj-btn-sm">
                  <span>Xem việc làm khác</span>
                </Link>
              }
            />
          ) : activeError ? (
            <ErrorState
              headingLevel={1}
              title="Không thể tải chi tiết việc làm"
              message={activeError}
              onRetry={() => setReloadToken((prev) => prev + 1)}
            />
          ) : detail ? (
            <div className="rj-detail-rail-grid">
              <div>
                <section
                  className="rj-surface-card rj-card-accent-top rj-pub-detail-hero-card"
                  aria-labelledby="pub-job-title"
                >
                  <div className="rj-row-between rj-items-start">
                    <div className="rj-pub-job-card-head">
                      <CompanyAvatar
                        name={detail.companyName}
                        logoUrl={detail.companyLogoUrl}
                        size="lg"
                      />
                      <div>
                        <h1 id="pub-job-title" className="rj-pub-detail-title">
                          {detail.title}
                        </h1>
                        <p className="rj-pub-detail-company">{detail.companyName}</p>
                      </div>
                    </div>

                    <div className="rj-pub-detail-cta-group">
                      {!isAuthenticated ? (
                        <Link
                          to={loginRedirectUrl}
                          state={{ from: candidateJobPath }}
                          className="rj-btn rj-btn-primary"
                          onMouseEnter={() => preloadRouteForPath('/login')}
                        >
                          <span>Đăng nhập để ứng tuyển</span>
                          <Icon name="arrow-right" size={16} />
                        </Link>
                      ) : userRole === 'CANDIDATE' ? (
                        <Link
                          to={candidateJobPath}
                          className="rj-btn rj-btn-primary"
                          onMouseEnter={() => preloadRouteForPath(candidateJobPath)}
                        >
                          <span>Ứng tuyển / Xem độ phù hợp</span>
                          <Icon name="arrow-right" size={16} />
                        </Link>
                      ) : (
                        <p className="rj-pub-role-note">
                          <Icon name="info" size={14} /> Đăng nhập bằng tài khoản học viên để ứng
                          tuyển
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="rj-facts-grid">
                    <div className="rj-fact-box">
                      <Icon name="banknote" size={20} className="rj-fact-icon" />
                      <div>
                        <span className="rj-fact-label">Mức lương</span>
                        <span className="rj-fact-value rj-tabular-nums">
                          {detail.salaryRange?.trim() || 'Thỏa thuận'}
                        </span>
                      </div>
                    </div>

                    <div className="rj-fact-box">
                      <Icon name="map-pin" size={20} className="rj-fact-icon" />
                      <div>
                        <span className="rj-fact-label">Địa điểm</span>
                        <span className="rj-fact-value">
                          {detail.location?.trim() || 'Chưa cập nhật'}
                        </span>
                      </div>
                    </div>

                    <div className="rj-fact-box">
                      <Icon name="calendar" size={20} className="rj-fact-icon" />
                      <div>
                        <span className="rj-fact-label">Hạn nộp hồ sơ</span>
                        <span className="rj-fact-value rj-tabular-nums">
                          {formatDeadline(detail.deadline)}
                        </span>
                      </div>
                    </div>
                  </div>
                </section>

                <section
                  className="rj-surface-card rj-pub-detail-section"
                  aria-labelledby="pub-job-desc-heading"
                >
                  <h2 id="pub-job-desc-heading" className="rj-pub-detail-h2">
                    <Icon name="file-text" size={18} />
                    <span>Mô tả công việc</span>
                  </h2>
                  <p className="rj-pub-detail-desc">
                    {detail.description?.trim() ||
                      'Mô tả công việc đang được nhà tuyển dụng cập nhật.'}
                  </p>
                </section>

                <section
                  className="rj-surface-card rj-pub-detail-section"
                  aria-labelledby="pub-job-skills-heading"
                >
                  <h2 id="pub-job-skills-heading" className="rj-pub-detail-h2">
                    <Icon name="award" size={18} />
                    <span>Kỹ năng yêu cầu ({detail.requiredSkills.length})</span>
                  </h2>

                  {detail.requiredSkills.length === 0 ? (
                    <EmptyState
                      compact
                      headingLevel={3}
                      title="Chưa có kỹ năng yêu cầu cụ thể"
                      description="Vui lòng tham khảo mô tả công việc ở trên."
                      icon="award"
                    />
                  ) : (
                    <div className="rj-stack-sm">
                      {detail.requiredSkills.map((skill) => (
                        <div
                          key={skill.skillCode}
                          className="rj-surface-card--inset rj-row-between rj-pub-req-skill-item"
                        >
                          <span className="rj-pub-req-skill-name">{skill.skillName}</span>
                          <div className="rj-pub-req-skill-meta">
                            <span
                              className={
                                skill.mandatory
                                  ? 'rj-badge rj-badge-brand'
                                  : 'rj-badge rj-badge-neutral'
                              }
                            >
                              {skill.mandatory ? 'Bắt buộc' : 'Ưu tiên'}
                            </span>
                            <span className="rj-tabular-nums">Mức {skill.requiredLevel}/100</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {canShowCandidateMatch && (
                  <div style={{ marginTop: 'var(--rj-primitive-space-4)' }}>
                    <MatchScoreCard
                      match={activeMatch}
                      loading={matchLoading}
                      error={activeMatchError}
                      onRetry={() => setMatchReloadToken((prev) => prev + 1)}
                      headingLevel={2}
                    />
                  </div>
                )}
              </div>

              <aside
                className="rj-stack-md rj-pub-sticky-rail"
                aria-label="Thông tin doanh nghiệp và việc làm liên quan"
              >
                <section
                  className="rj-surface-card rj-pub-rail-card"
                  aria-labelledby="pub-company-heading"
                >
                  <h2 id="pub-company-heading" className="rj-pub-detail-h2">
                    <Icon name="building" size={18} />
                    <span>Thông tin doanh nghiệp</span>
                  </h2>

                  <div className="rj-pub-job-card-head">
                    <CompanyAvatar
                      name={detail.companyName}
                      logoUrl={detail.company?.logoUrl ?? detail.companyLogoUrl}
                      size="md"
                    />
                    <div>
                      <p className="rj-pub-req-skill-name" style={{ margin: 0 }}>
                        {detail.company?.name ?? detail.companyName}
                      </p>
                      {detail.company?.industry && (
                        <p className="rj-role-card-desc">{detail.company.industry}</p>
                      )}
                    </div>
                  </div>

                  {detail.company === null ? (
                    <p
                      className="rj-pub-detail-desc"
                      style={{ marginTop: '0.75rem', fontSize: '0.875rem' }}
                    >
                      Thông tin chi tiết doanh nghiệp chưa được cập nhật.
                    </p>
                  ) : (
                    <>
                      {detail.company.description && (
                        <p
                          className="rj-pub-detail-desc"
                          style={{ marginTop: '0.75rem', fontSize: '0.875rem' }}
                        >
                          {detail.company.description}
                        </p>
                      )}

                      <ul
                        className="rj-list-reset rj-stack-2 rj-role-card-desc"
                        style={{ marginTop: '0.75rem' }}
                      >
                        {detail.company.size && (
                          <li className="rj-row-start">
                            <Icon name="user" size={14} />
                            <span>Quy mô: {detail.company.size}</span>
                          </li>
                        )}
                        {(detail.company.address || detail.company.city) && (
                          <li className="rj-row-start">
                            <Icon name="map-pin" size={14} />
                            <span>
                              {[detail.company.address, detail.company.city]
                                .filter(Boolean)
                                .join(', ')}
                            </span>
                          </li>
                        )}
                        {companyWebsite && (
                          <li className="rj-row-start">
                            <Icon name="network" size={14} />
                            <a
                              href={companyWebsite}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rj-link"
                            >
                              <span>Trang web doanh nghiệp</span>
                            </a>
                          </li>
                        )}
                      </ul>
                    </>
                  )}
                </section>

                {detail.relatedJobs.length > 0 && (
                  <section
                    className="rj-surface-card rj-pub-rail-card"
                    aria-labelledby="pub-related-heading"
                  >
                    <h2 id="pub-related-heading" className="rj-pub-detail-h2">
                      <Icon name="briefcase" size={18} />
                      <span>Việc làm liên quan</span>
                    </h2>
                    <ul className="rj-list-reset rj-stack-sm">
                      {detail.relatedJobs.map((rel, idx) => (
                        <li key={rel.id} className={idx > 0 ? 'rj-divider-top' : undefined}>
                          <Link
                            to={`/jobs/${rel.id}`}
                            className="rj-pub-urgent-link"
                            onMouseEnter={() => preloadRouteForPath(`/jobs/${rel.id}`)}
                          >
                            <span className="rj-pub-urgent-title">{rel.title}</span>
                            <span className="rj-row-between rj-pub-urgent-meta">
                              <span>{rel.companyName}</span>
                              <SalaryChip salaryRange={rel.salaryRange} showIcon={false} />
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </aside>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
};

export default PublicJobDetailPage;
