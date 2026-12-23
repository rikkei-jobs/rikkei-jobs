import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { CompanyAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { SalaryChip } from '../../../shared/components/SalaryChip';
import { Select } from '../../../shared/components/Select';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { preloadRouteForPath } from '../../../shared/utils/routeLazy';
import { AuthContext } from '../../identity/context/authContextDef';
import { fetchPublicJobFacets, searchPublicJobs } from '../api/publicJobsApi';
import { PublicTopBar } from '../components/PublicTopBar';
import '../styles/publicJobs.css';
import type {
  PublicJobFacetsResponse,
  PublicJobSearchResponse,
  PublicJobSortOption,
} from '../types';

const PAGE_SIZE = 10;

const VALUE_LABELS: Readonly<Record<string, string>> = {
  INTERN: 'Thực tập sinh',
  FRESHER: 'Fresher',
  JUNIOR: 'Junior',
  MIDDLE: 'Middle',
  SENIOR: 'Senior',
  RECRUITMENT: 'Tuyển dụng',
  FULLTIME: 'Toàn thời gian',
  PARTTIME: 'Bán thời gian',
  INTERNSHIP: 'Thực tập',
};

const valueLabel = (value: string): string => VALUE_LABELS[value] ?? value;

const VALUE_FILTERS = [
  { param: 'position', facet: 'positions', title: 'Vị trí', all: 'Tất cả vị trí' },
  { param: 'level', facet: 'levels', title: 'Cấp độ', all: 'Tất cả cấp độ' },
  { param: 'type', facet: 'types', title: 'Loại việc', all: 'Tất cả loại việc' },
] as const;

function parseSort(raw: string | null, isCandidate: boolean): PublicJobSortOption {
  if (raw === 'deadline_asc') {
    return raw;
  }
  return raw === 'match' && isCandidate ? raw : 'newest';
}
const MAX_POSTGRES_INT32 = 2_147_483_647;
const PAGE_OVERFLOW_MESSAGE = 'Số trang yêu cầu vượt quá giới hạn hợp lệ.';

interface ParsedPageParam {
  readonly page: number;
  readonly isOverflow: boolean;
}

function parseSafePageParam(rawValue: string | null): ParsedPageParam {
  if (rawValue === null || rawValue.trim() === '') {
    return { page: 1, isOverflow: false };
  }
  const trimmed = rawValue.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { page: 1, isOverflow: false };
  }
  if (trimmed.length > 12) {
    return { page: 1, isOverflow: true };
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return { page: 1, isOverflow: parsed > Number.MAX_SAFE_INTEGER };
  }
  if ((parsed - 1) * PAGE_SIZE > MAX_POSTGRES_INT32) {
    return { page: parsed, isOverflow: true };
  }
  return { page: parsed, isOverflow: false };
}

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

function getErrorMessage(err: unknown, currentPage: number): string {
  if (err instanceof ApiError) {
    if (
      (err.status === 400 || err.code === 'VALIDATION_ERROR') &&
      (currentPage > 1 || /trang|page/i.test(err.message))
    ) {
      return PAGE_OVERFLOW_MESSAGE;
    }
    if (/internal\s+system\s+error|lỗi\s+hệ\s+thống\s+nội\s+bộ/i.test(err.message)) {
      return 'Không thể tải danh sách việc làm lúc này. Vui lòng thử lại hoặc quay về trang 1.';
    }
    return err.message;
  }
  if (err instanceof Error && err.message.trim()) {
    if (/internal\s+system\s+error|lỗi\s+hệ\s+thống\s+nội\s+bộ/i.test(err.message)) {
      return 'Không thể tải danh sách việc làm lúc này. Vui lòng thử lại hoặc quay về trang 1.';
    }
    return err.message;
  }
  return 'Không thể tải danh sách việc làm. Vui lòng thử lại.';
}

export const PublicJobsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const currentQuery = searchParams.get('q')?.trim() ?? '';
  const currentLocation = searchParams.get('location')?.trim() ?? '';
  const selectedSkills = useMemo(() => {
    const raw = searchParams
      .getAll('skill')
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set(raw));
  }, [searchParams]);
  const selectedSkillsKey = selectedSkills.join(',');

  const isCandidate = useContext(AuthContext)?.user?.role === 'CANDIDATE';
  const currentSort = parseSort(searchParams.get('sort'), isCandidate);
  const currentPosition = searchParams.get('position')?.trim() ?? '';
  const currentLevel = searchParams.get('level')?.trim() ?? '';
  const currentType = searchParams.get('type')?.trim() ?? '';
  const valueSelections = { position: currentPosition, level: currentLevel, type: currentType };

  const { page: currentPage, isOverflow: isPageOverflow } = useMemo(
    () => parseSafePageParam(searchParams.get('page')),
    [searchParams],
  );

  const [draftQuery, setDraftQuery] = useState(currentQuery);
  const [syncedQuery, setSyncedQuery] = useState(currentQuery);
  if (syncedQuery !== currentQuery) {
    setSyncedQuery(currentQuery);
    setDraftQuery(currentQuery);
  }

  const [facets, setFacets] = useState<PublicJobFacetsResponse | null>(null);
  const [searchData, setSearchData] = useState<PublicJobSearchResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const mobileFilterBtnRef = useRef<HTMLButtonElement>(null);
  const drawerPanelRef = useRef<HTMLDivElement>(null);
  const drawerCloseBtnRef = useRef<HTMLButtonElement>(null);

  useScrollLock(isDrawerOpen);

  useEffect(() => {
    const controller = new AbortController();
    fetchPublicJobFacets(controller.signal)
      .then((res) => setFacets(res))
      .catch(() => {
        /* Facets fallback safely to empty filters if unavailable */
      });
    return () => controller.abort();
  }, [reloadToken]);

  useEffect(() => {
    if (isPageOverflow) {
      return undefined;
    }

    const controller = new AbortController();
    let isActive = true;

    const loadJobs = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const res = await searchPublicJobs(
          {
            q: currentQuery || undefined,
            location: currentLocation || undefined,
            skillCode: selectedSkills.length > 0 ? selectedSkills : undefined,
            position: currentPosition || undefined,
            level: currentLevel || undefined,
            type: currentType || undefined,
            sort: currentSort,
            page: currentPage,
            size: PAGE_SIZE,
          },
          controller.signal,
          ...(isCandidate ? ([true] as const) : []),
        );
        if (isActive) {
          setSearchData(res);
        }
      } catch (err) {
        if (isActive && !(err instanceof DOMException && err.name === 'AbortError')) {
          setLoadError(getErrorMessage(err, currentPage));
        }
      } finally {
        if (isActive) {
          setIsLoading(false);
        }
      }
    };

    void loadJobs();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [
    currentQuery,
    currentLocation,
    selectedSkills,
    selectedSkillsKey,
    currentPosition,
    currentLevel,
    currentType,
    isCandidate,
    currentSort,
    currentPage,
    isPageOverflow,
    reloadToken,
  ]);

  useEffect(() => {
    if (!isDrawerOpen) {
      return undefined;
    }
    drawerCloseBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsDrawerOpen(false);
        mobileFilterBtnRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab' || !drawerPanelRef.current) {
        return;
      }
      const focusable = drawerPanelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) {
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDrawerOpen]);

  const updateParams = useCallback(
    (mutator: (next: URLSearchParams) => void) => {
      const next = new URLSearchParams(searchParams);
      mutator(next);
      setSearchParams(next);
    },
    [searchParams, setSearchParams],
  );

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    updateParams((next) => {
      const trimmed = draftQuery.trim();
      if (trimmed) {
        next.set('q', trimmed);
      } else {
        next.delete('q');
      }
      next.delete('page');
    });
  };

  const handleLocationChange = (locationValue: string) => {
    updateParams((next) => {
      if (locationValue) {
        next.set('location', locationValue);
      } else {
        next.delete('location');
      }
      next.delete('page');
    });
  };

  const handleToggleSkill = (skillCode: string) => {
    updateParams((next) => {
      const existing = next.getAll('skill');
      const exists = existing.includes(skillCode);
      next.delete('skill');
      const updated = exists
        ? existing.filter((code) => code !== skillCode)
        : [...existing, skillCode];
      updated.forEach((code) => next.append('skill', code));
      next.delete('page');
    });
  };

  const handleSortChange = (sortValue: PublicJobSortOption) => {
    updateParams((next) => {
      if (sortValue === 'newest') {
        next.delete('sort');
      } else {
        next.set('sort', sortValue);
      }
      next.delete('page');
    });
  };

  const handleClearFilters = () => {
    setDraftQuery('');
    updateParams((next) => {
      next.delete('q');
      next.delete('location');
      next.delete('skill');
      next.delete('position');
      next.delete('level');
      next.delete('type');
      next.delete('page');
    });
  };

  const handleValueChange = (param: string, value: string) => {
    updateParams((next) => {
      if (value) {
        next.set(param, value);
      } else {
        next.delete(param);
      }
      next.delete('page');
    });
  };

  const hasActiveFilters =
    Boolean(currentQuery) ||
    Boolean(currentLocation) ||
    Boolean(currentPosition) ||
    Boolean(currentLevel) ||
    Boolean(currentType) ||
    selectedSkills.length > 0;

  const skillNameMap = useMemo(() => {
    const map = new Map<string, string>();
    (facets?.skills ?? []).forEach((s) => map.set(s.skillCode, s.skillName));
    return map;
  }, [facets]);

  const renderFilterSections = (idPrefix: string) => (
    <>
      <div className="rj-stack-2">
        <h2 className="rj-pub-filter-title">Địa điểm</h2>
        <div className="rj-stack-xs" role="radiogroup" aria-label="Lọc theo địa điểm">
          <label className="rj-pub-filter-option" htmlFor={`${idPrefix}-loc-all`}>
            <span className="rj-pub-filter-label">
              <input
                id={`${idPrefix}-loc-all`}
                type="radio"
                name={`${idPrefix}-location`}
                className="rj-pub-filter-checkbox"
                checked={!currentLocation}
                onChange={() => handleLocationChange('')}
              />
              <span>Tất cả địa điểm</span>
            </span>
            {facets && <span className="rj-pub-filter-count">{facets.totalOpenJobs}</span>}
          </label>
          {(facets?.locations ?? []).map((loc, index) => (
            <label
              key={loc.location}
              className="rj-pub-filter-option"
              htmlFor={`${idPrefix}-loc-${index}`}
            >
              <span className="rj-pub-filter-label">
                <input
                  id={`${idPrefix}-loc-${index}`}
                  type="radio"
                  name={`${idPrefix}-location`}
                  className="rj-pub-filter-checkbox"
                  checked={currentLocation === loc.location}
                  onChange={() => handleLocationChange(loc.location)}
                />
                <span>{loc.location}</span>
              </span>
              <span className="rj-pub-filter-count">{loc.jobCount}</span>
            </label>
          ))}
        </div>
      </div>

      {VALUE_FILTERS.map(({ param, facet, title, all }) => {
        const selected = valueSelections[param];
        const options = (facets?.[facet] ?? []).map((item) => item.value);
        // A value taken from the URL stays selected even when no open job carries it.
        if (selected && !options.includes(selected)) {
          options.push(selected);
        }
        return (
          <Select
            key={param}
            id={`${idPrefix}-${param}`}
            label={title}
            value={selected}
            onChange={(event) => handleValueChange(param, event.target.value)}
          >
            <option value="">{all}</option>
            {options.map((value) => (
              <option key={value} value={value}>
                {valueLabel(value)}
              </option>
            ))}
          </Select>
        );
      })}

      <div className="rj-stack-2">
        <h2 className="rj-pub-filter-title">Kỹ năng yêu cầu</h2>
        {(facets?.skills ?? []).length === 0 ? (
          <p className="rj-pub-filter-count">Chưa có dữ liệu lọc kỹ năng.</p>
        ) : (
          <div className="rj-stack-xs">
            {(facets?.skills ?? []).map((skill) => {
              const checked = selectedSkills.includes(skill.skillCode);
              return (
                <label
                  key={skill.skillCode}
                  className="rj-pub-filter-option"
                  htmlFor={`${idPrefix}-skill-${skill.skillCode}`}
                >
                  <span className="rj-pub-filter-label">
                    <input
                      id={`${idPrefix}-skill-${skill.skillCode}`}
                      type="checkbox"
                      className="rj-pub-filter-checkbox"
                      checked={checked}
                      onChange={() => handleToggleSkill(skill.skillCode)}
                    />
                    <span>{skill.skillName}</span>
                  </span>
                  <span className="rj-pub-filter-count">{skill.jobCount}</span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {hasActiveFilters && (
        <button
          type="button"
          className="rj-btn rj-btn-secondary rj-btn-sm"
          onClick={handleClearFilters}
        >
          <Icon name="x" size={16} />
          <span>Xóa bộ lọc</span>
        </button>
      )}
    </>
  );

  const effectiveIsLoading = isPageOverflow ? false : isLoading;
  const effectiveLoadError = isPageOverflow ? PAGE_OVERFLOW_MESSAGE : loadError;
  const effectiveSearchData = isPageOverflow ? null : searchData;

  const items = effectiveSearchData?.items ?? [];
  const totalItems = effectiveSearchData?.totalItems ?? 0;
  const totalPages = effectiveSearchData?.totalPages ?? 0;
  const isPageOutOfRange = totalPages > 0 && currentPage > totalPages;

  return (
    <div className="rj-pub-shell">
      <PublicTopBar />

      <section className="rj-pub-search-strip" aria-label="Tìm kiếm việc làm">
        <div className="rj-pub-hero-inner rj-stack-sm">
          <h1 className="rj-page-title" style={{ margin: 0 }}>
            Danh sách việc làm
          </h1>
          <form className="rj-pub-search-pill" onSubmit={handleSearchSubmit} role="search">
            <div className="rj-pub-search-field">
              <Icon name="search" size={18} className="rj-pub-search-field-icon" />
              <label className="rj-sr-only" htmlFor="pub-jobs-search">
                Tìm kiếm theo vị trí hoặc tên doanh nghiệp
              </label>
              <input
                id="pub-jobs-search"
                type="search"
                className="rj-pub-search-input"
                placeholder="Tìm vị trí, công ty..."
                value={draftQuery}
                onChange={(e) => setDraftQuery(e.target.value)}
              />
            </div>

            <div className="rj-pub-location-field">
              <Icon name="map-pin" size={18} className="rj-pub-search-field-icon" />
              <label className="rj-sr-only" htmlFor="pub-jobs-location">
                Chọn địa điểm
              </label>
              <select
                id="pub-jobs-location"
                className="rj-pub-native-select"
                value={currentLocation}
                onChange={(e) => handleLocationChange(e.target.value)}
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
              <span>Tìm kiếm</span>
            </button>
          </form>
        </div>
      </section>

      <main className="rj-flex-1">
        <div className="rj-pub-container">
          <div className="rj-pub-browse-grid">
            <aside className="rj-surface-card rj-pub-filter-sidebar" aria-label="Bộ lọc việc làm">
              {renderFilterSections('sidebar')}
            </aside>

            <div className="rj-stack-md">
              <div className="rj-row-between">
                <p className="rj-pub-results-count">
                  {effectiveIsLoading
                    ? 'Đang tìm việc làm phù hợp...'
                    : effectiveLoadError
                      ? 'Không thể tải kết quả tìm kiếm'
                      : isPageOutOfRange
                        ? `${totalItems} vị trí đang mở — trang ${currentPage} vượt quá ${totalPages} trang`
                        : items.length === 0
                          ? 'Hiển thị 0 vị trí đang mở'
                          : `Hiển thị ${totalItems} vị trí đang mở`}
                </p>

                <div className="rj-row">
                  <button
                    ref={mobileFilterBtnRef}
                    type="button"
                    aria-label="Bộ lọc"
                    className="rj-btn rj-btn-secondary rj-btn-sm rj-pub-mobile-filter-btn"
                    onClick={() => setIsDrawerOpen(true)}
                  >
                    <Icon name="sliders" size={16} />
                    <span>Bộ lọc</span>
                  </button>

                  <div>
                    <label className="rj-sr-only" htmlFor="pub-jobs-sort">
                      Sắp xếp danh sách việc làm
                    </label>
                    <select
                      id="pub-jobs-sort"
                      className="rj-pub-sort-select"
                      aria-label="Sắp xếp theo"
                      value={currentSort}
                      onChange={(e) => handleSortChange(parseSort(e.target.value, isCandidate))}
                    >
                      <option value="newest">Mới nhất</option>
                      {isCandidate && <option value="match">Phù hợp nhất</option>}
                      <option value="deadline_asc">Hạn nộp gần nhất</option>
                    </select>
                  </div>
                </div>
              </div>

              {hasActiveFilters && (
                <div className="rj-row" aria-label="Bộ lọc đang áp dụng">
                  {currentQuery && (
                    <button
                      type="button"
                      className="rj-badge rj-badge-brand rj-pub-active-chip"
                      onClick={() => {
                        setDraftQuery('');
                        updateParams((next) => {
                          next.delete('q');
                          next.delete('page');
                        });
                      }}
                    >
                      <span>Từ khóa: {currentQuery}</span>
                      <Icon name="x" size={14} />
                    </button>
                  )}

                  {currentLocation && (
                    <button
                      type="button"
                      className="rj-badge rj-badge-brand rj-pub-active-chip"
                      onClick={() => handleLocationChange('')}
                    >
                      <span>Địa điểm: {currentLocation}</span>
                      <Icon name="x" size={14} />
                    </button>
                  )}

                  {VALUE_FILTERS.map(({ param, title }) => {
                    const selected = valueSelections[param];
                    return selected ? (
                      <button
                        key={param}
                        type="button"
                        className="rj-badge rj-badge-brand rj-pub-active-chip"
                        onClick={() => handleValueChange(param, '')}
                      >
                        <span>
                          {title}: {valueLabel(selected)}
                        </span>
                        <Icon name="x" size={14} />
                      </button>
                    ) : null;
                  })}

                  {selectedSkills.map((code) => (
                    <button
                      key={code}
                      type="button"
                      className="rj-badge rj-badge-brand rj-pub-active-chip"
                      onClick={() => handleToggleSkill(code)}
                    >
                      <span>{skillNameMap.get(code) ?? code}</span>
                      <Icon name="x" size={14} />
                    </button>
                  ))}
                </div>
              )}

              {effectiveIsLoading ? (
                <ListSkeleton variant="card" count={5} label="Đang tải danh sách việc làm..." />
              ) : effectiveLoadError ? (
                <ErrorState
                  title="Không thể tải danh sách việc làm"
                  message={effectiveLoadError}
                  retryLabel={
                    isPageOverflow ||
                    (currentPage > 1 && effectiveLoadError === PAGE_OVERFLOW_MESSAGE)
                      ? 'Về trang 1'
                      : 'Thử lại'
                  }
                  onRetry={() => {
                    if (
                      isPageOverflow ||
                      (currentPage > 1 && effectiveLoadError === PAGE_OVERFLOW_MESSAGE)
                    ) {
                      updateParams((next) => {
                        next.delete('page');
                      });
                    } else {
                      setReloadToken((prev) => prev + 1);
                    }
                  }}
                />
              ) : items.length === 0 ? (
                <EmptyState
                  title="Không tìm thấy việc làm phù hợp"
                  description={
                    isPageOutOfRange
                      ? `Trang ${currentPage} vượt quá tổng số ${totalPages} trang kết quả hiện có.`
                      : hasActiveFilters
                        ? 'Hãy thử bỏ bớt điều kiện lọc hoặc đổi từ khóa tìm kiếm.'
                        : 'Hiện chưa có vị trí tuyển dụng nào đang mở.'
                  }
                  icon="briefcase"
                  action={
                    isPageOutOfRange && hasActiveFilters ? (
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          justifyContent: 'center',
                          gap: 'var(--rj-primitive-space-2)',
                        }}
                      >
                        <button
                          type="button"
                          className="rj-btn rj-btn-primary rj-btn-sm"
                          onClick={() => {
                            updateParams((next) => {
                              next.delete('page');
                            });
                          }}
                        >
                          <span>Về trang 1</span>
                        </button>
                        <button
                          type="button"
                          className="rj-btn rj-btn-secondary rj-btn-sm"
                          onClick={handleClearFilters}
                        >
                          <span>Xóa bộ lọc</span>
                        </button>
                      </div>
                    ) : isPageOutOfRange ? (
                      <button
                        type="button"
                        className="rj-btn rj-btn-primary rj-btn-sm"
                        onClick={() => {
                          updateParams((next) => {
                            next.delete('page');
                          });
                        }}
                      >
                        <span>Về trang 1</span>
                      </button>
                    ) : hasActiveFilters ? (
                      <button
                        type="button"
                        className="rj-btn rj-btn-secondary rj-btn-sm"
                        onClick={handleClearFilters}
                      >
                        <span>Xóa bộ lọc</span>
                      </button>
                    ) : undefined
                  }
                />
              ) : (
                <>
                  <div className="rj-stack-md">
                    {items.map((job) => (
                      <article key={job.id} className="rj-surface-card rj-pub-job-row">
                        <CompanyAvatar
                          name={job.companyName}
                          logoUrl={job.companyLogoUrl}
                          size="lg"
                        />

                        <div className="rj-stack-2">
                          <div>
                            <Link
                              to={`/jobs/${job.id}`}
                              className="rj-pub-job-title-link"
                              onMouseEnter={() => preloadRouteForPath(`/jobs/${job.id}`)}
                            >
                              {job.title}
                            </Link>
                            <p className="rj-role-card-desc">{job.companyName}</p>
                          </div>

                          <div className="rj-pub-job-meta">
                            {job.location && (
                              <span className="rj-pub-job-meta-item">
                                <Icon name="map-pin" size={14} />
                                <span>{job.location}</span>
                              </span>
                            )}
                            <span className="rj-pub-job-meta-item rj-tabular-nums">
                              <Icon name="calendar" size={14} />
                              <span>Hạn nộp: {formatDeadline(job.deadline)}</span>
                            </span>
                            {typeof job.matchScore === 'number' && (
                              <span className="rj-badge rj-badge-success rj-tabular-nums">
                                Khớp {job.matchScore}%
                              </span>
                            )}
                          </div>

                          {job.requiredSkills.length > 0 && (
                            <div className="rj-row">
                              {job.requiredSkills.slice(0, 5).map((skill) => (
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

                        <div className="rj-pub-job-row-actions">
                          <SalaryChip salaryRange={job.salaryRange} />
                          <Link
                            to={`/jobs/${job.id}`}
                            className="rj-btn rj-btn-primary rj-btn-sm"
                            onMouseEnter={() => preloadRouteForPath(`/jobs/${job.id}`)}
                          >
                            <span>Xem chi tiết</span>
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>

                  <Pagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalItems={totalItems}
                    onPageChange={(nextPage) => {
                      updateParams((next) => {
                        const safePage = Math.max(1, Math.floor(nextPage));
                        if (safePage === 1) {
                          next.delete('page');
                        } else {
                          next.set('page', String(safePage));
                        }
                      });
                    }}
                  />
                </>
              )}
            </div>
          </div>
        </div>
      </main>

      {isDrawerOpen &&
        createPortal(
          <div
            className="rj-drawer-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsDrawerOpen(false);
                mobileFilterBtnRef.current?.focus();
              }
            }}
          >
            <div
              ref={drawerPanelRef}
              className="rj-drawer rj-pub-drawer-panel"
              role="dialog"
              aria-modal="true"
              aria-labelledby="pub-filter-drawer-title"
            >
              <div className="rj-row-between rj-pub-drawer-head">
                <h2 id="pub-filter-drawer-title" className="rj-pub-section-title">
                  Bộ lọc việc làm
                </h2>
                <button
                  ref={drawerCloseBtnRef}
                  type="button"
                  className="rj-btn rj-btn-secondary rj-btn-sm"
                  aria-label="Đóng bộ lọc"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    mobileFilterBtnRef.current?.focus();
                  }}
                >
                  <Icon name="x" size={16} />
                </button>
              </div>

              <div className="rj-pub-drawer-body">{renderFilterSections('drawer')}</div>

              <div className="rj-pub-drawer-foot">
                <button
                  type="button"
                  className="rj-btn rj-btn-primary"
                  style={{ width: '100%' }}
                  onClick={() => {
                    setIsDrawerOpen(false);
                    mobileFilterBtnRef.current?.focus();
                  }}
                >
                  <span>Áp dụng bộ lọc</span>
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};

export default PublicJobsPage;
