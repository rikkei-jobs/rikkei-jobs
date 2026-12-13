import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { fetchBackendHealth, type BackendHealthStatus } from '../../../shared/api/health';
import { CompanyAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { HealthBadge } from '../../../shared/components/HealthBadge';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { SalaryChip } from '../../../shared/components/SalaryChip';
import { preloadRouteForPath } from '../../../shared/utils/routeLazy';
import { fetchPublicJobFacets, searchPublicJobs } from '../api/publicJobsApi';
import { PublicTopBar } from '../components/PublicTopBar';
import '../styles/publicJobs.css';
import type { PublicJobFacetsResponse, PublicJobSummary } from '../types';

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

function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    return err.message;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return 'Không thể tải dữ liệu việc làm lúc này. Vui lòng thử lại.';
}

export const PublicHomePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('');

  const [newestJobs, setNewestJobs] = useState<PublicJobSummary[]>([]);
  const [urgentJobs, setUrgentJobs] = useState<PublicJobSummary[]>([]);
  const [facets, setFacets] = useState<PublicJobFacetsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [healthStatus, setHealthStatus] = useState<BackendHealthStatus>('CONNECTING...');
  const [healthDetails, setHealthDetails] = useState<string>('Chưa kiểm tra kết nối');
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let isActive = true;

    const loadHomeData = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [newestRes, urgentRes, facetsRes] = await Promise.allSettled([
          searchPublicJobs({ sort: 'newest', page: 1, size: 6 }, controller.signal),
          searchPublicJobs({ sort: 'deadline_asc', page: 1, size: 5 }, controller.signal),
          fetchPublicJobFacets(controller.signal),
        ]);

        if (!isActive) {
          return;
        }

        if (newestRes.status === 'fulfilled') {
          setNewestJobs(newestRes.value.items);
        } else {
          setLoadError(getErrorMessage(newestRes.reason));
        }

        if (urgentRes.status === 'fulfilled') {
          setUrgentJobs(urgentRes.value.items);
        } else {
          setUrgentJobs([]);
        }

        if (facetsRes.status === 'fulfilled') {
          setFacets(facetsRes.value);
        } else {
          setFacets(null);
        }
      } catch (err) {
        if (isActive) {
          setLoadError(getErrorMessage(err));
        }
      } finally {
        if (isActive) {
          setIsLoading(false);
        }
      }
    };

    void loadHomeData();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [reloadToken]);

  const checkHealth = useCallback(async () => {
    setIsCheckingHealth(true);
    setHealthStatus('CONNECTING...');
    setHealthDetails('Đang kiểm tra kết nối...');
    try {
      const result = await fetchBackendHealth();
      setHealthStatus(result.status);
      setHealthDetails(result.details ?? 'Backend đang hoạt động bình thường');
    } catch {
      setHealthStatus('DOWN');
      setHealthDetails('Không thể kiểm tra trạng thái hệ thống.');
    } finally {
      setIsCheckingHealth(false);
    }
  }, []);

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const params = new URLSearchParams();
    const trimmed = searchQuery.trim();
    if (trimmed) {
      params.set('q', trimmed);
    }
    if (selectedLocation) {
      params.set('location', selectedLocation);
    }
    const qs = params.toString();
    preloadRouteForPath('/jobs');
    navigate(qs ? `/jobs?${qs}` : '/jobs');
  };

  return (
    <div className="rj-pub-shell">
      <PublicTopBar />

      <main className="rj-flex-1">
        <section className="rj-pub-hero" aria-labelledby="pub-home-hero-title">
          <div className="rj-pub-hero-inner">
            <span className="rj-pub-hero-eyebrow">
              <Icon name="briefcase" size={14} />
              <span>Cổng tuyển dụng dành cho học viên &amp; ứng viên IT</span>
            </span>

            <h1 id="pub-home-hero-title" className="rj-pub-hero-title">
              Tìm việc làm IT phù hợp với năng lực của bạn
            </h1>
            <p className="rj-pub-hero-chips">
              Tra cứu vị trí đang mở tuyển, minh bạch kỹ năng yêu cầu và hạn nộp hồ sơ trước khi
              đăng nhập ứng tuyển.
            </p>

            <form className="rj-pub-search-pill" onSubmit={handleSearchSubmit} role="search">
              <div className="rj-pub-search-field">
                <Icon name="search" size={18} className="rj-pub-search-field-icon" />
                <label className="rj-sr-only" htmlFor="pub-home-search">
                  Tìm kiếm theo vị trí hoặc tên doanh nghiệp
                </label>
                <input
                  id="pub-home-search"
                  type="search"
                  className="rj-pub-search-input"
                  placeholder="Tìm vị trí, công ty..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="rj-pub-location-field">
                <Icon name="map-pin" size={18} className="rj-pub-search-field-icon" />
                <label className="rj-sr-only" htmlFor="pub-home-location">
                  Địa điểm làm việc
                </label>
                <select
                  id="pub-home-location"
                  className="rj-pub-native-select"
                  value={selectedLocation}
                  onChange={(e) => setSelectedLocation(e.target.value)}
                >
                  <option value="">Tất cả địa điểm</option>
                  {(facets?.locations ?? []).map((loc) => (
                    <option key={loc.location} value={loc.location}>
                      {loc.location} ({loc.jobCount})
                    </option>
                  ))}
                </select>
              </div>

              <button type="submit" className="rj-btn rj-btn-primary rj-pub-search-submit">
                <Icon name="search" size={16} />
                <span>Tìm việc làm</span>
              </button>
            </form>

            {facets && facets.skills.length > 0 && (
              <div className="rj-pub-hero-chips" aria-label="Kỹ năng đang tuyển dụng">
                <span>Kỹ năng phổ biến:</span>
                {facets.skills.slice(0, 6).map((skill) => (
                  <Link
                    key={skill.skillCode}
                    to={`/jobs?skill=${encodeURIComponent(skill.skillCode)}`}
                    className="rj-pub-hero-chip"
                    onMouseEnter={() => preloadRouteForPath('/jobs')}
                  >
                    <span>{skill.skillName}</span>
                    <span className="rj-tabular-nums">({skill.jobCount})</span>
                  </Link>
                ))}
              </div>
            )}

            {facets && (
              <div className="rj-pub-hero-stats">
                <div className="rj-pub-hero-stat">
                  <span className="rj-pub-hero-stat-value">{facets.totalOpenJobs}</span>
                  <span className="rj-pub-hero-stat-label">vị trí đang mở</span>
                </div>
                <div className="rj-pub-hero-stat">
                  <span className="rj-pub-hero-stat-value">{facets.closingSoonCount}</span>
                  <span className="rj-pub-hero-stat-label">vị trí hết hạn trong 7 ngày</span>
                </div>
              </div>
            )}
          </div>
        </section>

        <div className="rj-pub-container">
          <div className="rj-pub-home-grid">
            <section aria-labelledby="pub-newest-heading">
              <div className="rj-pub-section-head">
                <h2 id="pub-newest-heading" className="rj-pub-section-title">
                  <Icon name="sparkles" size={20} />
                  <span>Việc làm mới nhất</span>
                </h2>
                <Link
                  to="/jobs"
                  className="rj-btn rj-btn-quiet rj-btn-sm"
                  onMouseEnter={() => preloadRouteForPath('/jobs')}
                >
                  <span>Xem tất cả</span>
                  <Icon name="arrow-right" size={16} />
                </Link>
              </div>

              {isLoading ? (
                <ListSkeleton
                  variant="card"
                  count={4}
                  label="Đang tải danh sách việc làm mới nhất..."
                />
              ) : loadError ? (
                <ErrorState
                  title="Không thể tải việc làm"
                  headingLevel={3}
                  message={loadError}
                  onRetry={() => setReloadToken((prev) => prev + 1)}
                />
              ) : newestJobs.length === 0 ? (
                <EmptyState
                  title="Hiện chưa có tin tuyển dụng đang mở"
                  headingLevel={3}
                  description="Bạn có thể thử xem lại bộ lọc hoặc quay lại sau."
                  icon="briefcase"
                />
              ) : (
                <div className="rj-pub-newest-grid">
                  {newestJobs.map((job) => (
                    <article key={job.id} className="rj-surface-card rj-pub-job-card">
                      <div>
                        <div className="rj-pub-job-card-head">
                          <CompanyAvatar
                            name={job.companyName}
                            logoUrl={job.companyLogoUrl}
                            size="md"
                          />
                          <div className="rj-flex-1">
                            <Link
                              to={`/jobs/${job.id}`}
                              className="rj-pub-job-title-link"
                              onMouseEnter={() => preloadRouteForPath(`/jobs/${job.id}`)}
                            >
                              {job.title}
                            </Link>
                            <p className="rj-role-card-desc">{job.companyName}</p>
                          </div>
                        </div>

                        <div className="rj-pub-job-meta" style={{ marginTop: '0.75rem' }}>
                          {job.location && (
                            <span className="rj-pub-job-meta-item">
                              <Icon name="map-pin" size={14} />
                              <span>{job.location}</span>
                            </span>
                          )}
                          <span className="rj-pub-job-meta-item rj-tabular-nums">
                            <Icon name="calendar" size={14} />
                            <span>Hạn: {formatDeadline(job.deadline)}</span>
                          </span>
                        </div>

                        {job.requiredSkills.length > 0 && (
                          <div className="rj-row" style={{ marginTop: '0.75rem' }}>
                            {job.requiredSkills.slice(0, 3).map((skill) => (
                              <span
                                key={skill.skillCode}
                                className={`rj-badge ${skill.mandatory ? 'rj-badge-brand' : 'rj-badge-neutral'}`}
                              >
                                {skill.skillName}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="rj-row-between rj-divider-top">
                        <SalaryChip salaryRange={job.salaryRange} />
                        <Link
                          to={`/jobs/${job.id}`}
                          className="rj-btn rj-btn-secondary rj-btn-sm"
                          onMouseEnter={() => preloadRouteForPath(`/jobs/${job.id}`)}
                        >
                          <span>Xem chi tiết</span>
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <aside className="rj-stack-md" aria-label="Thông tin bổ sung và cổng học viên">
              <section
                className="rj-surface-card rj-pub-rail-card"
                aria-labelledby="pub-urgent-heading"
              >
                <div className="rj-pub-section-head">
                  <h2 id="pub-urgent-heading" className="rj-pub-section-title">
                    <Icon name="clock" size={18} />
                    <span>Hạn nộp gần nhất</span>
                  </h2>
                  <Link to="/jobs?sort=deadline_asc" className="rj-btn rj-btn-quiet rj-btn-sm">
                    <span>Tất cả</span>
                  </Link>
                </div>

                {isLoading ? (
                  <ListSkeleton
                    variant="card"
                    count={2}
                    label="Đang tải việc làm có hạn nộp gần nhất..."
                  />
                ) : urgentJobs.length === 0 ? (
                  <EmptyState
                    compact
                    headingLevel={3}
                    title="Chưa có vị trí có hạn nộp"
                    description="Danh sách sẽ cập nhật khi có tin tuyển dụng đang mở."
                    icon="clock"
                  />
                ) : (
                  <ul className="rj-list-reset rj-stack-sm">
                    {urgentJobs.map((job, idx) => (
                      <li key={job.id} className={idx > 0 ? 'rj-divider-top' : undefined}>
                        <Link
                          to={`/jobs/${job.id}`}
                          className="rj-pub-urgent-link"
                          onMouseEnter={() => preloadRouteForPath(`/jobs/${job.id}`)}
                        >
                          <span className="rj-pub-urgent-title">{job.title}</span>
                          <span className="rj-row-between rj-pub-urgent-meta">
                            <span>{job.companyName}</span>
                            <span className="rj-tabular-nums">
                              Hạn: {formatDeadline(job.deadline)}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rj-pub-portal-cta" aria-labelledby="pub-portal-cta-heading">
                <h2 id="pub-portal-cta-heading" className="rj-pub-portal-cta-title">
                  Cổng học viên Rikkei
                </h2>
                <p className="rj-pub-portal-cta-desc">
                  Đăng nhập tài khoản học viên để xem hồ sơ năng lực đã xác thực, phân tích độ phù
                  hợp với JD và nộp hồ sơ trực tuyến.
                </p>
                <Link
                  to="/login"
                  className="rj-btn rj-btn-primary"
                  onMouseEnter={() => preloadRouteForPath('/login')}
                >
                  <span>Đăng nhập cổng học viên</span>
                  <Icon name="arrow-right" size={16} />
                </Link>
              </section>
            </aside>
          </div>

          {import.meta.env.DEV && (
            <details
              className="rj-dev-tools"
              onToggle={(e) => {
                if (e.currentTarget.open && healthStatus === 'CONNECTING...') {
                  void checkHealth();
                }
              }}
            >
              <summary className="rj-dev-tools-summary">
                <span>Trạng thái kết nối dịch vụ (chỉ môi trường phát triển)</span>
              </summary>
              <div className="rj-dev-tools-body">
                <HealthBadge
                  status={healthStatus}
                  details={healthDetails}
                  onRefresh={() => void checkHealth()}
                  isLoading={isCheckingHealth}
                />
              </div>
            </details>
          )}
        </div>
      </main>
    </div>
  );
};

export default PublicHomePage;
