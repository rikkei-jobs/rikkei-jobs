import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import {
  parseCssLeafRules,
  readFrontendSrcFile,
  selectorParts,
} from '../../../shared/styles/__tests__/cssRuleParser';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { resetMotionRegistry } from '../../../shared/utils/motion';
import { preloadRouteForPath } from '../../../shared/utils/routeLazy';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';
import { AuthProvider } from '../context/AuthContext';
import { ROLE_MENU_CONFIG, getRoleMenuItems } from '../config/roleMenuConfig';
import { SIDEBAR_COLLAPSED_STORAGE_KEY, SharedAppLayout } from '../components/SharedAppLayout';
import { CandidateJobsPage } from '../pages/role-homes/CandidateJobsPage';
import { AppRoutes } from '../../../App';
import { type UserDto } from '../types';

vi.mock('../../candidate/api/jobRecommendations', () => ({
  fetchJobRecommendations: vi.fn().mockResolvedValue({
    items: [],
    total: 0,
    candidateId: 1,
    isCached: false,
    cachedAt: '2026-11-11T00:00:00Z',
    activeProvider: 'MOCK',
  }),
}));

const createUser = (role: string, overrides: Partial<UserDto> = {}): UserDto => ({
  id: 101,
  email: `${role.toLowerCase()}@rikkei.vn`,
  fullName: `Người dùng ${role}`,
  role,
  companyId: role === 'HR' ? 1 : null,
  status: 'ACTIVE',
  mustChangePassword: false,
  ...overrides,
});

const LocationDisplay = () => {
  const location = useLocation();
  return (
    <div>
      <div data-testid="current-location">{`${location.pathname}${location.search}${location.hash}`}</div>
      <div data-testid="current-location-state">{JSON.stringify(location.state)}</div>
    </div>
  );
};

const HistoryNavigationControls = () => {
  const navigate = useNavigate();
  return (
    <div>
      <button type="button" onClick={() => navigate(-1)}>
        Quay lại
      </button>
      <button type="button" onClick={() => navigate(1)}>
        Tiến tới
      </button>
    </div>
  );
};

const PortaledModalHost = () => {
  const [isOpen, setIsOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);

  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    cancelBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const first = cancelBtnRef.current;
        const last = confirmBtnRef.current;
        if (!first || !last) {
          return;
        }
        const active = document.activeElement as HTMLElement | null;
        const inside = active !== null && dialogRef.current.contains(active);
        if (event.shiftKey) {
          if (!inside || active === first) {
            event.preventDefault();
            last.focus();
          }
        } else if (!inside || active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  return (
    <div>
      <button type="button" onClick={() => setIsOpen(true)}>
        Mở hộp thoại
      </button>
      {isOpen &&
        createPortal(
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Hộp thoại xác nhận">
            <button ref={cancelBtnRef} type="button" onClick={() => setIsOpen(false)}>
              Hủy bỏ
            </button>
            <button ref={confirmBtnRef} type="button" onClick={() => setIsOpen(false)}>
              Xác nhận
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
};

describe('roleMenuConfig & SharedAppLayout (F1 + D5)', () => {
  const originalInnerWidth = window.innerWidth;

  beforeAll(async () => {
    await Promise.all([
      preloadRouteForPath('/forgot-password'),
      preloadRouteForPath('/reset-password/test-token'),
      preloadRouteForPath('/change-password'),
      preloadRouteForPath('/candidate/jobs'),
      preloadRouteForPath('/staff'),
      preloadRouteForPath('/hr'),
      preloadRouteForPath('/hr/company'),
      preloadRouteForPath('/hr/recruitment'),
      preloadRouteForPath('/hr/board'),
      preloadRouteForPath('/staff/board'),
    ]);
  });

  beforeEach(() => {
    resetMotionRegistry();
    resetScrollLockForTests();
    localStorage.clear();
    document.body.style.overflow = '';
    document.documentElement.removeAttribute('data-scroll-locked');
    document.documentElement.removeAttribute('data-theme');
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 1280,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetScrollLockForTests();
    localStorage.clear();
    document.body.style.overflow = '';
    document.documentElement.removeAttribute('data-scroll-locked');
    document.documentElement.removeAttribute('data-theme');
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: originalInnerWidth,
    });
  });

  describe('ROLE_MENU_CONFIG exact role definitions', () => {
    it('defines exact menu items for all 5 roles and returns empty array for unknown role', () => {
      expect(Object.keys(ROLE_MENU_CONFIG).sort()).toEqual([
        'ADMIN',
        'CANDIDATE',
        'HR',
        'MENTOR',
        'STAFF',
      ]);

      expect(
        getRoleMenuItems('CANDIDATE').map((i) => ({
          label: i.label,
          path: i.path,
          disabled: Boolean(i.disabled),
        })),
      ).toEqual([
        { label: 'Hồ sơ của tôi', path: '/candidate/profile', disabled: false },
        { label: 'Portfolio', path: '/candidate/portfolio', disabled: false },
        { label: 'Hồ sơ', path: '/candidate/skills', disabled: false },
        { label: 'Việc làm', path: '/candidate/jobs', disabled: false },
        { label: 'Ứng tuyển', path: '/candidate/applications', disabled: false },
        { label: 'Lịch phỏng vấn', path: '/candidate/interviews', disabled: false },
        { label: 'Offer', path: '/candidate/offers', disabled: false },
        { label: 'CV của tôi', path: '/candidate/cvs', disabled: false },
        { label: 'Lộ trình', path: '/candidate/gap-analysis', disabled: false },
        { label: 'Khoá học', path: '/candidate/learning', disabled: false },
        { label: 'Thực tập IOC', path: '/candidate/internships', disabled: false },
        { label: 'Lời mời ứng tuyển', path: '/candidate/invitations', disabled: false },
        { label: 'Luyện phỏng vấn', path: '/candidate/interview-practice', disabled: false },
        { label: 'Ai đã xem liên hệ', path: '/candidate/contact-logs', disabled: false },
        { label: 'Trợ lý AI', path: undefined, disabled: true },
      ]);

      expect(
        getRoleMenuItems('HR').map((i) => ({
          label: i.label,
          path: i.path,
          disabled: Boolean(i.disabled),
        })),
      ).toEqual([
        { label: 'Công ty', path: '/hr/company', disabled: false },
        { label: 'JD', path: '/hr/jobs', disabled: false },
        { label: 'Tuyển dụng', path: '/hr/recruitment', disabled: false },
        { label: 'Bảng Kanban', path: '/hr/board', disabled: false },
        { label: 'Lịch phỏng vấn', path: '/hr/interviews', disabled: false },
        { label: 'Thực tập sinh', path: '/hr/interns', disabled: false },
        { label: 'Ứng viên', path: '/hr/candidates', disabled: false },
        { label: 'Báo cáo', path: '/hr/reports', disabled: false },
      ]);

      expect(
        getRoleMenuItems('MENTOR').map((i) => ({ label: i.label, disabled: Boolean(i.disabled) })),
      ).toEqual([{ label: 'Cần đánh giá', disabled: false }]);

      expect(
        getRoleMenuItems('STAFF').map((i) => ({
          label: i.label,
          path: i.path,
          disabled: Boolean(i.disabled),
        })),
      ).toEqual([
        { label: 'Hồ sơ ứng tuyển', path: '/staff/applications', disabled: false },
        { label: 'Bảng Kanban', path: '/staff/board', disabled: false },
        { label: 'Đồng bộ dữ liệu', path: '/staff/data-sync', disabled: false },
        { label: 'Duyệt hồ sơ', path: '/staff/profile-reviews', disabled: false },
        { label: 'Duyệt JD', path: '/staff/jobs', disabled: false },
        { label: 'Doanh nghiệp', path: '/staff/companies', disabled: false },
        { label: 'Ghép thực tập', path: '/staff/internship-placements', disabled: false },
        { label: 'Mở liên hệ', path: '/staff/contact-requests', disabled: false },
        { label: 'Nhật ký liên hệ', path: '/staff/contact-logs', disabled: false },
        { label: 'Đào tạo bổ sung', path: '/staff/upskilling', disabled: false },
        { label: 'Báo cáo', path: '/staff/reports', disabled: false },
      ]);

      expect(
        getRoleMenuItems('ADMIN').map((i) => ({ label: i.label, disabled: Boolean(i.disabled) })),
      ).toEqual([
        { label: 'Cấu hình AI', disabled: false },
        { label: 'Nhật ký AI', disabled: false },
        { label: 'Quản trị hệ thống', disabled: false },
        { label: 'Quản trị', disabled: true },
      ]);

      expect(getRoleMenuItems('UNKNOWN')).toEqual([]);
      expect(getRoleMenuItems(null)).toEqual([]);
    });
  });

  describe('Role isolation, brand link, density, and disabled coming-soon behavior', () => {
    const roleScenarios = [
      {
        role: 'CANDIDATE',
        homePath: '/candidate',
        density: 'airy',
        badgeClass: 'rj-role-candidate',
        icon: 'user' as const,
        expectedItems: [
          'Hồ sơ của tôi',
          'Portfolio',
          'Hồ sơ',
          'Việc làm',
          'Ứng tuyển',
          'Lịch phỏng vấn',
          'Offer',
          'CV của tôi',
          'Lộ trình',
          'Khoá học',
          'Thực tập IOC',
          'Lời mời ứng tuyển',
          'Luyện phỏng vấn',
          'Ai đã xem liên hệ',
          'Trợ lý AI',
        ],
        forbiddenItems: ['Công ty', 'Duyệt hồ sơ', 'Quản trị', 'Cần đánh giá'],
      },
      {
        role: 'HR',
        homePath: '/hr',
        density: 'dense',
        badgeClass: 'rj-role-hr',
        icon: 'building' as const,
        expectedItems: [
          'Công ty',
          'JD',
          'Tuyển dụng',
          'Bảng Kanban',
          'Lịch phỏng vấn',
          'Thực tập sinh',
          'Ứng viên',
          'Báo cáo',
        ],
        forbiddenItems: [
          'Hồ sơ',
          'Việc làm',
          'Thực tập IOC',
          'Duyệt hồ sơ',
          'Quản trị',
          'Cần đánh giá',
        ],
      },
      {
        role: 'MENTOR',
        homePath: '/mentor',
        density: 'airy',
        badgeClass: 'rj-role-mentor',
        icon: 'graduation-cap' as const,
        expectedItems: ['Cần đánh giá'],
        forbiddenItems: ['Hồ sơ', 'Thực tập IOC', 'Công ty', 'Duyệt hồ sơ', 'Quản trị'],
      },
      {
        role: 'STAFF',
        homePath: '/staff',
        density: 'dense',
        badgeClass: 'rj-role-staff',
        icon: 'briefcase' as const,
        expectedItems: [
          'Hồ sơ ứng tuyển',
          'Bảng Kanban',
          'Đồng bộ dữ liệu',
          'Duyệt hồ sơ',
          'Duyệt JD',
          'Doanh nghiệp',
          'Ghép thực tập',
          'Mở liên hệ',
          'Nhật ký liên hệ',
          'Báo cáo',
        ],
        forbiddenItems: ['Việc làm', 'Thực tập IOC', 'Công ty', 'Quản trị', 'Cần đánh giá'],
      },
      {
        role: 'ADMIN',
        homePath: '/admin',
        density: 'dense',
        badgeClass: 'rj-role-admin',
        icon: 'shield' as const,
        expectedItems: ['Cấu hình AI', 'Nhật ký AI', 'Quản trị hệ thống', 'Quản trị'],
        forbiddenItems: ['Hồ sơ', 'Thực tập IOC', 'Công ty', 'Duyệt hồ sơ', 'Cần đánh giá'],
      },
    ];

    it.each(roleScenarios)(
      'renders only $role menu items, brand home link $homePath, and data-density="$density"',
      ({ role, homePath, density, badgeClass, icon, expectedItems, forbiddenItems }) => {
        const { container } = render(
          <AuthProvider initialToken="jwt" initialUser={createUser(role)}>
            <MemoryRouter initialEntries={[homePath]}>
              <SharedAppLayout roleBadgeClass={badgeClass} roleIcon={icon}>
                <div>Nội dung</div>
              </SharedAppLayout>
            </MemoryRouter>
          </AuthProvider>,
        );

        const dashboard = container.querySelector('.rj-dashboard');
        expect(dashboard).toHaveAttribute('data-density', density);

        const brandLink = screen.getByRole('link', { name: /^Rikkei Jobs$/i });
        expect(brandLink).toHaveAttribute('href', homePath);
        expect(screen.queryAllByRole('heading', { level: 1 })).toHaveLength(0);

        const nav = screen.getByRole('navigation', { name: /Điều hướng theo vai trò/i });
        const navLinks = within(nav).getAllByRole('link');
        expect(navLinks[0]).toHaveTextContent('Trang chủ');
        expect(navLinks[0]).toHaveAttribute('href', homePath);

        expectedItems.forEach((label) => {
          expect(nav).toHaveTextContent(label);
        });
        forbiddenItems.forEach((label) => {
          expect(nav).not.toHaveTextContent(label);
        });
      },
    );

    it.each([1280, 1024])(
      'renders disabled "Sắp ra mắt" items as non-focusable aria-disabled elements that do not navigate at %dpx',
      (viewportWidth) => {
        Object.defineProperty(window, 'innerWidth', {
          configurable: true,
          writable: true,
          value: viewportWidth,
        });

        render(
          <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
            <MemoryRouter initialEntries={['/candidate']}>
              <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
                <LocationDisplay />
              </SharedAppLayout>
            </MemoryRouter>
          </AuthProvider>,
        );

        const disabledItem = screen.getByText('Trợ lý AI').closest('[aria-disabled="true"]');
        expect(disabledItem).toBeInTheDocument();
        expect(disabledItem).toHaveAttribute('tabindex', '-1');
        expect(disabledItem?.tagName).not.toBe('A');
        expect(disabledItem).not.toHaveAttribute('href');
        expect(disabledItem).toHaveTextContent('Sắp ra mắt');

        fireEvent.click(disabledItem!);
        fireEvent.keyDown(disabledItem!, { key: 'Enter' });
        fireEvent.keyDown(disabledItem!, { key: ' ' });
        expect(screen.getByTestId('current-location')).toHaveTextContent('/candidate');
      },
    );

    it('marks active route link with aria-current="page" across home, sub-routes, detail routes, and /403', () => {
      const { unmount: unmountHome } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/candidate']}>
            <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
              <div>Trang chủ</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(screen.getByRole('link', { name: 'Trang chủ' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(screen.getByRole('link', { name: 'Việc làm' })).not.toHaveAttribute('aria-current');
      unmountHome();

      const { unmount: unmountJobs } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/candidate/jobs']}>
            <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
              <div>Việc làm</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const jobsLink = screen.getByRole('link', { name: 'Việc làm' });
      expect(jobsLink).toHaveAttribute('aria-current', 'page');
      expect(jobsLink).toHaveAttribute('href', '/candidate/jobs');
      expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute('aria-current');
      expect(screen.getByRole('link', { name: 'Hồ sơ' })).not.toHaveAttribute('aria-current');
      unmountJobs();

      const { unmount: unmountJobDetail } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/candidate/jobs/42']}>
            <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
              <div>Chi tiết JD</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(screen.getByRole('link', { name: 'Việc làm' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      unmountJobDetail();

      const { unmount: unmountInternships } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/candidate/internships']}>
            <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
              <div>Thực tập IOC</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const internshipsLink = screen.getByRole('link', { name: 'Thực tập IOC' });
      expect(internshipsLink).toHaveAttribute('aria-current', 'page');
      expect(internshipsLink).toHaveAttribute('href', '/candidate/internships');
      expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute('aria-current');
      unmountInternships();

      const { unmount: unmountApplications } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/candidate/applications']}>
            <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
              <div>Ứng tuyển</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const applicationsLink = screen.getByRole('link', { name: 'Ứng tuyển' });
      expect(applicationsLink).toHaveAttribute('aria-current', 'page');
      expect(applicationsLink).toHaveAttribute('href', '/candidate/applications');
      expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute('aria-current');
      unmountApplications();

      const { unmount: unmountApplicationDetailQuery } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/candidate/applications?id=42']}>
            <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
              <div>Chi tiết đơn ứng tuyển</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(screen.getByRole('link', { name: 'Ứng tuyển' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      unmountApplicationDetailQuery();

      const { unmount: unmountOffers } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/candidate/offers']}>
            <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
              <div>Offer</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const offersLink = screen.getByRole('link', { name: 'Offer' });
      expect(offersLink).toHaveAttribute('aria-current', 'page');
      expect(offersLink).toHaveAttribute('href', '/candidate/offers');
      expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute('aria-current');
      unmountOffers();

      const { unmount: unmountCandInterviews } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/candidate/interviews']}>
            <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
              <div>Lịch phỏng vấn</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const candInterviewsLink = screen.getByRole('link', { name: 'Lịch phỏng vấn' });
      expect(candInterviewsLink).toHaveAttribute('aria-current', 'page');
      expect(candInterviewsLink).toHaveAttribute('href', '/candidate/interviews');
      expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute('aria-current');
      unmountCandInterviews();

      const { unmount: unmountHrCompany } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr/company']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <div>Hồ sơ công ty</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(screen.getByRole('link', { name: 'Công ty' })).toHaveAttribute('aria-current', 'page');
      expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute('aria-current');
      unmountHrCompany();

      const { unmount: unmountHrInterviews } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr/interviews']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <div>Lịch phỏng vấn HR</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const hrInterviewsLink = screen.getByRole('link', { name: 'Lịch phỏng vấn' });
      expect(hrInterviewsLink).toHaveAttribute('aria-current', 'page');
      expect(hrInterviewsLink).toHaveAttribute('href', '/hr/interviews');
      expect(screen.getByRole('link', { name: 'Tuyển dụng' })).not.toHaveAttribute('aria-current');
      unmountHrInterviews();

      for (const hrRecPath of [
        '/hr/recruitment',
        '/hr/jobs/2/applications',
        '/hr/applications/10',
      ]) {
        const { unmount: unmountHrRec } = render(
          <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
            <MemoryRouter initialEntries={[hrRecPath]}>
              <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
                <div>Tuyển dụng HR</div>
              </SharedAppLayout>
            </MemoryRouter>
          </AuthProvider>,
        );
        expect(screen.getByRole('link', { name: 'Tuyển dụng' })).toHaveAttribute(
          'aria-current',
          'page',
        );
        expect(screen.getByRole('link', { name: 'Công ty' })).not.toHaveAttribute('aria-current');
        unmountHrRec();
      }

      const { unmount: unmountHrBoard } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr/board']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <div>Bảng Kanban HR</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );
      const hrBoardLink = screen.getByRole('link', { name: 'Bảng Kanban' });
      expect(hrBoardLink).toHaveAttribute('aria-current', 'page');
      expect(hrBoardLink).toHaveAttribute('href', '/hr/board');
      expect(screen.getByRole('link', { name: 'Tuyển dụng' })).not.toHaveAttribute('aria-current');
      unmountHrBoard();

      for (const staffAppPath of ['/staff/applications', '/staff/applications/10']) {
        const { unmount: unmountStaffApp } = render(
          <AuthProvider initialToken="jwt" initialUser={createUser('STAFF')}>
            <MemoryRouter initialEntries={[staffAppPath]}>
              <SharedAppLayout roleBadgeClass="rj-role-staff" roleIcon="briefcase">
                <div>Hồ sơ ứng tuyển STAFF</div>
              </SharedAppLayout>
            </MemoryRouter>
          </AuthProvider>,
        );
        expect(screen.getByRole('link', { name: 'Hồ sơ ứng tuyển' })).toHaveAttribute(
          'aria-current',
          'page',
        );
        expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute('aria-current');
        unmountStaffApp();
      }

      const { unmount: unmountStaffBoard } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('STAFF')}>
          <MemoryRouter initialEntries={['/staff/board']}>
            <SharedAppLayout roleBadgeClass="rj-role-staff" roleIcon="briefcase">
              <div>Bảng Kanban STAFF</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );
      const staffBoardLink = screen.getByRole('link', { name: 'Bảng Kanban' });
      expect(staffBoardLink).toHaveAttribute('aria-current', 'page');
      expect(staffBoardLink).toHaveAttribute('href', '/staff/board');
      expect(screen.getByRole('link', { name: 'Hồ sơ ứng tuyển' })).not.toHaveAttribute(
        'aria-current',
      );
      unmountStaffBoard();

      for (const mentorEvalPath of [
        '/mentor/evaluations',
        '/mentor/evaluations/new',
        '/mentor/evaluations/42',
      ]) {
        const { unmount: unmountMentorEval } = render(
          <AuthProvider initialToken="jwt" initialUser={createUser('MENTOR')}>
            <MemoryRouter initialEntries={[mentorEvalPath]}>
              <SharedAppLayout roleBadgeClass="rj-role-mentor" roleIcon="graduation-cap">
                <div>Đánh giá Mentor</div>
              </SharedAppLayout>
            </MemoryRouter>
          </AuthProvider>,
        );
        expect(screen.getByRole('link', { name: 'Cần đánh giá' })).toHaveAttribute(
          'aria-current',
          'page',
        );
        expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute('aria-current');
        unmountMentorEval();
      }

      render(
        <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/403']}>
            <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
              <div>403</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const nav = screen.getByRole('navigation', { name: /Điều hướng theo vai trò/i });
      within(nav)
        .getAllByRole('link')
        .forEach((link) => {
          expect(link).not.toHaveAttribute('aria-current');
        });
    });
  });

  describe('F4 Responsive Breakpoints, Collapse/Expand, Persistence & Tooltips', () => {
    it.each([
      {
        width: 1440,
        expectedExpanded: 'true',
        expectedLabel: 'Thu gọn thanh điều hướng',
        className: 'is-expanded',
      },
      {
        width: 1024,
        expectedExpanded: 'false',
        expectedLabel: 'Mở rộng thanh điều hướng',
        className: 'is-collapsed',
      },
      {
        width: 768,
        expectedExpanded: 'false',
        expectedLabel: 'Mở rộng thanh điều hướng',
        className: 'is-collapsed',
      },
    ])(
      'sets default sidebar state at %dpx (aria-expanded=$expectedExpanded)',
      ({ width, expectedExpanded, expectedLabel, className }) => {
        Object.defineProperty(window, 'innerWidth', {
          configurable: true,
          writable: true,
          value: width,
        });

        const { container } = render(
          <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
            <MemoryRouter initialEntries={['/hr']}>
              <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
                <div>HR Home</div>
              </SharedAppLayout>
            </MemoryRouter>
          </AuthProvider>,
        );

        const sidebarToggle = screen.getByRole('button', { name: expectedLabel });
        expect(sidebarToggle).toHaveAttribute('type', 'button');
        expect(sidebarToggle).toHaveAttribute('aria-expanded', expectedExpanded);
        expect(
          screen.queryByRole('button', { name: /Mở menu điều hướng/i }),
        ).not.toBeInTheDocument();

        const aside = container.querySelector('aside.rj-sidebar');
        expect(aside).toBeInTheDocument();
        expect(aside).toHaveClass(className);
        expect(aside).toHaveAttribute('id', sidebarToggle.getAttribute('aria-controls')!);
      },
    );

    it('toggles desktop sidebar collapse/expand with aria-expanded, aria-controls, and Vietnamese labels', () => {
      const { container } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <div>Nội dung</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const aside = container.querySelector('aside.rj-sidebar');
      const collapseBtn = screen.getByRole('button', { name: 'Thu gọn thanh điều hướng' });
      expect(collapseBtn).toHaveAttribute('type', 'button');
      expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');
      expect(collapseBtn.getAttribute('aria-controls')).toBe(aside?.getAttribute('id'));
      expect(aside).toHaveClass('is-expanded');

      fireEvent.click(collapseBtn);

      const expandBtn = screen.getByRole('button', { name: 'Mở rộng thanh điều hướng' });
      expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
      expect(aside).toHaveClass('is-collapsed');

      fireEvent.click(expandBtn);

      expect(screen.getByRole('button', { name: 'Thu gọn thanh điều hướng' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(aside).toHaveClass('is-expanded');
    });

    it('persists desktop sidebar preference in localStorage only on user toggle and never on mount or theme toggle', () => {
      const { unmount } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <div>Nội dung</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(localStorage.length).toBe(0);

      fireEvent.click(screen.getByRole('switch', { name: 'Chế độ tối' }));
      expect(localStorage.length).toBe(0);

      fireEvent.click(screen.getByRole('button', { name: 'Thu gọn thanh điều hướng' }));
      expect(localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY)).toBe('true');
      unmount();

      // Remounting at >= 1280px restores the persisted collapsed preference synchronously
      const { container } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <div>Nội dung</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(screen.getByRole('button', { name: 'Mở rộng thanh điều hướng' })).toHaveAttribute(
        'aria-expanded',
        'false',
      );
      expect(container.querySelector('aside.rj-sidebar')).toHaveClass('is-collapsed');
    });

    it('honors stored expanded preference at 1024px tablet width on initial load', () => {
      localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, 'false');
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 1024,
      });

      const { container } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <div>HR</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(screen.getByRole('button', { name: 'Thu gọn thanh điều hướng' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(container.querySelector('aside.rj-sidebar')).toHaveClass('is-expanded');
    });

    it('falls back cleanly to viewport defaults when localStorage throws SecurityError/QuotaExceededError', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });

      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 1024,
      });

      const { container } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <div>Fallback</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const expandBtn = screen.getByRole('button', { name: 'Mở rộng thanh điều hướng' });
      expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
      expect(container.querySelector('aside.rj-sidebar')).toHaveClass('is-collapsed');

      fireEvent.click(expandBtn);
      expect(screen.getByRole('button', { name: 'Thu gọn thanh điều hướng' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(container.querySelector('aside.rj-sidebar')).toHaveClass('is-expanded');
    });

    it('renders M1a sidebar toggle as icon-only button with hover/focus tooltip and Escape dismiss in both expanded and collapsed states', () => {
      const { container } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <div>Nội dung</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      // Expanded state (1280px default): icon-only DOM, zero visible text, no duplicate aria-describedby
      const toggleBtn = screen.getByRole('button', { name: 'Thu gọn thanh điều hướng' });
      expect(toggleBtn.textContent).toBe('');
      expect(container.querySelector('.rj-sidebar-toggle-text')).not.toBeInTheDocument();
      expect(toggleBtn).not.toHaveAttribute('aria-describedby');
      const iconSvg = toggleBtn.querySelector('svg.rj-icon');
      expect(iconSvg).toBeInTheDocument();
      expect(iconSvg).toHaveAttribute('aria-hidden', 'true');

      // Keyboard focus opens tooltip in expanded state; Escape dismisses without moving focus
      act(() => {
        toggleBtn.focus();
      });
      expect(screen.getByRole('tooltip')).toHaveTextContent('Thu gọn thanh điều hướng');
      act(() => {
        fireEvent.keyDown(document, { key: 'Escape' });
      });
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      expect(toggleBtn).toHaveFocus();

      // Blur & hover in expanded state
      act(() => {
        toggleBtn.blur();
      });
      const toggleWrap = container.querySelector('.rj-sidebar-toggle-wrap')!;
      fireEvent.mouseEnter(toggleWrap);
      expect(screen.getByRole('tooltip')).toHaveTextContent('Thu gọn thanh điều hướng');
      fireEvent.mouseLeave(toggleWrap);
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

      // Collapse sidebar -> same button keeps single icon element (transformed via CSS), updates aria-label
      fireEvent.click(toggleBtn);
      const collapsedBtn = screen.getByRole('button', { name: 'Mở rộng thanh điều hướng' });
      expect(collapsedBtn).toBe(toggleBtn);
      expect(collapsedBtn).toHaveAttribute('aria-expanded', 'false');
      expect(collapsedBtn.querySelector('svg.rj-icon')).toBe(iconSvg);

      // Focus & hover tooltip in collapsed state + Escape dismiss
      act(() => {
        collapsedBtn.focus();
      });
      expect(screen.getByRole('tooltip')).toHaveTextContent('Mở rộng thanh điều hướng');
      act(() => {
        fireEvent.keyDown(document, { key: 'Escape' });
      });
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      expect(collapsedBtn).toHaveFocus();

      fireEvent.mouseEnter(toggleWrap);
      expect(screen.getByRole('tooltip')).toHaveTextContent('Mở rộng thanh điều hướng');
      fireEvent.mouseLeave(toggleWrap);
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('shows collapsed tooltip on hover and keyboard focus, dismisses on Escape without trapping focus, and shows Sắp ra mắt tooltip on disabled hover', () => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 1024,
      });

      const view = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('STAFF')}>
          <MemoryRouter initialEntries={['/staff']}>
            <SharedAppLayout roleBadgeClass="rj-role-staff" roleIcon="shield">
              <div>Nội dung</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const staffLink = screen.getByRole('link', { name: 'Hồ sơ ứng tuyển' });
      expect(staffLink).not.toHaveAttribute('title');

      // Keyboard focus opens tooltip with accessible aria-describedby
      act(() => {
        staffLink.focus();
      });
      const focusTooltip = screen.getByRole('tooltip');
      expect(focusTooltip).toHaveTextContent('Hồ sơ ứng tuyển');
      expect(staffLink).toHaveAttribute('aria-describedby', focusTooltip.getAttribute('id')!);

      // Escape closes tooltip without losing focus on the link
      act(() => {
        fireEvent.keyDown(document, { key: 'Escape' });
      });
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      expect(staffLink).toHaveFocus();

      // Blur dismisses tooltip as well
      fireEvent.focus(staffLink);
      expect(screen.getByRole('tooltip')).toHaveTextContent('Hồ sơ ứng tuyển');
      fireEvent.blur(staffLink);
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

      // Hover opens and leaves closes tooltip on enabled and disabled items
      fireEvent.mouseEnter(staffLink);
      expect(screen.getByRole('tooltip')).toHaveTextContent('Hồ sơ ứng tuyển');
      fireEvent.mouseLeave(staffLink);
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

      // Every STAFF item is live now, so the disabled tooltip is checked on the ADMIN shell.
      view.unmount();
      render(
        <AuthProvider initialToken="jwt" initialUser={createUser('ADMIN')}>
          <MemoryRouter initialEntries={['/admin']}>
            <SharedAppLayout roleBadgeClass="rj-role-admin" roleIcon="shield">
              <div>Nội dung</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );
      const disabledItem = screen.getByText('Quản trị').closest('[aria-disabled="true"]')!;
      fireEvent.mouseEnter(disabledItem);
      expect(screen.getByRole('tooltip')).toHaveTextContent('Quản trị — Sắp ra mắt');
      fireEvent.mouseLeave(disabledItem);
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('clears collapsed tooltip on programmatic Back/Forward navigation and keeps it closed when returning', () => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 1024,
      });

      render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter
            initialEntries={['/hr/applications/2', '/hr/applications/1']}
            initialIndex={1}
          >
            <Routes>
              <Route
                path="/hr/applications/:id"
                element={
                  <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
                    <LocationDisplay />
                    <HistoryNavigationControls />
                  </SharedAppLayout>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(screen.getByTestId('current-location')).toHaveTextContent('/hr/applications/1');
      const companyLink = screen.getByRole('link', { name: 'Công ty' });
      fireEvent.mouseEnter(companyLink);
      expect(screen.getByRole('tooltip')).toHaveTextContent('Công ty');

      fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
      expect(screen.getByTestId('current-location')).toHaveTextContent('/hr/applications/2');
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Tiến tới' }));
      expect(screen.getByTestId('current-location')).toHaveTextContent('/hr/applications/1');
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('clears collapsed tooltip on Back/Forward navigation with search and hash changes on the same pathname', () => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 1024,
      });

      render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter
            initialEntries={[
              '/hr/applications/1?tab=overview#top',
              '/hr/applications/1?tab=rounds#details',
            ]}
            initialIndex={1}
          >
            <Routes>
              <Route
                path="/hr/applications/:id"
                element={
                  <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
                    <LocationDisplay />
                    <HistoryNavigationControls />
                  </SharedAppLayout>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/hr/applications/1?tab=rounds#details',
      );
      expect(screen.getByRole('link', { name: 'Tuyển dụng' })).toHaveAttribute(
        'aria-current',
        'page',
      );

      const companyLink = screen.getByRole('link', { name: 'Công ty' });
      fireEvent.mouseEnter(companyLink);
      expect(screen.getByRole('tooltip')).toHaveTextContent('Công ty');

      fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/hr/applications/1?tab=overview#top',
      );
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Tuyển dụng' })).toHaveAttribute(
        'aria-current',
        'page',
      );

      fireEvent.click(screen.getByRole('button', { name: 'Tiến tới' }));
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/hr/applications/1?tab=rounds#details',
      );
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

      act(() => {
        companyLink.focus();
      });
      expect(screen.getByRole('tooltip')).toHaveTextContent('Công ty');

      fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/hr/applications/1?tab=overview#top',
      );
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Tiến tới' }));
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/hr/applications/1?tab=rounds#details',
      );
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('clears collapsed tooltip on viewport resize across 1024px -> 1440px -> 1024px', () => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 1024,
      });

      render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <div>Nội dung</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const companyLink = screen.getByRole('link', { name: 'Công ty' });
      fireEvent.mouseEnter(companyLink);
      expect(screen.getByRole('tooltip')).toHaveTextContent('Công ty');

      act(() => {
        Object.defineProperty(window, 'innerWidth', {
          configurable: true,
          writable: true,
          value: 1440,
        });
        window.dispatchEvent(new Event('resize'));
      });
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

      act(() => {
        Object.defineProperty(window, 'innerWidth', {
          configurable: true,
          writable: true,
          value: 1024,
        });
        window.dispatchEvent(new Event('resize'));
      });
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });
  });

  describe('375px Mobile Off-Canvas Drawer, Focus Trap, Scroll Lock & Return Focus', () => {
    it('opens drawer from header trigger, traps Tab/Shift+Tab, locks body scroll, closes on Escape/backdrop/navigation, and returns focus', async () => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 375,
      });

      const { container } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <LocationDisplay />
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const toggleBtn = screen.getByRole('button', { name: /Mở menu điều hướng/i });
      expect(toggleBtn).toHaveAttribute('type', 'button');
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      const controlsId = toggleBtn.getAttribute('aria-controls');
      expect(controlsId).toBeTruthy();

      const sidebar = document.getElementById(controlsId!);
      expect(sidebar).toBeInTheDocument();
      expect(sidebar).toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(document.body.style.overflow).toBe('');

      // Open drawer
      fireEvent.click(toggleBtn);
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
      expect(toggleBtn).toHaveAttribute('aria-label', 'Đóng menu điều hướng');
      expect(sidebar).not.toHaveAttribute('hidden');
      expect(sidebar).toHaveAttribute('role', 'dialog');
      expect(sidebar).toHaveAttribute('aria-modal', 'true');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');
      expect(document.body.style.overflow).toBe('');
      expect(container.querySelector('.rj-sidebar-backdrop.is-open')).toBeInTheDocument();

      // Focus moves inside drawer (close button)
      const closeBtn = screen.getByRole('button', { name: 'Đóng bảng điều hướng' });
      expect(closeBtn).toHaveFocus();

      // Focus trap: Shift+Tab from first element wraps to last link; Tab from last wraps to first
      fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
      const lastNavLink = screen.getByRole('link', { name: 'Báo cáo' });
      expect(lastNavLink).toHaveFocus();

      fireEvent.keyDown(document, { key: 'Tab' });
      expect(closeBtn).toHaveFocus();

      // Escape closes drawer, restores scroll, returns focus to header trigger
      act(() => {
        fireEvent.keyDown(document, { key: 'Escape' });
      });
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      expect(sidebar).toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(document.body.style.overflow).toBe('');
      expect(toggleBtn).toHaveFocus();

      // Re-open and close via backdrop click
      fireEvent.click(toggleBtn);
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');
      expect(document.body.style.overflow).toBe('');
      const backdrop = container.querySelector('.rj-sidebar-backdrop')!;
      fireEvent.click(backdrop);
      expect(sidebar).toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(document.body.style.overflow).toBe('');
      expect(toggleBtn).toHaveFocus();

      // Re-open and navigate via link -> auto-closes drawer and unlocks scroll
      fireEvent.click(toggleBtn);
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');
      expect(document.body.style.overflow).toBe('');
      const companyLink = screen.getByRole('link', { name: 'Công ty' });
      fireEvent.click(companyLink);
      await waitFor(() => {
        expect(screen.getByTestId('current-location')).toHaveTextContent('/hr/company');
      });
      expect(sidebar).toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(document.body.style.overflow).toBe('');
    });

    it('keeps mobile drawer closed across Back/Forward navigation on shared parameterized routes (/hr/applications/1 <-> /hr/applications/2)', () => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 375,
      });

      render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter
            initialEntries={['/hr/applications/2', '/hr/applications/1']}
            initialIndex={1}
          >
            <Routes>
              <Route
                path="/hr/applications/:id"
                element={
                  <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
                    <LocationDisplay />
                    <HistoryNavigationControls />
                  </SharedAppLayout>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(screen.getByTestId('current-location')).toHaveTextContent('/hr/applications/1');
      const toggleBtn = screen.getByRole('button', { name: /Mở menu điều hướng/i });
      const sidebar = document.getElementById(toggleBtn.getAttribute('aria-controls')!);
      expect(sidebar).toHaveAttribute('hidden');

      // Open mobile drawer at /hr/applications/1
      fireEvent.click(toggleBtn);
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
      expect(sidebar).not.toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');
      expect(document.body.style.overflow).toBe('');

      // Navigate back (navigate(-1)) to /hr/applications/2 -> drawer closes & unlocks scroll
      fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
      expect(screen.getByTestId('current-location')).toHaveTextContent('/hr/applications/2');
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      expect(sidebar).toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(document.body.style.overflow).toBe('');

      // Navigate forward (navigate(1)) back to /hr/applications/1 -> drawer MUST remain closed
      fireEvent.click(screen.getByRole('button', { name: 'Tiến tới' }));
      expect(screen.getByTestId('current-location')).toHaveTextContent('/hr/applications/1');
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      expect(sidebar).toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(document.body.style.overflow).toBe('');
    });

    it('closes mobile drawer and keeps it closed across Back/Forward navigation with search and hash changes on the same pathname', () => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 375,
      });

      render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter
            initialEntries={[
              '/hr/applications/1?tab=overview#top',
              '/hr/applications/1?tab=rounds#details',
            ]}
            initialIndex={1}
          >
            <Routes>
              <Route
                path="/hr/applications/:id"
                element={
                  <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
                    <LocationDisplay />
                    <HistoryNavigationControls />
                  </SharedAppLayout>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/hr/applications/1?tab=rounds#details',
      );
      const toggleBtn = screen.getByRole('button', { name: /Mở menu điều hướng/i });
      const sidebar = document.getElementById(toggleBtn.getAttribute('aria-controls')!);
      expect(sidebar).toHaveAttribute('hidden');

      fireEvent.click(toggleBtn);
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
      expect(sidebar).not.toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');
      expect(document.body.style.overflow).toBe('');

      fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/hr/applications/1?tab=overview#top',
      );
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      expect(sidebar).toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(document.body.style.overflow).toBe('');

      fireEvent.click(screen.getByRole('button', { name: 'Tiến tới' }));
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/hr/applications/1?tab=rounds#details',
      );
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      expect(sidebar).toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(document.body.style.overflow).toBe('');
    });

    it('yields Tab trap and Escape to a portaled aria-modal dialog when mobile drawer and dialog are open simultaneously', () => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 375,
      });

      render(
        <AuthProvider initialToken="jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <PortaledModalHost />
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const toggleBtn = screen.getByRole('button', { name: /Mở menu điều hướng/i });
      const sidebar = document.getElementById(toggleBtn.getAttribute('aria-controls')!)!;

      fireEvent.click(toggleBtn);
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

      const drawerCloseBtn = screen.getByRole('button', { name: 'Đóng bảng điều hướng' });
      expect(drawerCloseBtn).toHaveFocus();

      // Open a portaled aria-modal="true" dialog on top of the open drawer
      fireEvent.click(screen.getByRole('button', { name: 'Mở hộp thoại' }));

      const modalDialog = screen.getByRole('dialog', { name: 'Hộp thoại xác nhận' });
      expect(modalDialog.parentElement).toBe(document.body);
      expect(sidebar.contains(modalDialog)).toBe(false);
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

      const cancelBtn = within(modalDialog).getByRole('button', { name: 'Hủy bỏ' });
      const confirmBtn = within(modalDialog).getByRole('button', { name: 'Xác nhận' });
      expect(cancelBtn).toHaveFocus();

      // Pressing Tab inside the portaled dialog must NOT steal focus back to the drawer
      fireEvent.keyDown(document, { key: 'Tab' });
      expect(drawerCloseBtn).not.toHaveFocus();
      expect(modalDialog.contains(document.activeElement)).toBe(true);

      // Tab at last element of dialog wraps inside dialog rather than jumping to drawer
      confirmBtn.focus();
      fireEvent.keyDown(document, { key: 'Tab' });
      expect(cancelBtn).toHaveFocus();
      expect(drawerCloseBtn).not.toHaveFocus();

      // First Escape closes ONLY the top-most portaled dialog; drawer and scroll lock remain active
      act(() => {
        fireEvent.keyDown(document, { key: 'Escape' });
      });
      expect(screen.queryByRole('dialog', { name: 'Hộp thoại xác nhận' })).not.toBeInTheDocument();
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
      expect(sidebar).not.toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

      // Second Escape closes the drawer, removes scroll lock, and returns focus to the mobile toggle
      act(() => {
        fireEvent.keyDown(document, { key: 'Escape' });
      });
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      expect(sidebar).toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(toggleBtn).toHaveFocus();
    });
  });

  describe('Skip Link, Landmark Tab Order & Public Pages Without Sidebar', () => {
    it('renders skip link as first focusable element in tab order skip-link -> header -> sidebar -> main', () => {
      const { container } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('ADMIN')}>
          <MemoryRouter initialEntries={['/admin']}>
            <SharedAppLayout roleBadgeClass="rj-role-admin" roleIcon="shield">
              <div>Admin Dashboard</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const dashboard = container.querySelector('.rj-dashboard')!;
      const skipLink = screen.getByRole('link', { name: 'Bỏ qua tới nội dung chính' });
      expect(skipLink).toHaveAttribute('href', '#main-content');

      const main = screen.getByRole('main');
      expect(main).toHaveAttribute('id', 'main-content');
      expect(main).toHaveAttribute('tabindex', '-1');

      const header = container.querySelector('header.rj-dashboard-nav')!;
      const aside = container.querySelector('aside.rj-sidebar')!;
      const childrenOrder = Array.from(dashboard.children);
      expect(childrenOrder[0]).toBe(skipLink);
      expect(childrenOrder[1]).toBe(header);

      expect(
        skipLink.compareDocumentPosition(header) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(header.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(aside.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it.each(['/login', '/forgot-password', '/reset-password/test-token'])(
      'does not render sidebar navigation on public route %s',
      (publicRoute) => {
        render(
          <AuthProvider initialToken={null} initialUser={null}>
            <MemoryRouter initialEntries={[publicRoute]}>
              <AppRoutes />
            </MemoryRouter>
          </AuthProvider>,
        );

        expect(
          screen.queryByRole('navigation', { name: /Điều hướng theo vai trò/i }),
        ).not.toBeInTheDocument();
        expect(document.querySelector('aside.rj-sidebar')).not.toBeInTheDocument();
      },
    );

    it('does not render sidebar navigation on /change-password when mustChangePassword is true', async () => {
      render(
        <AuthProvider
          initialToken="temp-jwt"
          initialUser={createUser('HR', { mustChangePassword: true })}
        >
          <MemoryRouter initialEntries={['/change-password']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(
        await screen.findByRole('heading', { level: 1, name: /Đổi mật khẩu/i }, { timeout: 8000 }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('navigation', { name: /Điều hướng theo vai trò/i }),
      ).not.toBeInTheDocument();
      expect(document.querySelector('aside.rj-sidebar')).not.toBeInTheDocument();
    }, 15000);
  });

  describe('/candidate/jobs route & CandidateJobsPage', () => {
    it('renders CandidateJobsPage inside AppRoutes at /candidate/jobs for CANDIDATE', async () => {
      render(
        <AuthProvider initialToken="cand-jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/candidate/jobs']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(
        await screen.findByRole(
          'heading',
          { level: 1, name: /Việc làm gợi ý/i },
          { timeout: 5000 },
        ),
      ).toBeInTheDocument();
      expect(
        await screen.findByRole(
          'heading',
          { level: 2, name: /Việc làm phù hợp với bạn/i },
          { timeout: 5000 },
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Việc làm' })).toHaveAttribute(
        'aria-current',
        'page',
      );
    }, 15000);

    it('renders CandidateJobsPage directly with RoleHomeLayout and JobRecommendationsSection', async () => {
      render(
        <AuthProvider initialToken="cand-jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/candidate/jobs']}>
            <Routes>
              <Route path="/candidate/jobs" element={<CandidateJobsPage />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(
        await screen.findByRole(
          'heading',
          { level: 1, name: /Việc làm gợi ý/i },
          { timeout: 5000 },
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /^Rikkei Jobs$/i })).toHaveAttribute(
        'href',
        '/candidate',
      );
    });
  });

  describe('Explicit Logout Clearing', () => {
    it('clears session and navigates to /login with state=null (no from) when clicking Đăng Xuất', async () => {
      render(
        <AuthProvider initialToken="staff-jwt" initialUser={createUser('STAFF')}>
          <MemoryRouter initialEntries={['/staff']}>
            <LocationDisplay />
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(screen.getByTestId('current-location')).toHaveTextContent('/staff');

      fireEvent.click(await screen.findByRole('button', { name: /Đăng xuất/i }));

      expect(screen.getByTestId('current-location')).toHaveTextContent('/login');
      expect(screen.getByTestId('current-location-state')).toHaveTextContent('null');
    });

    it('bypasses startViewTransition and unmounts PersistentShell immediately on logout so header/sidebar never flash over /login', async () => {
      const originalStartVT = (document as unknown as Record<string, unknown>).startViewTransition;
      const startViewTransitionSpy = vi.fn((cb: () => void) => {
        cb();
        return {
          ready: Promise.resolve(),
          updateCallbackDone: Promise.resolve(),
          finished: Promise.resolve(),
        };
      });
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        writable: true,
        value: startViewTransitionSpy,
      });

      const unhandledRejections: unknown[] = [];
      const onRejection = (event: PromiseRejectionEvent) => {
        unhandledRejections.push(event.reason);
      };
      window.addEventListener('unhandledrejection', onRejection);

      try {
        render(
          <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR')}>
            <MemoryRouter initialEntries={['/hr']}>
              <LocationDisplay />
              <AppRoutes />
            </MemoryRouter>
          </AuthProvider>,
        );

        await waitFor(
          () => {
            expect(
              screen.getByRole('heading', { level: 1, name: /Điều phối tuyển dụng doanh nghiệp/i }),
            ).toBeInTheDocument();
          },
          { timeout: 8000 },
        );
        expect(document.querySelector('header.rj-dashboard-nav')).toBeInTheDocument();
        expect(document.querySelector('aside.rj-sidebar')).toBeInTheDocument();
        expect(document.querySelector('.rj-user-profile')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/i }));

        expect(startViewTransitionSpy).not.toHaveBeenCalled();
        expect(document.querySelector('header.rj-dashboard-nav')).not.toBeInTheDocument();
        expect(document.querySelector('aside.rj-sidebar')).not.toBeInTheDocument();
        expect(document.querySelector('.rj-user-profile')).not.toBeInTheDocument();
        expect(screen.getByTestId('current-location')).toHaveTextContent('/login');
        expect(screen.getByTestId('current-location-state')).toHaveTextContent('null');
        expect(screen.getByRole('heading', { level: 1, name: /^Đăng nhập$/i })).toBeInTheDocument();
        await Promise.resolve();
        expect(unhandledRejections).toHaveLength(0);
      } finally {
        window.removeEventListener('unhandledrejection', onRejection);
        Object.defineProperty(document, 'startViewTransition', {
          configurable: true,
          writable: true,
          value: originalStartVT,
        });
      }
    }, 15000);

    it('cascades sidebar items only on initial mount, renders sliding active indicator, and enables shared BrandMark transition', () => {
      const { container, unmount } = render(
        <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <div>Trang chủ</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(container.querySelectorAll('.rj-role-nav-item.is-cascading').length).toBeGreaterThan(
        0,
      );
      expect(container.querySelector('.rj-sidebar-active-indicator')).toBeInTheDocument();
      expect(container.querySelector('.rj-brand-mark--shared')).toBeInTheDocument();
      unmount();

      // Second mount simulates navigation to a sub-route — cascade must NOT replay
      const { container: secondContainer } = render(
        <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR')}>
          <MemoryRouter initialEntries={['/hr/recruitment']}>
            <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
              <div>Tuyển dụng</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(secondContainer.querySelectorAll('.rj-role-nav-item.is-cascading')).toHaveLength(0);
      expect(secondContainer.querySelector('.rj-sidebar-active-indicator')).toBeInTheDocument();
    });

    it('keeps header, sidebar, and sidebar link focus mounted across protected route navigation in AppRoutes', async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
      } as unknown as Response);

      try {
        const { container } = render(
          <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR')}>
            <MemoryRouter initialEntries={['/hr']}>
              <LocationDisplay />
              <AppRoutes />
            </MemoryRouter>
          </AuthProvider>,
        );

        await waitFor(
          () => {
            expect(
              screen.getByRole('heading', { level: 1, name: /Điều phối tuyển dụng doanh nghiệp/i }),
            ).toBeInTheDocument();
          },
          { timeout: 8000 },
        );

        const initialHeader = container.querySelector('header.rj-dashboard-nav');
        const initialSidebar = container.querySelector('aside.rj-sidebar');
        const recruitmentLink = screen.getByRole('link', { name: 'Tuyển dụng' });
        recruitmentLink.focus();
        expect(recruitmentLink).toHaveFocus();

        fireEvent.click(recruitmentLink);

        await waitFor(
          () => {
            expect(screen.getByTestId('current-location')).toHaveTextContent('/hr/recruitment');
            expect(
              screen.getByRole('heading', { name: 'Quản lý quy trình tuyển dụng' }),
            ).toBeInTheDocument();
          },
          { timeout: 8000 },
        );

        expect(container.querySelector('header.rj-dashboard-nav')).toBe(initialHeader);
        expect(container.querySelector('aside.rj-sidebar')).toBe(initialSidebar);
        expect(screen.getByRole('link', { name: 'Tuyển dụng' })).toBe(recruitmentLink);
        expect(recruitmentLink).toHaveFocus();
        expect(recruitmentLink).toHaveAttribute('aria-current', 'page');
      } finally {
        globalThis.fetch = originalFetch;
      }
    }, 15000);

    it('shrinks collapsed desktop sidebar cleanly without clipping tooltips and prevents .rj-control-tooltip from intercepting theme-switch clicks', () => {
      const rules = parseCssLeafRules(readFrontendSrcFile('features/identity/styles/identity.css'));

      const desktopSidebar = rules.find(
        (rule) =>
          rule.atContext.length === 0 && selectorParts(rule.selector).includes('.rj-sidebar'),
      );
      expect(desktopSidebar).toBeDefined();
      expect(desktopSidebar?.declarations).toMatch(/min-width\s*:\s*0/);
      expect(desktopSidebar?.declarations).not.toMatch(/overflow\s*:\s*hidden/);

      const collapsedSidebar = rules.find(
        (rule) =>
          rule.atContext.length === 0 &&
          selectorParts(rule.selector).includes('.rj-sidebar.is-collapsed'),
      );
      expect(collapsedSidebar).toBeDefined();
      expect(collapsedSidebar?.declarations).toMatch(/min-width\s*:\s*0/);
      expect(collapsedSidebar?.declarations).toMatch(
        /max-width\s*:\s*var\(--rj-sidebar-width-collapsed\)/,
      );

      const soonBadge = rules.find(
        (rule) =>
          rule.atContext.length === 0 &&
          selectorParts(rule.selector).includes('.rj-role-nav-soon') &&
          /overflow\s*:\s*hidden/i.test(rule.declarations),
      );
      expect(soonBadge).toBeDefined();

      const collapsedSoonRules = rules.filter(
        (rule) =>
          rule.atContext.length === 0 &&
          selectorParts(rule.selector).includes('.rj-sidebar.is-collapsed .rj-role-nav-soon'),
      );
      expect(collapsedSoonRules.length).toBeGreaterThan(0);
      expect(collapsedSoonRules.some((r) => /margin-left\s*:\s*0/.test(r.declarations))).toBe(true);

      const controlTooltip = rules.find(
        (rule) =>
          rule.atContext.length === 0 &&
          selectorParts(rule.selector).includes('.rj-control-tooltip') &&
          /pointer-events\s*:/i.test(rule.declarations),
      );
      expect(controlTooltip).toBeDefined();
      expect(controlTooltip?.declarations).toMatch(/pointer-events\s*:\s*none/);
      expect(controlTooltip?.declarations).not.toMatch(/pointer-events\s*:\s*auto/);

      const controlTooltipBridge = rules.find(
        (rule) =>
          rule.atContext.length === 0 &&
          selectorParts(rule.selector).includes('.rj-control-tooltip::before'),
      );
      expect(controlTooltipBridge).toBeDefined();
      expect(controlTooltipBridge?.declarations).toMatch(/pointer-events\s*:\s*none/);
    });

    it('F8 regression: enforces >= 44px (2.75rem) nav-item target height at <= 1023px and coarse pointers (covering 768px collapsed sidebar)', () => {
      const rules = parseCssLeafRules(readFrontendSrcFile('features/identity/styles/identity.css'));

      const tabletDenseNavRule = rules.find(
        (rule) =>
          rule.atContext.some(
            (ctx) => /max-width\s*:\s*1023px/.test(ctx) && /pointer\s*:\s*coarse/.test(ctx),
          ) &&
          selectorParts(rule.selector).includes(".rj-dashboard[data-density='dense']") &&
          /--rj-density-nav-item-min-h\s*:\s*2\.75rem/.test(rule.declarations),
      );
      expect(tabletDenseNavRule).toBeDefined();

      // Defect #1: Dense desktop sidebar nav links must compute to 34px (2.428571rem at 14px root), never 31.5px (2.25rem)
      const desktopDenseNavRule = rules.find(
        (rule) =>
          rule.atContext.length === 0 &&
          selectorParts(rule.selector).includes(".rj-dashboard[data-density='dense']") &&
          /--rj-density-nav-item-min-h\s*:/.test(rule.declarations),
      );
      expect(desktopDenseNavRule).toBeDefined();
      expect(desktopDenseNavRule?.declarations).toMatch(
        /--rj-density-nav-item-min-h\s*:\s*2\.428571rem/,
      );

      // Defect #2: TopNav links/buttons must reach >= 44px (2.75rem) on <= 1023px & coarse pointers, and 34px on 14px desktop
      const desktopTopnavLinkRule = rules.find(
        (rule) =>
          rule.atContext.length === 0 &&
          selectorParts(rule.selector).includes('.rj-topnav-link') &&
          /min-height\s*:/.test(rule.declarations),
      );
      expect(desktopTopnavLinkRule?.declarations).toMatch(/min-height\s*:\s*2\.428571rem/);

      const mobileTopnavTargetRule = rules.find(
        (rule) =>
          rule.atContext.some(
            (ctx) => /max-width\s*:\s*1023px/.test(ctx) && /pointer\s*:\s*coarse/.test(ctx),
          ) &&
          selectorParts(rule.selector).includes('.rj-topnav-link') &&
          selectorParts(rule.selector).includes('.rj-topnav-more-btn') &&
          selectorParts(rule.selector).includes('.rj-topnav-more-link'),
      );
      expect(mobileTopnavTargetRule).toBeDefined();
      expect(mobileTopnavTargetRule?.declarations).toMatch(/min-height\s*:\s*2\.75rem/);

      const toggleRule = rules.find(
        (rule) =>
          rule.atContext.length === 0 &&
          selectorParts(rule.selector).includes('.rj-sidebar-toggle'),
      );
      expect(toggleRule).toBeDefined();
      expect(toggleRule?.declarations).toMatch(/width\s*:\s*2\.75rem/);
      expect(toggleRule?.declarations).toMatch(/height\s*:\s*2\.75rem/);
    });
  });
});
