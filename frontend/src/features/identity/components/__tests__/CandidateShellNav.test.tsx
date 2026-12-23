import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../../App';
import { useScrollLock } from '../../../../shared/hooks/useScrollLock';
import { resetMotionRegistry } from '../../../../shared/utils/motion';
import { preloadRouteForPath } from '../../../../shared/utils/routeLazy';
import { resetScrollLockForTests } from '../../../../shared/utils/scrollLock';
import { AuthProvider } from '../../context/AuthContext';
import { type RoleMenuItem } from '../../config/roleMenuConfig';
import { type UserDto } from '../../types';
import { SharedAppLayout } from '../SharedAppLayout';
import { TopNav } from '../TopNav';

const createUser = (role: string, overrides: Partial<UserDto> = {}): UserDto => ({
  id: 202,
  email: `${role.toLowerCase()}@rikkei.vn`,
  fullName: 'Nguyễn Minh Anh',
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
      <div data-testid="nav-current-location">{`${location.pathname}${location.search}${location.hash}`}</div>
    </div>
  );
};

const HistoryControls = () => {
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

describe('D2 Candidate Shell Navigation (TopNav, MobileBottomNav, MobileDrawer)', () => {
  const originalInnerWidth = window.innerWidth;

  beforeAll(async () => {
    await Promise.all([
      preloadRouteForPath('/candidate'),
      preloadRouteForPath('/candidate/gap-analysis'),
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
      value: 1536,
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

  it.each([1536, 1280, 1024, 768, 375])(
    'never renders aside.rj-sidebar for CANDIDATE at %dpx',
    (width) => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: width,
      });

      const { container } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/candidate']}>
            <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
              <div>Trang ứng viên</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(container.querySelector('aside.rj-sidebar')).not.toBeInTheDocument();
      expect(container.textContent).not.toMatch(/Console Nhân viên|Hệ thống Component/i);
    },
  );

  it.each([1536, 1280, 1024])(
    'renders horizontal TopNav for CANDIDATE at desktop %dpx with exact menu items and disabled Trợ lý AI',
    (width) => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: width,
      });

      const { container } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/candidate/jobs/9']}>
            <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
              <LocationDisplay />
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(container.querySelector('aside.rj-sidebar')).not.toBeInTheDocument();
      expect(container.querySelector('.rj-topnav')).toBeInTheDocument();
      expect(container.querySelector('.rj-mobile-bottom-nav')).not.toBeInTheDocument();

      const nav = screen.getByRole('navigation', { name: /Điều hướng theo vai trò/i });
      const enabledLinks = within(nav)
        .getAllByRole('link')
        .filter((el) => el.getAttribute('aria-disabled') !== 'true');
      expect(enabledLinks.map((el) => el.textContent)).toEqual([
        'Trang chủ',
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
      ]);
      expect(enabledLinks[0]).toHaveAttribute('href', '/candidate');
      expect(screen.getByRole('link', { name: 'Việc làm' })).toHaveAttribute(
        'aria-current',
        'page',
      );

      const disabledAi = within(nav).getByText('Trợ lý AI').closest('[aria-disabled="true"]');
      expect(disabledAi).toBeInTheDocument();
      expect(disabledAi).toHaveAttribute('tabindex', '-1');
      expect(disabledAi).toHaveTextContent('Sắp ra mắt');
      fireEvent.click(disabledAi!);
      fireEvent.keyDown(disabledAi!, { key: 'Enter' });
      expect(screen.getByTestId('nav-current-location')).toHaveTextContent('/candidate/jobs/9');
    },
  );

  it.each([375, 768])(
    'renders compact header, MobileBottomNav, and focus-trapped MobileDrawer for CANDIDATE at %dpx',
    async (width) => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: width,
      });

      const { container } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={['/candidate']}>
            <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
              <LocationDisplay />
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(container.querySelector('aside.rj-sidebar')).not.toBeInTheDocument();
      expect(container.querySelector('.rj-topnav')).not.toBeInTheDocument();
      expect(container.querySelector('.rj-nav-top--candidate-mobile')).toBeInTheDocument();

      const bottomNav = container.querySelector('nav.rj-mobile-bottom-nav') as HTMLElement;
      expect(bottomNav).toBeInTheDocument();
      const bottomLinks = within(bottomNav).getAllByRole('link');
      expect(bottomLinks.map((el) => el.textContent)).toEqual([
        'Trang chủ',
        'Việc làm',
        'Ứng tuyển',
        'Hồ sơ',
      ]);
      expect(within(bottomNav).getByRole('link', { name: 'Trang chủ' })).toHaveAttribute(
        'aria-current',
        'page',
      );

      const moreBtn = within(bottomNav).getByRole('button', { name: 'Thêm' });
      expect(moreBtn).toHaveAttribute('aria-expanded', 'false');
      expect(moreBtn).toHaveAttribute('aria-haspopup', 'dialog');
      const drawerId = moreBtn.getAttribute('aria-controls');
      expect(drawerId).toBeTruthy();

      const drawerEl = document.getElementById(drawerId!)!;
      expect(drawerEl).toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();

      // Open drawer
      fireEvent.click(moreBtn);
      expect(moreBtn).toHaveAttribute('aria-expanded', 'true');
      expect(drawerEl).not.toHaveAttribute('hidden');
      expect(drawerEl).toHaveAttribute('role', 'dialog');
      expect(drawerEl).toHaveAttribute('aria-modal', 'true');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');
      expect(document.body.style.overflow).toBe('');

      // Focus moves to close button inside drawer
      const closeBtn = within(drawerEl).getByRole('button', { name: 'Đóng menu mở rộng' });
      expect(closeBtn).toHaveFocus();

      // Drawer contains secondary items and Logout
      expect(within(drawerEl).getByRole('link', { name: 'Lộ trình' })).toHaveAttribute(
        'href',
        '/candidate/gap-analysis',
      );
      expect(within(drawerEl).getByRole('link', { name: 'Thực tập IOC' })).toHaveAttribute(
        'href',
        '/candidate/internships',
      );
      const aiItem = within(drawerEl).getByText('Trợ lý AI').closest('[aria-disabled="true"]');
      expect(aiItem).toBeInTheDocument();
      expect(aiItem).toHaveTextContent('Sắp ra mắt');
      const logoutBtn = within(drawerEl).getByRole('button', { name: /Đăng xuất/i });
      expect(logoutBtn).toBeInTheDocument();

      // Focus trap: Shift+Tab from first wraps to last (logout); Tab from last wraps to close button
      fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
      expect(logoutBtn).toHaveFocus();

      fireEvent.keyDown(document, { key: 'Tab' });
      expect(closeBtn).toHaveFocus();

      // Escape closes drawer, unlocks scroll, returns focus to Thêm button
      act(() => {
        fireEvent.keyDown(document, { key: 'Escape' });
      });
      expect(moreBtn).toHaveAttribute('aria-expanded', 'false');
      expect(drawerEl).toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(moreBtn).toHaveFocus();

      // Backdrop click closes drawer and returns focus
      fireEvent.click(moreBtn);
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');
      const backdrop = document.querySelector('.rj-mobile-drawer-backdrop') as HTMLElement;
      expect(backdrop).toBeInTheDocument();
      expect(backdrop.parentElement).toBe(document.body);
      expect(drawerEl.parentElement).toBe(document.body);
      fireEvent.click(backdrop);
      expect(drawerEl).toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(moreBtn).toHaveFocus();

      // Navigating via drawer link auto-closes drawer and unlocks scroll
      fireEvent.click(moreBtn);
      fireEvent.click(within(drawerEl).getByRole('link', { name: 'Lộ trình' }));
      await waitFor(
        () => {
          expect(screen.getByTestId('nav-current-location')).toHaveTextContent(
            '/candidate/gap-analysis',
          );
        },
        { timeout: 5000 },
      );
      expect(drawerEl).toHaveAttribute('hidden');
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
    },
  );

  it('closes Candidate MobileDrawer on Back/Forward navigation and yields to portaled aria-modal dialogs', () => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 375,
    });

    render(
      <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
        <MemoryRouter initialEntries={['/candidate/jobs/2', '/candidate/jobs/1']} initialIndex={1}>
          <Routes>
            <Route
              path="/candidate/jobs/:jobId"
              element={
                <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
                  <LocationDisplay />
                  <HistoryControls />
                  <PortaledModalHost />
                </SharedAppLayout>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    const moreBtn = screen.getByRole('button', { name: 'Thêm' });
    const drawerEl = document.getElementById(moreBtn.getAttribute('aria-controls')!)!;

    // Open drawer, then open portaled modal -> Escape closes modal first, then drawer
    fireEvent.click(moreBtn);
    expect(drawerEl).not.toHaveAttribute('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Mở hộp thoại' }));

    const modalDialog = screen.getByRole('dialog', { name: 'Hộp thoại xác nhận' });
    expect(modalDialog).toBeInTheDocument();
    const cancelBtn = within(modalDialog).getByRole('button', { name: 'Hủy bỏ' });
    expect(cancelBtn).toHaveFocus();

    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog', { name: 'Hộp thoại xác nhận' })).not.toBeInTheDocument();
    expect(drawerEl).not.toHaveAttribute('hidden');
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

    // Back navigation closes drawer and keeps it closed on Forward
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    expect(screen.getByTestId('nav-current-location')).toHaveTextContent('/candidate/jobs/2');
    expect(drawerEl).toHaveAttribute('hidden');
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Tiến tới' }));
    expect(screen.getByTestId('nav-current-location')).toHaveTextContent('/candidate/jobs/1');
    expect(drawerEl).toHaveAttribute('hidden');
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
  });

  it('logs out from MobileDrawer on mobile and redirects to /login without leaving scroll lock', () => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 375,
    });

    render(
      <AuthProvider initialToken="cand-jwt" initialUser={createUser('CANDIDATE')}>
        <MemoryRouter initialEntries={['/candidate']}>
          <LocationDisplay />
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    const moreBtn = screen.getByRole('button', { name: 'Thêm' });
    fireEvent.click(moreBtn);
    const drawerEl = document.getElementById(moreBtn.getAttribute('aria-controls')!)!;
    fireEvent.click(within(drawerEl).getByRole('button', { name: /Đăng xuất/i }));

    expect(screen.getByTestId('nav-current-location')).toHaveTextContent('/login');
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
  });

  it.each([
    {
      role: 'HR',
      homePath: '/hr',
      expected: ['Công ty', 'JD', 'Tuyển dụng', 'Lịch phỏng vấn', 'Thực tập sinh'],
    },
    {
      role: 'STAFF',
      homePath: '/staff',
      expected: [
        'Hồ sơ ứng tuyển',
        'Đồng bộ dữ liệu',
        'Duyệt hồ sơ',
        'Duyệt JD',
        'Doanh nghiệp',
        'Ghép thực tập',
        'Báo cáo',
      ],
    },
    { role: 'MENTOR', homePath: '/mentor', expected: ['Cần đánh giá'] },
    { role: 'ADMIN', homePath: '/admin', expected: ['Cấu hình AI', 'Nhật ký AI', 'Quản trị'] },
  ])(
    'keeps ConsoleSidebar (aside.rj-sidebar) for $role with all menu items',
    ({ role, homePath, expected }) => {
      const { container } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser(role)}>
          <MemoryRouter initialEntries={[homePath]}>
            <SharedAppLayout roleBadgeClass={`rj-role-${role.toLowerCase()}`} roleIcon="briefcase">
              <div>Console</div>
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const aside = container.querySelector('aside.rj-sidebar');
      expect(aside).toBeInTheDocument();
      expect(container.querySelector('.rj-topnav')).not.toBeInTheDocument();
      expect(container.querySelector('.rj-mobile-bottom-nav')).not.toBeInTheDocument();

      expected.forEach((label) => {
        expect(aside).toHaveTextContent(label);
      });
    },
  );

  describe('TopNav overflow behavior', () => {
    const sampleItems: readonly RoleMenuItem[] = [
      { id: 'role-home', label: 'Trang chủ', path: '/candidate', icon: 'home' },
      { id: 'candidate-skills', label: 'Hồ sơ', path: '/candidate/skills', icon: 'user' },
      { id: 'candidate-jobs', label: 'Việc làm', path: '/candidate/jobs', icon: 'briefcase' },
      {
        id: 'candidate-applications',
        label: 'Ứng tuyển',
        path: '/candidate/applications',
        icon: 'file-check',
      },
      { id: 'candidate-gap', label: 'Lộ trình', path: '/candidate/gap-analysis', icon: 'sparkles' },
      {
        id: 'candidate-internships',
        label: 'Thực tập IOC',
        path: '/candidate/internships',
        icon: 'graduation-cap',
      },
      {
        id: 'candidate-ai',
        label: 'Trợ lý AI',
        icon: 'network',
        disabled: true,
        comingSoonLabel: 'Sắp ra mắt',
      },
    ];

    it('keeps all 7 items visible without "Thêm" dropdown when horizontal space is sufficient', () => {
      const clientWidthSpy = vi
        .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
        .mockImplementation(function (this: HTMLElement) {
          if (this.classList.contains('rj-topnav') || this.classList.contains('rj-topnav-list')) {
            return 800;
          }
          return 0;
        });
      const scrollWidthSpy = vi
        .spyOn(HTMLElement.prototype, 'scrollWidth', 'get')
        .mockImplementation(function (this: HTMLElement) {
          if (this.classList.contains('rj-topnav-list')) {
            return 640;
          }
          return 0;
        });

      render(
        <MemoryRouter initialEntries={['/candidate']}>
          <TopNav
            items={sampleItems}
            activeItemId="role-home"
            onNavigate={vi.fn()}
            onPreload={vi.fn()}
          />
        </MemoryRouter>,
      );

      expect(screen.queryByRole('button', { name: 'Thêm' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Thực tập IOC' })).toBeInTheDocument();
      expect(screen.getByText('Trợ lý AI')).toBeInTheDocument();

      clientWidthSpy.mockRestore();
      scrollWidthSpy.mockRestore();
    });

    it('moves trailing items into "Thêm" dropdown only when TopNav overflows and restores them on resize', () => {
      let availableNavWidth = 420;

      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        if (this.classList.contains('rj-topnav') || this.classList.contains('rj-topnav-list')) {
          return availableNavWidth;
        }
        return 0;
      });
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        if (this.classList.contains('rj-topnav-list')) {
          // Each visible item ~100px; overflow stops once <= availableNavWidth
          const itemCount = this.querySelectorAll(':scope > li').length;
          return itemCount * 100;
        }
        return 0;
      });

      const onNavigate = vi.fn((event: React.MouseEvent<HTMLAnchorElement>) => {
        event.preventDefault();
      });

      render(
        <MemoryRouter initialEntries={['/candidate/internships']}>
          <TopNav
            items={sampleItems}
            activeItemId="candidate-internships"
            onNavigate={onNavigate}
            onPreload={vi.fn()}
          />
        </MemoryRouter>,
      );

      const moreBtn = screen.getByRole('button', { name: 'Thêm' });
      expect(moreBtn).toHaveAttribute('aria-haspopup', 'menu');
      expect(moreBtn).toHaveAttribute('aria-expanded', 'false');
      expect(moreBtn).toHaveClass('is-active');
      expect(screen.queryByRole('link', { name: 'Thực tập IOC' })).not.toBeInTheDocument();

      // Open dropdown -> shows overflow items including active Thực tập IOC and disabled Trợ lý AI
      fireEvent.click(moreBtn);
      expect(moreBtn).toHaveAttribute('aria-expanded', 'true');
      const menu = screen.getByRole('menu', { name: 'Mục điều hướng bổ sung' });
      expect(within(menu).getByRole('menuitem', { name: 'Thực tập IOC' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(
        within(menu).getByText('Trợ lý AI').closest('[aria-disabled="true"]'),
      ).toHaveTextContent('Sắp ra mắt');

      // Escape closes menu and restores focus to Thêm button
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(moreBtn).toHaveAttribute('aria-expanded', 'false');
      expect(moreBtn).toHaveFocus();
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();

      // Clicking an overflow menuitem invokes onNavigate and closes menu
      fireEvent.click(moreBtn);
      fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Lộ trình' }));
      expect(onNavigate).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();

      // Widen viewport -> all 7 items restore cleanly and Thêm button disappears
      act(() => {
        availableNavWidth = 900;
        window.dispatchEvent(new Event('resize'));
      });
      expect(screen.queryByRole('button', { name: 'Thêm' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Thực tập IOC' })).toBeInTheDocument();
      expect(screen.getByText('Trợ lý AI')).toBeInTheDocument();
    });

    it.each([
      { path: '/candidate/profile', id: 'candidate-profile', label: 'Hồ sơ của tôi' },
      { path: '/candidate/portfolio', id: 'candidate-portfolio', label: 'Portfolio' },
      { path: '/candidate/interviews', id: 'candidate-interviews', label: 'Lịch phỏng vấn' },
      { path: '/candidate/offers', id: 'candidate-offers', label: 'Offer' },
    ])(
      'marks $label active on TopNav desktop and inside TopNav overflow menu for $path',
      ({ path, id, label }) => {
        Object.defineProperty(window, 'innerWidth', {
          configurable: true,
          writable: true,
          value: 1536,
        });

        render(
          <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
            <MemoryRouter initialEntries={[path]}>
              <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
                <LocationDisplay />
              </SharedAppLayout>
            </MemoryRouter>
          </AuthProvider>,
        );

        const activeLink = screen.getByRole('link', { name: label });
        expect(activeLink).toHaveAttribute('aria-current', 'page');
        expect(activeLink).toHaveClass('is-active');

        const overflowItems: readonly RoleMenuItem[] = [
          ...sampleItems.slice(0, 4),
          {
            id: 'candidate-profile',
            label: 'Hồ sơ của tôi',
            path: '/candidate/profile',
            icon: 'user',
          },
          {
            id: 'candidate-portfolio',
            label: 'Portfolio',
            path: '/candidate/portfolio',
            icon: 'briefcase',
          },
          {
            id: 'candidate-interviews',
            label: 'Lịch phỏng vấn',
            path: '/candidate/interviews',
            icon: 'calendar',
          },
          {
            id: 'candidate-offers',
            label: 'Offer',
            path: '/candidate/offers',
            icon: 'mail',
          },
        ];
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
          this: HTMLElement,
        ) {
          if (this.classList.contains('rj-topnav') || this.classList.contains('rj-topnav-list')) {
            return 360;
          }
          return 0;
        });
        vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (
          this: HTMLElement,
        ) {
          if (this.classList.contains('rj-topnav-list')) {
            return this.querySelectorAll(':scope > li').length * 120;
          }
          return 0;
        });

        const { container } = render(
          <MemoryRouter initialEntries={[path]}>
            <TopNav
              items={overflowItems}
              activeItemId={id}
              onNavigate={vi.fn()}
              onPreload={vi.fn()}
            />
          </MemoryRouter>,
        );
        const overflowMoreBtn = within(container).getByRole('button', { name: 'Thêm' });
        expect(overflowMoreBtn).toHaveClass('is-active');
        fireEvent.click(overflowMoreBtn);
        const menu = within(container).getByRole('menu', { name: 'Mục điều hướng bổ sung' });
        expect(within(menu).getByRole('menuitem', { name: label })).toHaveAttribute(
          'aria-current',
          'page',
        );
      },
    );
  });

  it.each([
    { path: '/candidate/profile', label: 'Hồ sơ của tôi' },
    { path: '/candidate/portfolio', label: 'Portfolio' },
    { path: '/candidate/interviews', label: 'Lịch phỏng vấn' },
    { path: '/candidate/offers', label: 'Offer' },
  ])(
    'marks MobileBottomNav "Thêm" active when drawer is closed and highlights $label inside MobileDrawer for $path',
    ({ path, label }) => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 375,
      });

      const { container } = render(
        <AuthProvider initialToken="jwt" initialUser={createUser('CANDIDATE')}>
          <MemoryRouter initialEntries={[path]}>
            <SharedAppLayout roleBadgeClass="rj-role-candidate" roleIcon="user">
              <LocationDisplay />
            </SharedAppLayout>
          </MemoryRouter>
        </AuthProvider>,
      );

      const bottomNav = container.querySelector('nav.rj-mobile-bottom-nav') as HTMLElement;
      expect(bottomNav).toBeInTheDocument();
      within(bottomNav)
        .getAllByRole('link')
        .forEach((link) => {
          expect(link).not.toHaveAttribute('aria-current', 'page');
          expect(link).not.toHaveClass('is-active');
        });

      const moreBtn = within(bottomNav).getByRole('button', { name: 'Thêm' });
      expect(moreBtn).toHaveAttribute('aria-expanded', 'false');
      expect(moreBtn).toHaveClass('is-active');

      fireEvent.click(moreBtn);
      const drawerEl = document.getElementById(moreBtn.getAttribute('aria-controls')!)!;
      const drawerLink = within(drawerEl).getByRole('link', { name: label });
      expect(drawerLink).toHaveAttribute('aria-current', 'page');
      expect(drawerLink).toHaveClass('is-active');
    },
  );
});
