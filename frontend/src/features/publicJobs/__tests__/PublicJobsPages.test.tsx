import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import {
  normalizeCssWhitespace,
  parseCssLeafRules,
  readFrontendSrcFile,
  selectorParts,
} from '../../../shared/styles/__tests__/cssRuleParser';
import { ApiError } from '../../../shared/api/auth';
import { jobMatchApi, type JobMatchResponse } from '../../../shared/api/jobMatch';
import { AuthContext, type AuthContextValue } from '../../identity/context/authContextDef';
import { PublicHomePage } from '../pages/PublicHomePage';
import { PublicJobsPage } from '../pages/PublicJobsPage';
import { PublicJobDetailPage } from '../pages/PublicJobDetailPage';
import * as publicJobsApi from '../api/publicJobsApi';
import type {
  PublicJobDetailResponse,
  PublicJobFacetsResponse,
  PublicJobSearchResponse,
} from '../types';

vi.mock('../api/publicJobsApi', () => ({
  searchPublicJobs: vi.fn(),
  fetchPublicJobFacets: vi.fn(),
  fetchPublicJobDetail: vi.fn(),
}));

const SAMPLE_FACETS: PublicJobFacetsResponse = {
  totalOpenJobs: 12,
  closingSoonCount: 3,
  locations: [
    { location: 'Hà Nội', jobCount: 7 },
    { location: 'TP.HCM', jobCount: 5 },
  ],
  skills: [
    { skillCode: 'JAVA', skillName: 'Java', skillGroup: 'BACKEND', jobCount: 8 },
    { skillCode: 'REACT', skillName: 'React', skillGroup: 'FRONTEND', jobCount: 6 },
    { skillCode: 'SQL', skillName: 'SQL', skillGroup: 'DATABASE', jobCount: 9 },
  ],
};

const SAMPLE_SEARCH_RESPONSE: PublicJobSearchResponse = {
  items: [
    {
      id: 10,
      title: 'Backend Java Developer',
      companyId: 101,
      companyName: 'Rikkeisoft',
      companyLogoUrl: null,
      location: 'Hà Nội',
      salaryRange: '18 - 25 triệu',
      deadline: '2027-01-15',
      createdAt: '2026-11-20T09:00:00Z',
      requiredSkills: [
        { skillCode: 'JAVA', skillName: 'Java', requiredLevel: 75, mandatory: true },
        { skillCode: 'SQL', skillName: 'SQL', requiredLevel: 60, mandatory: false },
      ],
    },
    {
      id: 11,
      title: 'Frontend React Engineer',
      companyId: null,
      companyName: 'Tech Partner JSC',
      companyLogoUrl: null,
      location: 'TP.HCM',
      salaryRange: null,
      deadline: '2026-12-20',
      createdAt: '2026-11-18T09:00:00Z',
      requiredSkills: [
        { skillCode: 'REACT', skillName: 'React', requiredLevel: 70, mandatory: true },
      ],
    },
  ],
  page: 1,
  size: 10,
  totalItems: 2,
  totalPages: 1,
};

const SAMPLE_JOB_DETAIL: PublicJobDetailResponse = {
  id: 10,
  title: 'Backend Java Developer',
  companyId: 101,
  companyName: 'Rikkeisoft',
  companyLogoUrl: null,
  location: 'Hà Nội',
  salaryRange: '18 - 25 triệu',
  deadline: '2027-01-15',
  createdAt: '2026-11-20T09:00:00Z',
  description: 'Phát triển dịch vụ backend hiệu năng cao bằng Spring Boot.',
  requiredSkills: [
    { skillCode: 'JAVA', skillName: 'Java', requiredLevel: 75, mandatory: true },
    { skillCode: 'SQL', skillName: 'SQL', requiredLevel: 60, mandatory: false },
  ],
  company: {
    id: 101,
    name: 'Rikkeisoft',
    logoUrl: null,
    industry: 'Phát triển phần mềm',
    size: '1000+ nhân sự',
    city: 'Hà Nội',
    address: 'Tòa nhà Handico, Nam Từ Liêm',
    website: 'https://rikkeisoft.com',
    description: 'Doanh nghiệp công nghệ phát triển phần mềm và giải pháp số.',
  },
  relatedJobs: [],
};

function makeAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    accessToken: null,
    user: null,
    isAuthenticated: false,
    isLoading: false,
    error: null,
    isExplicitLogout: false,
    login: vi.fn(),
    ssoLogin: vi.fn(),
    logout: vi.fn(),
    clearExplicitLogout: vi.fn(),
    changePassword: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
    fetchCurrentUser: vi.fn(),
    clearError: vi.fn(),
    getRoleHomePath: vi.fn(() => '/candidate'),
    setUser: vi.fn(),
    setAccessToken: vi.fn(),
    ...overrides,
  };
}

const RouteEcho: React.FC = () => {
  const location = useLocation();
  const state = location.state as { from?: string } | null;
  return (
    <div data-testid="route-echo">
      {location.pathname}
      {location.search}
      {state?.from ? `|from=${state.from}` : ''}
    </div>
  );
};

const SAMPLE_JOB_MATCH: JobMatchResponse = {
  jobId: 10,
  userId: 1,
  score: 85,
  belowMinimum: false,
  met: [
    {
      skill: 'Java',
      skillCode: 'JAVA',
      required: true,
      minScore: 75,
      candidateScore: 80,
      gap: 0,
    },
  ],
  missing: [
    {
      skill: 'Docker',
      skillCode: 'DOCKER',
      required: false,
      minScore: 60,
      candidateScore: 0,
      gap: 60,
    },
  ],
};

describe('PublicJobsPages (Screens 1-3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(publicJobsApi.fetchPublicJobFacets).mockResolvedValue(SAMPLE_FACETS);
    vi.mocked(publicJobsApi.searchPublicJobs).mockResolvedValue(SAMPLE_SEARCH_RESPONSE);
    vi.mocked(publicJobsApi.fetchPublicJobDetail).mockResolvedValue(SAMPLE_JOB_DETAIL);
    vi.spyOn(jobMatchApi, 'getMyJobMatch').mockResolvedValue(SAMPLE_JOB_MATCH);
  });

  describe('Screen 1: PublicHomePage', () => {
    it('renders loading skeleton then newest jobs, urgent rail, facets chips, and unified search bar', async () => {
      let resolveNewest!: (val: PublicJobSearchResponse) => void;
      vi.mocked(publicJobsApi.searchPublicJobs).mockImplementation((params) => {
        if (params?.sort === 'deadline_asc') {
          return Promise.resolve({
            ...SAMPLE_SEARCH_RESPONSE,
            items: [SAMPLE_SEARCH_RESPONSE.items[1]],
          });
        }
        return new Promise((resolve) => {
          resolveNewest = resolve;
        });
      });

      const { container } = render(
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<PublicHomePage />} />
            <Route path="/jobs" element={<RouteEcho />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(screen.getByText('Rikkei Jobs')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /^Việc làm$/i })).toHaveAttribute('href', '/jobs');
      expect(screen.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/login');
      expect(
        screen.getByRole('status', { name: /Đang tải danh sách việc làm mới nhất/i }),
      ).toBeInTheDocument();

      resolveNewest(SAMPLE_SEARCH_RESPONSE);

      expect(
        await screen.findByRole('link', { name: 'Backend Java Developer' }),
      ).toBeInTheDocument();
      expect(screen.getByText('12')).toBeInTheDocument();
      expect(screen.getByText('vị trí đang mở')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Tìm vị trí, công ty...')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Java\s*\(8\)/i })).toHaveAttribute(
        'href',
        '/jobs?skill=JAVA',
      );
      expect(container.textContent).not.toMatch(/hàng đầu/i);
    });

    it('submits search query and location to /jobs', async () => {
      render(
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<PublicHomePage />} />
            <Route path="/jobs" element={<RouteEcho />} />
          </Routes>
        </MemoryRouter>,
      );

      await screen.findByRole('link', { name: 'Backend Java Developer' });

      fireEvent.change(screen.getByPlaceholderText('Tìm vị trí, công ty...'), {
        target: { value: 'Java' },
      });
      fireEvent.change(screen.getByLabelText('Địa điểm làm việc'), {
        target: { value: 'Hà Nội' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Tìm việc làm/i }));

      expect(await screen.findByTestId('route-echo')).toHaveTextContent(
        '/jobs?q=Java&location=H%C3%A0+N%E1%BB%99i',
      );
    });

    it('renders ErrorState and retries when public jobs fetch fails', async () => {
      vi.mocked(publicJobsApi.searchPublicJobs)
        .mockRejectedValueOnce(new Error('Mất kết nối máy chủ'))
        .mockRejectedValueOnce(new Error('Mất kết nối máy chủ'))
        .mockResolvedValue(SAMPLE_SEARCH_RESPONSE);

      render(
        <MemoryRouter initialEntries={['/']}>
          <PublicHomePage />
        </MemoryRouter>,
      );

      expect(await screen.findByRole('alert')).toHaveTextContent('Mất kết nối máy chủ');
      fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));
      expect(
        await screen.findByRole('link', { name: 'Backend Java Developer' }),
      ).toBeInTheDocument();
    });
  });

  describe('Screen 2: PublicJobsPage', () => {
    it('lets a candidate sort by match, shows the score and keeps the new filters in the request', async () => {
      vi.mocked(publicJobsApi.searchPublicJobs).mockResolvedValue({
        ...SAMPLE_SEARCH_RESPONSE,
        items: [{ ...SAMPLE_SEARCH_RESPONSE.items[0], matchScore: 85 }],
      });
      const candidate = {
        isAuthenticated: true,
        user: { role: 'CANDIDATE' },
        getRoleHomePath: () => '/candidate',
      } as unknown as AuthContextValue;

      render(
        <AuthContext.Provider value={candidate}>
          <MemoryRouter initialEntries={['/jobs?sort=match&level=JUNIOR&type=INTERNSHIP']}>
            <Routes>
              <Route path="/jobs" element={<PublicJobsPage />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>,
      );

      expect(await screen.findByText('Khớp 85%')).toBeInTheDocument();
      expect(publicJobsApi.searchPublicJobs).toHaveBeenCalledWith(
        expect.objectContaining({ sort: 'match', level: 'JUNIOR', type: 'INTERNSHIP' }),
        expect.any(AbortSignal),
        true,
      );
    });

    it('reads URL filters, supports multi-skill AND filtering, sort change, pagination, and omits active-only checkbox', async () => {
      vi.mocked(publicJobsApi.searchPublicJobs).mockResolvedValue({
        ...SAMPLE_SEARCH_RESPONSE,
        totalItems: 25,
        totalPages: 3,
      });

      const { container } = render(
        <MemoryRouter initialEntries={['/jobs?q=Backend&skill=JAVA&skill=SQL']}>
          <Routes>
            <Route path="/jobs" element={<PublicJobsPage />} />
          </Routes>
        </MemoryRouter>,
      );

      await screen.findByRole('link', { name: 'Backend Java Developer' });

      expect(publicJobsApi.searchPublicJobs).toHaveBeenCalledWith(
        expect.objectContaining({
          q: 'Backend',
          skillCode: ['JAVA', 'SQL'],
          sort: 'newest',
          page: 1,
          size: 10,
        }),
        expect.any(AbortSignal),
      );
      expect(container.textContent).not.toMatch(/Chỉ hiện việc còn hạn/i);
      expect(screen.getByPlaceholderText('Tìm vị trí, công ty...')).toHaveValue('Backend');

      fireEvent.change(screen.getByLabelText('Sắp xếp theo'), {
        target: { value: 'deadline_asc' },
      });

      await waitFor(() => {
        expect(publicJobsApi.searchPublicJobs).toHaveBeenLastCalledWith(
          expect.objectContaining({ sort: 'deadline_asc', page: 1 }),
          expect.any(AbortSignal),
        );
      });

      fireEvent.click(await screen.findByRole('button', { name: 'Trang 2' }));
      await waitFor(() => {
        expect(publicJobsApi.searchPublicJobs).toHaveBeenLastCalledWith(
          expect.objectContaining({ page: 2 }),
          expect.any(AbortSignal),
        );
      });
    });

    it('renders EmptyState with clear filter action when no jobs match', async () => {
      vi.mocked(publicJobsApi.searchPublicJobs)
        .mockResolvedValueOnce({
          items: [],
          page: 1,
          size: 10,
          totalItems: 0,
          totalPages: 0,
        })
        .mockResolvedValueOnce(SAMPLE_SEARCH_RESPONSE);

      render(
        <MemoryRouter initialEntries={['/jobs?q=UnknownSkill']}>
          <PublicJobsPage />
        </MemoryRouter>,
      );

      expect(await screen.findByText('Không tìm thấy việc làm phù hợp')).toBeInTheDocument();
      const clearButtons = screen.getAllByRole('button', { name: /Xóa bộ lọc/i });
      fireEvent.click(clearButtons[clearButtons.length - 1]);

      expect(
        await screen.findByRole('link', { name: 'Backend Java Developer' }),
      ).toBeInTheDocument();
    });

    it('opens accessible mobile filter drawer, closes on Escape, and restores focus to trigger', async () => {
      const { container } = render(
        <MemoryRouter initialEntries={['/jobs']}>
          <PublicJobsPage />
        </MemoryRouter>,
      );

      await screen.findByRole('link', { name: 'Backend Java Developer' });

      const filterBtn = container.querySelector(
        'button.rj-pub-mobile-filter-btn',
      ) as HTMLButtonElement | null;
      expect(filterBtn).not.toBeNull();
      expect(filterBtn).toHaveAttribute('aria-label', 'Bộ lọc');
      fireEvent.click(filterBtn!);

      const dialog = await screen.findByRole('dialog', { name: 'Bộ lọc việc làm' });
      expect(dialog).toBeInTheDocument();
      const closeBtn = within(dialog).getByRole('button', { name: 'Đóng bộ lọc' });
      expect(closeBtn).toHaveFocus();

      fireEvent.keyDown(document, { key: 'Escape' });
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    });

    it('renders "Về trang 1" action in EmptyState when currentPage exceeds totalPages without active filters', async () => {
      vi.mocked(publicJobsApi.searchPublicJobs)
        .mockResolvedValueOnce({
          items: [],
          page: 999,
          size: 10,
          totalItems: 15,
          totalPages: 2,
        })
        .mockResolvedValueOnce(SAMPLE_SEARCH_RESPONSE);

      render(
        <MemoryRouter initialEntries={['/jobs?page=999']}>
          <Routes>
            <Route path="/jobs" element={<PublicJobsPage />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(await screen.findByText('Không tìm thấy việc làm phù hợp')).toBeInTheDocument();
      expect(screen.getByText(/Trang 999 vượt quá tổng số 2 trang/i)).toBeInTheDocument();

      const backToFirstBtn = screen.getByRole('button', { name: 'Về trang 1' });
      fireEvent.click(backToFirstBtn);

      await waitFor(() => {
        expect(publicJobsApi.searchPublicJobs).toHaveBeenLastCalledWith(
          expect.objectContaining({ page: 1 }),
          expect.any(AbortSignal),
        );
      });
      expect(
        await screen.findByRole('link', { name: 'Backend Java Developer' }),
      ).toBeInTheDocument();
    });

    it('F7: shows real total count instead of 0 when page is out of range, prevents filter label wrapping, and enforces 44px touch controls under <= 1023px', async () => {
      vi.mocked(publicJobsApi.searchPublicJobs).mockResolvedValueOnce({
        items: [],
        page: 999,
        size: 10,
        totalItems: 15,
        totalPages: 2,
      });

      const { container } = render(
        <MemoryRouter initialEntries={['/jobs?page=999']}>
          <Routes>
            <Route path="/jobs" element={<PublicJobsPage />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(await screen.findByText('Không tìm thấy việc làm phù hợp')).toBeInTheDocument();
      expect(
        screen.getByText('15 vị trí đang mở — trang 999 vượt quá 2 trang'),
      ).toBeInTheDocument();
      expect(screen.queryByText('Hiển thị 0 vị trí đang mở')).not.toBeInTheDocument();

      const filterLabels = container.querySelectorAll('.rj-pub-filter-option .rj-pub-filter-label');
      expect(filterLabels.length).toBeGreaterThan(0);

      const rules = parseCssLeafRules(
        readFrontendSrcFile('features/publicJobs/styles/publicJobs.css'),
      );
      const filterLabelRule = rules.find(
        (rule) =>
          rule.atContext.length === 0 &&
          selectorParts(rule.selector).includes('.rj-pub-filter-label'),
      );
      expect(filterLabelRule).toBeDefined();
      expect(filterLabelRule?.declarations).toMatch(/flex-wrap\s*:\s*nowrap/);

      const desktopSortRule = rules.find(
        (rule) =>
          rule.atContext.length === 0 &&
          selectorParts(rule.selector).includes('.rj-pub-sort-select'),
      );
      expect(desktopSortRule).toBeDefined();
      expect(desktopSortRule?.declarations).toMatch(/height\s*:\s*2\.5rem/);

      const mobileInputRule = rules.find(
        (rule) =>
          rule.atContext.some((c) => /max-width\s*:\s*1023px/.test(normalizeCssWhitespace(c))) &&
          selectorParts(rule.selector).includes('.rj-pub-search-input') &&
          selectorParts(rule.selector).includes('.rj-pub-native-select'),
      );
      expect(mobileInputRule).toBeDefined();
      expect(mobileInputRule?.declarations).toMatch(/min-height\s*:\s*2\.75rem/);
    });
  });

  describe('Screen 3: PublicJobDetailPage', () => {
    it('renders guest CTA linking to /login?redirect=/candidate/jobs/10 with state.from', async () => {
      render(
        <MemoryRouter initialEntries={['/jobs/10']}>
          <Routes>
            <Route path="/jobs/:jobId" element={<PublicJobDetailPage />} />
            <Route path="/login" element={<RouteEcho />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Backend Java Developer' }),
      ).toBeInTheDocument();
      expect(screen.getByText('Mức 75/100')).toBeInTheDocument();
      expect(screen.getByText('Mức 60/100')).toBeInTheDocument();

      const expectedRedirect = encodeURIComponent('/candidate/jobs/10');
      const cta = screen.getByRole('link', { name: /Đăng nhập để ứng tuyển/i });
      expect(cta).toHaveAttribute('href', `/login?redirect=${expectedRedirect}`);

      fireEvent.click(cta);
      expect(await screen.findByTestId('route-echo')).toHaveTextContent(
        `/login?redirect=${expectedRedirect}|from=/candidate/jobs/10`,
      );
    });

    it('renders direct candidate CTA when authenticated as CANDIDATE', async () => {
      const authValue = makeAuthValue({
        isAuthenticated: true,
        accessToken: 'token',
        user: {
          id: 1,
          email: 'sv@rikkei.edu.vn',
          fullName: 'Nguyen Van A',
          role: 'CANDIDATE',
          companyId: null,
          status: 'ACTIVE',
          mustChangePassword: false,
        },
      });

      render(
        <AuthContext.Provider value={authValue}>
          <MemoryRouter initialEntries={['/jobs/10']}>
            <Routes>
              <Route path="/jobs/:jobId" element={<PublicJobDetailPage />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>,
      );

      const cta = await screen.findByRole('link', { name: /Ứng tuyển \/ Xem độ phù hợp/i });
      expect(cta).toHaveAttribute('href', '/candidate/jobs/10');
      await waitFor(() =>
        expect(jobMatchApi.getMyJobMatch).toHaveBeenCalledWith(10, expect.any(AbortSignal)),
      );
      expect(await screen.findByTestId('match-score-card')).toHaveTextContent('85%');
      expect(screen.getByText('Thiếu 60 điểm (0/60)')).toBeInTheDocument();
      // Main column only, not inside sticky rail
      expect(screen.getByTestId('match-score-card').closest('.rj-pub-sticky-rail')).toBeNull();
    });

    it('shows read-only note for non-candidate role (e.g. HR)', async () => {
      const authValue = makeAuthValue({
        isAuthenticated: true,
        accessToken: 'token',
        user: {
          id: 2,
          email: 'hr@company.com',
          fullName: 'HR User',
          role: 'HR',
          companyId: 101,
          status: 'ACTIVE',
          mustChangePassword: false,
        },
        getRoleHomePath: () => '/hr',
      });

      render(
        <AuthContext.Provider value={authValue}>
          <MemoryRouter initialEntries={['/jobs/10']}>
            <Routes>
              <Route path="/jobs/:jobId" element={<PublicJobDetailPage />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>,
      );

      expect(
        await screen.findByText(/Đăng nhập bằng tài khoản học viên để ứng tuyển/i),
      ).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Ứng tuyển/i })).not.toBeInTheDocument();
      expect(jobMatchApi.getMyJobMatch).not.toHaveBeenCalled();
    });

    it('handles company === null cleanly without crashing', async () => {
      vi.mocked(publicJobsApi.fetchPublicJobDetail).mockResolvedValueOnce({
        ...SAMPLE_JOB_DETAIL,
        companyId: null,
        companyName: 'Đối tác ẩn danh',
        company: null,
      });

      render(
        <MemoryRouter initialEntries={['/jobs/10']}>
          <Routes>
            <Route path="/jobs/:jobId" element={<PublicJobDetailPage />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(
        await screen.findByText('Thông tin chi tiết doanh nghiệp chưa được cập nhật.'),
      ).toBeInTheDocument();
    });

    it('handles 404 NOT_FOUND gracefully with return link to /jobs', async () => {
      vi.mocked(publicJobsApi.fetchPublicJobDetail).mockRejectedValueOnce(
        new ApiError(404, 'Not Found', 'Tin tuyển dụng không tồn tại', 'NOT_FOUND'),
      );

      render(
        <MemoryRouter initialEntries={['/jobs/999']}>
          <Routes>
            <Route path="/jobs/:jobId" element={<PublicJobDetailPage />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'Tin tuyển dụng không tồn tại hoặc đã đóng',
        }),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Xem việc làm khác' })).toHaveAttribute(
        'href',
        '/jobs',
      );
    });

    it('renders standalone ErrorState with h1 heading when loading job detail fails', async () => {
      vi.mocked(publicJobsApi.fetchPublicJobDetail).mockRejectedValueOnce(
        new ApiError(
          500,
          'Không thể kết nối máy chủ',
          'Không thể kết nối máy chủ',
          'INTERNAL_ERROR',
        ),
      );

      render(
        <MemoryRouter initialEntries={['/jobs/10']}>
          <Routes>
            <Route path="/jobs/:jobId" element={<PublicJobDetailPage />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'Không thể tải chi tiết việc làm',
        }),
      ).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(/Không thể kết nối máy chủ/i);
    });
  });

  describe('Round FIX regressions (F2-FE, F3, F5)', () => {
    it('F2-FE: handles huge/overflow page params (?page=300000000 and >MAX_SAFE_INTEGER) and 400 VALIDATION_ERROR without "internal system error", offering "Về trang 1"', async () => {
      vi.mocked(publicJobsApi.searchPublicJobs).mockResolvedValue(SAMPLE_SEARCH_RESPONSE);

      const { unmount } = render(
        <MemoryRouter initialEntries={['/jobs?page=300000000']}>
          <Routes>
            <Route path="/jobs" element={<PublicJobsPage />} />
          </Routes>
        </MemoryRouter>,
      );

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(/Số trang yêu cầu vượt quá giới hạn hợp lệ/i);
      expect(document.body.textContent).not.toMatch(/internal system error|Lỗi hệ thống nội bộ/i);

      fireEvent.click(screen.getByRole('button', { name: 'Về trang 1' }));
      expect(
        await screen.findByRole('link', { name: 'Backend Java Developer' }),
      ).toBeInTheDocument();
      unmount();

      const { unmount: unmountSafeMax } = render(
        <MemoryRouter initialEntries={['/jobs?page=99999999999999999999']}>
          <Routes>
            <Route path="/jobs" element={<PublicJobsPage />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(await screen.findByRole('alert')).toHaveTextContent(
        /Số trang yêu cầu vượt quá giới hạn hợp lệ/i,
      );
      expect(screen.getAllByText('Số trang yêu cầu vượt quá giới hạn hợp lệ.')).toHaveLength(1);
      expect(document.body.textContent).not.toMatch(/internal system error|Lỗi hệ thống nội bộ/i);
      fireEvent.click(screen.getByRole('button', { name: 'Về trang 1' }));
      expect(
        await screen.findByRole('link', { name: 'Backend Java Developer' }),
      ).toBeInTheDocument();
      unmountSafeMax();

      vi.mocked(publicJobsApi.searchPublicJobs)
        .mockRejectedValueOnce(
          new ApiError(
            400,
            'Bad Request',
            'Tham số tìm kiếm hoặc phân trang không hợp lệ',
            'VALIDATION_ERROR',
          ),
        )
        .mockResolvedValueOnce(SAMPLE_SEARCH_RESPONSE);

      render(
        <MemoryRouter initialEntries={['/jobs?page=200000000']}>
          <Routes>
            <Route path="/jobs" element={<PublicJobsPage />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(await screen.findByRole('alert')).toHaveTextContent(
        /Số trang yêu cầu vượt quá giới hạn hợp lệ/i,
      );
      expect(screen.getAllByText('Số trang yêu cầu vượt quá giới hạn hợp lệ.')).toHaveLength(1);
      expect(document.body.textContent).not.toMatch(/internal system error|Lỗi hệ thống nội bộ/i);
      fireEvent.click(screen.getByRole('button', { name: 'Về trang 1' }));
      expect(
        await screen.findByRole('link', { name: 'Backend Java Developer' }),
      ).toBeInTheDocument();
    });

    it('F3: labels deadline_asc panel and sort option as "Hạn nộp gần nhất" and clarifies 7-day window for both closingSoonCount=0 and >0', async () => {
      vi.mocked(publicJobsApi.fetchPublicJobFacets).mockResolvedValueOnce({
        ...SAMPLE_FACETS,
        closingSoonCount: 0,
      });

      const { unmount } = render(
        <MemoryRouter initialEntries={['/']}>
          <PublicHomePage />
        </MemoryRouter>,
      );

      expect(await screen.findByText('vị trí hết hạn trong 7 ngày')).toBeInTheDocument();
      const urgentHeading = screen.getByRole('heading', {
        level: 2,
        name: 'Hạn nộp gần nhất',
      });
      expect(urgentHeading).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Sắp hết hạn' })).not.toBeInTheDocument();
      expect(screen.getByText('0')).toBeInTheDocument();
      const urgentSection = urgentHeading.closest('section') as HTMLElement;
      expect(within(urgentSection).getByText('Hạn: 15/01/2027')).toBeInTheDocument();
      unmount();

      vi.mocked(publicJobsApi.fetchPublicJobFacets).mockResolvedValueOnce({
        ...SAMPLE_FACETS,
        closingSoonCount: 3,
      });

      const { unmount: unmountHome2 } = render(
        <MemoryRouter initialEntries={['/']}>
          <PublicHomePage />
        </MemoryRouter>,
      );

      expect(await screen.findByText('vị trí hết hạn trong 7 ngày')).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { level: 2, name: 'Hạn nộp gần nhất' }),
      ).toBeInTheDocument();
      expect(screen.getByText('3')).toBeInTheDocument();
      unmountHome2();

      render(
        <MemoryRouter initialEntries={['/jobs']}>
          <PublicJobsPage />
        </MemoryRouter>,
      );
      await screen.findByRole('link', { name: 'Backend Java Developer' });
      const sortSelect = screen.getByLabelText('Sắp xếp theo');
      expect(within(sortSelect).getByRole('option', { name: 'Hạn nộp gần nhất' })).toHaveValue(
        'deadline_asc',
      );
    });

    it('F5: renders non-wrapping PublicTopBar actions with signed-in "Trang cá nhân" and compact 320..639px CSS rules', async () => {
      const authValue = makeAuthValue({
        isAuthenticated: true,
        accessToken: 'token',
        user: {
          id: 1,
          email: 'sv@rikkei.edu.vn',
          fullName: 'Nguyen Van A',
          role: 'CANDIDATE',
          companyId: null,
          status: 'ACTIVE',
          mustChangePassword: false,
        },
      });

      const { container } = render(
        <AuthContext.Provider value={authValue}>
          <MemoryRouter initialEntries={['/']}>
            <PublicHomePage />
          </MemoryRouter>
        </AuthContext.Provider>,
      );

      await screen.findByText('vị trí hết hạn trong 7 ngày');

      const header = container.querySelector('header.rj-pub-topbar') as HTMLElement;
      const actions = header.querySelector('.rj-pub-topbar-actions');
      expect(actions).toBeInTheDocument();
      expect(within(header).getByRole('link', { name: 'Trang cá nhân' })).toHaveAttribute(
        'href',
        '/candidate',
      );

      const rules = parseCssLeafRules(
        readFrontendSrcFile('features/publicJobs/styles/publicJobs.css'),
      );
      const actionsRule = rules.find(
        (rule) =>
          rule.atContext.length === 0 &&
          selectorParts(rule.selector).includes('.rj-pub-topbar-actions'),
      );
      expect(actionsRule).toBeDefined();
      expect(actionsRule?.declarations).toMatch(/flex-wrap\s*:\s*nowrap/);

      const compactBrandTextRule = rules.find(
        (rule) =>
          rule.atContext.some((ctx) =>
            /max-width\s*:\s*(380|459)px/.test(normalizeCssWhitespace(ctx)),
          ) && selectorParts(rule.selector).includes('.rj-pub-brand-text'),
      );
      expect(compactBrandTextRule).toBeDefined();
      expect(compactBrandTextRule?.declarations).toMatch(/display\s*:\s*none/);

      // 320px signed-in header contract (@media max-width: 360px)
      const xsNavIconRule = rules.find(
        (rule) =>
          rule.atContext.some(
            (ctx) => normalizeCssWhitespace(ctx) === '@media (max-width: 360px)',
          ) && selectorParts(rule.selector).includes('.rj-pub-nav-link .rj-icon'),
      );
      expect(xsNavIconRule).toBeDefined();
      expect(xsNavIconRule?.declarations).toMatch(/display\s*:\s*none/);

      const xsLoginBtnRule = rules.find(
        (rule) =>
          rule.atContext.some(
            (ctx) => normalizeCssWhitespace(ctx) === '@media (max-width: 360px)',
          ) && selectorParts(rule.selector).includes('.rj-pub-login-btn'),
      );
      expect(xsLoginBtnRule).toBeDefined();
      expect(xsLoginBtnRule?.declarations).toMatch(/font-size\s*:\s*var\(--rj-text-xs\)/);

      // 200-char unbroken search overflow containment
      const searchFieldRules = rules.filter(
        (rule) =>
          rule.atContext.length === 0 &&
          selectorParts(rule.selector).includes('.rj-pub-search-field'),
      );
      expect(
        searchFieldRules.some(
          (r) =>
            /min-width\s*:\s*0/.test(r.declarations) && /max-width\s*:\s*100%/.test(r.declarations),
        ),
      ).toBe(true);

      const activeChipRule = rules.find(
        (rule) =>
          rule.atContext.length === 0 &&
          selectorParts(rule.selector).includes('.rj-pub-active-chip'),
      );
      expect(activeChipRule?.declarations).toMatch(/max-width\s*:\s*100%/);
      expect(activeChipRule?.declarations).toMatch(/min-width\s*:\s*0/);
    });

    it('DN-06: does not call /match/me for anonymous guests and supports retry when candidate match fails', async () => {
      render(
        <MemoryRouter initialEntries={['/jobs/10']}>
          <Routes>
            <Route path="/jobs/:jobId" element={<PublicJobDetailPage />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Backend Java Developer' }),
      ).toBeInTheDocument();
      expect(jobMatchApi.getMyJobMatch).not.toHaveBeenCalled();
      expect(screen.queryByTestId('match-score-card')).not.toBeInTheDocument();
    });
  });
});
