import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../shared/api/auth';
import { resetMotionRegistry } from '../../../shared/utils/motion';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import {
  isInDesktopScaleQuery,
  parseCssLeafRules,
  readFrontendSrcFile,
  selectorParts,
} from '../../../shared/styles/__tests__/cssRuleParser';
import { recruitmentApi } from '../api/recruitmentApi';
import { StaffApplicationsPage } from '../pages/StaffApplicationsPage';
import type { StaffApplicationSummaryResponse } from '../types';

const staffUser: UserDto = {
  id: 5,
  email: 'staff1@rikkeijobs.test',
  fullName: 'Phạm Thu Hà',
  role: 'STAFF',
  companyId: null,
  status: 'ACTIVE',
  mustChangePassword: false,
};

const sampleStaffApps: readonly StaffApplicationSummaryResponse[] = [
  {
    id: 301,
    jobId: 12,
    jobTitle: 'Backend Java Developer',
    companyId: 2,
    companyName: 'Rikkei Digital',
    candidateUserId: 15,
    candidateName: 'Nguyễn Văn An',
    candidateEmail: 'an@rikkeijobs.test',
    status: 'INTERVIEW',
    roundCount: 2,
    matchScore: 88,
    createdAt: '2026-11-12T08:00:00Z',
    updatedAt: '2026-11-15T10:00:00Z',
  },
];

const LocationEcho = () => {
  const location = useLocation();
  return <div data-testid="staff-location-echo">{location.pathname}</div>;
};

describe('StaffApplicationsPage', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.restoreAllMocks();
    resetMotionRegistry();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    const actWarnings = consoleErrorSpy.mock.calls
      .map((args: unknown[]) => args.map(String).join(' '))
      .filter((msg: string) => /act\(/i.test(msg) || /not wrapped in act/i.test(msg));
    expect(actWarnings).toEqual([]);
    consoleErrorSpy.mockRestore();
    vi.restoreAllMocks();
  });

  it('loads 1-based page=1 size=20 with single h1, ellipsis cells, and localized labels', async () => {
    const listSpy = vi.spyOn(recruitmentApi, 'listStaffApplications').mockResolvedValueOnce({
      items: sampleStaffApps,
      page: 1,
      size: 20,
      totalItems: 22,
      totalPages: 2,
    });

    const { container } = render(
      <AuthProvider initialToken="jwt" initialUser={staffUser}>
        <MemoryRouter initialEntries={['/staff/applications']}>
          <Routes>
            <Route path="/staff/applications" element={<StaffApplicationsPage />} />
            <Route path="/staff/applications/:id" element={<LocationEcho />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    const main = container.querySelector('main') as HTMLElement;
    expect(within(main).getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(await within(main).findByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(within(main).getByText('Nguyễn Văn An')).toHaveClass('rec-cell-ellipsis');
    expect(within(main).getByText('Nguyễn Văn An')).toHaveAttribute('title', 'Nguyễn Văn An');
    expect(within(main).getByText('an@rikkeijobs.test')).toHaveClass('rec-cell-ellipsis');
    expect(within(main).getByText('an@rikkeijobs.test')).toHaveAttribute(
      'title',
      'an@rikkeijobs.test',
    );
    expect(within(main).getByText('Backend Java Developer')).toHaveClass('rec-cell-ellipsis');
    expect(within(main).getByText('Backend Java Developer')).toHaveAttribute(
      'title',
      'Backend Java Developer',
    );
    expect(within(main).getByText('Rikkei Digital')).toHaveClass('rec-cell-ellipsis');
    expect(within(main).getByText('Rikkei Digital')).toHaveAttribute('title', 'Rikkei Digital');
    expect(within(main).getByText('88%')).toBeInTheDocument();
    expect(within(main).getByText('2 vòng')).toBeInTheDocument();
    expect(
      within(main).getByRole('columnheader', { name: 'Tiến độ / Ngày nộp' }),
    ).toBeInTheDocument();
    expect(within(main).getAllByRole('columnheader')).toHaveLength(8);
    expect(within(main).getByRole('link', { name: 'Chi tiết hồ sơ #301' })).toHaveAttribute(
      'href',
      '/staff/applications/301',
    );
    expect(within(main).getByText('Trang 1 / 2')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\b(STAFF|INTERVIEW)\b/);

    expect(listSpy).toHaveBeenNthCalledWith(
      1,
      { companyId: undefined, jobId: undefined, status: '', page: 1, size: 20 },
      expect.any(AbortSignal),
    );
  });

  it('validates positive numeric filters and blocks invalid submit', async () => {
    const listSpy = vi.spyOn(recruitmentApi, 'listStaffApplications').mockResolvedValueOnce({
      items: sampleStaffApps,
      page: 1,
      size: 20,
      totalItems: 22,
      totalPages: 2,
    });

    const { container } = render(
      <AuthProvider initialToken="jwt" initialUser={staffUser}>
        <MemoryRouter initialEntries={['/staff/applications']}>
          <StaffApplicationsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const main = container.querySelector('main') as HTMLElement;
    expect(await within(main).findByText('Nguyễn Văn An')).toBeInTheDocument();

    const form = container.querySelector('form') as HTMLElement;
    const companyInput = within(form).getByLabelText('Mã doanh nghiệp');
    fireEvent.change(companyInput, { target: { value: '0' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Lọc' }));
    expect(
      await within(form).findByText('Mã doanh nghiệp phải là số nguyên dương.'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('submits numeric and status filters and resets back to page 1', async () => {
    const listSpy = vi
      .spyOn(recruitmentApi, 'listStaffApplications')
      .mockResolvedValueOnce({
        items: sampleStaffApps,
        page: 1,
        size: 20,
        totalItems: 22,
        totalPages: 2,
      })
      .mockResolvedValueOnce({
        items: sampleStaffApps,
        page: 1,
        size: 20,
        totalItems: 1,
        totalPages: 1,
      })
      .mockResolvedValueOnce({
        items: [],
        page: 1,
        size: 20,
        totalItems: 0,
        totalPages: 0,
      });

    const { container } = render(
      <AuthProvider initialToken="jwt" initialUser={staffUser}>
        <MemoryRouter initialEntries={['/staff/applications']}>
          <StaffApplicationsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const main = container.querySelector('main') as HTMLElement;
    const form = container.querySelector('form') as HTMLElement;
    expect(await within(main).findByText('Nguyễn Văn An')).toBeInTheDocument();

    fireEvent.change(within(form).getByLabelText('Mã doanh nghiệp'), { target: { value: '2' } });
    fireEvent.change(within(form).getByLabelText('Mã vị trí'), { target: { value: '12' } });
    fireEvent.click(within(form).getByRole('combobox', { name: /Trạng thái xử lý/i }));
    const listbox = screen.getByRole('listbox');
    fireEvent.click(within(listbox).getByRole('option', { name: 'Phỏng vấn' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Lọc' }));

    await waitFor(() => {
      expect(listSpy).toHaveBeenNthCalledWith(
        2,
        { companyId: 2, jobId: 12, status: 'INTERVIEW', page: 1, size: 20 },
        expect.any(AbortSignal),
      );
    });
    expect(await within(main).findByText('Hiển thị 1 / 1 hồ sơ')).toBeInTheDocument();

    fireEvent.click(within(form).getByRole('button', { name: 'Đặt lại' }));
    await waitFor(() => {
      expect(listSpy).toHaveBeenNthCalledWith(
        3,
        { companyId: undefined, jobId: undefined, status: '', page: 1, size: 20 },
        expect.any(AbortSignal),
      );
    });
    expect(await within(main).findByText('Chưa có hồ sơ ứng tuyển nào')).toBeInTheDocument();
  });

  it('paginates across pages cleanly', async () => {
    const listSpy = vi
      .spyOn(recruitmentApi, 'listStaffApplications')
      .mockResolvedValueOnce({
        items: sampleStaffApps,
        page: 1,
        size: 20,
        totalItems: 22,
        totalPages: 2,
      })
      .mockResolvedValueOnce({
        items: [{ ...sampleStaffApps[0], id: 302, candidateName: 'Lê Thị Hoa' }],
        page: 2,
        size: 20,
        totalItems: 22,
        totalPages: 2,
      });

    const { container } = render(
      <AuthProvider initialToken="jwt" initialUser={staffUser}>
        <MemoryRouter initialEntries={['/staff/applications']}>
          <StaffApplicationsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const main = container.querySelector('main') as HTMLElement;
    expect(await within(main).findByText('Trang 1 / 2')).toBeInTheDocument();
    fireEvent.click(within(main).getByRole('button', { name: /Trang sau/i }));

    await waitFor(() => {
      expect(listSpy).toHaveBeenNthCalledWith(
        2,
        { companyId: undefined, jobId: undefined, status: '', page: 2, size: 20 },
        expect.any(AbortSignal),
      );
    });
    expect(await within(main).findByText('Lê Thị Hoa')).toBeInTheDocument();
    expect(within(main).getByText('Trang 2 / 2')).toBeInTheDocument();
  });

  it('retries on error and navigates to /staff/applications/:id when clicking a row', async () => {
    vi.spyOn(recruitmentApi, 'listStaffApplications')
      .mockRejectedValueOnce(new ApiError(403, 'forbidden', 'FORBIDDEN'))
      .mockResolvedValueOnce({
        items: sampleStaffApps,
        page: 1,
        size: 20,
        totalItems: 1,
        totalPages: 1,
      });

    const { container } = render(
      <AuthProvider initialToken="jwt" initialUser={staffUser}>
        <MemoryRouter initialEntries={['/staff/applications']}>
          <Routes>
            <Route path="/staff/applications" element={<StaffApplicationsPage />} />
            <Route path="/staff/applications/:id" element={<LocationEcho />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    const main = container.querySelector('main') as HTMLElement;
    expect(await within(main).findByRole('alert')).toBeInTheDocument();
    fireEvent.click(within(main).getByRole('button', { name: /Thử lại/i }));

    const rowName = await within(main).findByText('Nguyễn Văn An');
    fireEvent.click(rowName.closest('tr')!);
    expect(await screen.findByTestId('staff-location-echo')).toHaveTextContent(
      '/staff/applications/301',
    );
  });

  it('aborts pending request on unmount while loading', async () => {
    const abortSignals: AbortSignal[] = [];
    vi.spyOn(recruitmentApi, 'listStaffApplications').mockImplementationOnce((_params, signal) => {
      if (signal) {
        abortSignals.push(signal);
      }
      return new Promise(() => {});
    });

    const { unmount } = render(
      <AuthProvider initialToken="jwt" initialUser={staffUser}>
        <MemoryRouter initialEntries={['/staff/applications']}>
          <StaffApplicationsPage />
        </MemoryRouter>
      </AuthProvider>,
    );
    await waitFor(() => {
      expect(abortSignals).toHaveLength(1);
    });
    expect(abortSignals[0].aborted).toBe(false);
    unmount();
    expect(abortSignals[0].aborted).toBe(true);
  });

  it('marks job title and company cells with two-line clamp and rec-cell-two-line while keeping candidate name and email single-line ellipsis', async () => {
    vi.spyOn(recruitmentApi, 'listStaffApplications').mockResolvedValueOnce({
      items: [
        {
          ...sampleStaffApps[0],
          id: 399,
          jobTitle: 'Kỹ sư Phát triển Phần mềm Toàn phần (Java / Spring Boot / ReactJS)',
          companyName: 'Công ty Cổ phần Công nghệ Phần mềm Rikkei Digital Việt Nam',
          candidateName: 'Nguyễn Trần Hoàng Minh Quân',
          candidateEmail: 'nguyentranhoangminhquan.enterprise@rikkeijobs.test',
          status: 'OFFER',
        },
      ],
      page: 1,
      size: 20,
      totalItems: 1,
      totalPages: 1,
    });

    const { container } = render(
      <AuthProvider initialToken="jwt" initialUser={staffUser}>
        <MemoryRouter initialEntries={['/staff/applications']}>
          <StaffApplicationsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const table = await within(container).findByRole('table');
    const nameEl = within(table).getByText('Nguyễn Trần Hoàng Minh Quân');
    const emailEl = within(table).getByText('nguyentranhoangminhquan.enterprise@rikkeijobs.test');
    const jobEl = within(table).getByText(
      'Kỹ sư Phát triển Phần mềm Toàn phần (Java / Spring Boot / ReactJS)',
    );
    const companyEl = within(table).getByText(
      'Công ty Cổ phần Công nghệ Phần mềm Rikkei Digital Việt Nam',
    );

    expect(nameEl).toHaveClass('rec-cell-ellipsis');
    expect(nameEl).not.toHaveClass('rec-cell-clamp-2');
    expect(nameEl).toHaveAttribute('title', 'Nguyễn Trần Hoàng Minh Quân');
    expect(emailEl).toHaveClass('rec-cell-ellipsis');
    expect(emailEl).not.toHaveClass('rec-cell-clamp-2');
    expect(emailEl).toHaveAttribute('title', 'nguyentranhoangminhquan.enterprise@rikkeijobs.test');

    expect(jobEl).toHaveClass('rec-cell-ellipsis', 'rec-cell-clamp-2');
    expect(jobEl).toHaveAttribute(
      'title',
      'Kỹ sư Phát triển Phần mềm Toàn phần (Java / Spring Boot / ReactJS)',
    );
    expect(jobEl.closest('td')).toHaveClass('rec-cell-two-line');

    expect(companyEl).toHaveClass('rec-cell-ellipsis', 'rec-cell-clamp-2');
    expect(companyEl).toHaveAttribute(
      'title',
      'Công ty Cổ phần Công nghệ Phần mềm Rikkei Digital Việt Nam',
    );
    expect(companyEl.closest('td')).toHaveClass('rec-cell-two-line');
  });

  it('F1 regression: keeps line-height 1.25 on dense recruitment cells while giving .rec-cell-ellipsis top headroom without revealing line 3 on clamps', () => {
    const rules = parseCssLeafRules(
      readFrontendSrcFile('features/recruitment/styles/recruitment.css'),
    );
    const singleEllipsisDesktop = rules.find(
      (rule) =>
        isInDesktopScaleQuery(rule) &&
        selectorParts(rule.selector).includes('.rec-dense-table .rec-cell-ellipsis'),
    );
    expect(singleEllipsisDesktop).toBeDefined();
    expect(singleEllipsisDesktop?.declarations).toMatch(/padding-top\s*:\s*3px/);
    expect(singleEllipsisDesktop?.declarations).toMatch(/margin-top\s*:\s*-3px/);

    const clampRule = rules.find(
      (rule) =>
        isInDesktopScaleQuery(rule) &&
        selectorParts(rule.selector).includes(
          '.rec-dense-table .rec-cell-ellipsis.rec-cell-clamp-2',
        ) &&
        selectorParts(rule.selector).includes(
          '.rec-hr-apps-panel .rec-dense-table .rec-cell-ellipsis',
        ),
    );
    expect(clampRule).toBeDefined();
    expect(clampRule?.declarations).toMatch(/line-height\s*:\s*1\.25/);
    expect(clampRule?.declarations).toMatch(/overflow\s*:\s*hidden/);
    expect(clampRule?.declarations).toMatch(/padding-bottom\s*:\s*0/);
    expect(clampRule?.declarations).toMatch(/margin-bottom\s*:\s*0/);
  });

  it('uses numeric text input rejecting scientific notation and >10-digit IDs with "Lỗi:" inside fixed .rec-error-slot, and supports status quick-tabs without fake counts', async () => {
    const listSpy = vi
      .spyOn(recruitmentApi, 'listStaffApplications')
      .mockResolvedValueOnce({
        items: sampleStaffApps,
        page: 1,
        size: 20,
        totalItems: 22,
        totalPages: 2,
      })
      .mockResolvedValueOnce({
        items: sampleStaffApps,
        page: 1,
        size: 20,
        totalItems: 3,
        totalPages: 1,
      });

    const { container } = render(
      <AuthProvider initialToken="jwt" initialUser={staffUser}>
        <MemoryRouter initialEntries={['/staff/applications']}>
          <StaffApplicationsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const main = container.querySelector('main') as HTMLElement;
    expect(await within(main).findByText('Nguyễn Văn An')).toBeInTheDocument();

    const form = container.querySelector('form') as HTMLElement;
    const companyInput = within(form).getByLabelText('Mã doanh nghiệp') as HTMLInputElement;
    const jobInput = within(form).getByLabelText('Mã vị trí') as HTMLInputElement;

    expect(companyInput.type).toBe('text');
    expect(companyInput).toHaveAttribute('inputmode', 'numeric');
    expect(jobInput.type).toBe('text');
    expect(jobInput).toHaveAttribute('inputmode', 'numeric');
    expect(form.querySelectorAll('.rec-error-slot').length).toBeGreaterThanOrEqual(2);

    // Reject scientific notation 1e+200 and >10-digit overflow 9999999999
    fireEvent.change(companyInput, { target: { value: '1e+200' } });
    fireEvent.change(jobInput, { target: { value: '9999999999' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Lọc' }));

    const errors = form.querySelectorAll('.rec-error-slot .rj-field-error');
    expect(errors).toHaveLength(2);
    expect(errors[0]).toHaveTextContent(/Lỗi:\s*Mã doanh nghiệp phải là số nguyên dương\./);
    expect(errors[1]).toHaveTextContent(/Lỗi:\s*Mã vị trí không được vượt quá 2147483647\./);
    expect(listSpy).toHaveBeenCalledTimes(1);

    // Quick-tabs map directly to status query param with no fake counts
    const tablist = within(main).getByRole('tablist', { name: /Lọc nhanh theo trạng thái hồ sơ/i });
    const tabs = within(tablist).getAllByRole('tab');
    for (const tab of tabs) {
      expect(tab.textContent).not.toMatch(/\d/);
    }
    const screeningTab = within(tablist).getByRole('tab', { name: 'Sàng lọc' });
    fireEvent.click(screeningTab);

    await waitFor(() => {
      expect(listSpy).toHaveBeenNthCalledWith(
        2,
        { companyId: undefined, jobId: undefined, status: 'SCREENING', page: 1, size: 20 },
        expect.any(AbortSignal),
      );
    });
    expect(await within(main).findByText('Hiển thị 1 / 3 hồ sơ')).toBeInTheDocument();
    expect(screeningTab).toHaveAttribute('aria-selected', 'true');
  });

  it('renders [role="alert"] with "Lỗi:" prefix and icon for 200-digit filter input and top-aligns filter action buttons', async () => {
    const listSpy = vi.spyOn(recruitmentApi, 'listStaffApplications').mockResolvedValueOnce({
      items: sampleStaffApps,
      page: 1,
      size: 20,
      totalItems: 1,
      totalPages: 1,
    });

    const { container } = render(
      <AuthProvider initialToken="jwt" initialUser={staffUser}>
        <MemoryRouter initialEntries={['/staff/applications']}>
          <StaffApplicationsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const main = container.querySelector('main') as HTMLElement;
    expect(await within(main).findByText('Nguyễn Văn An')).toBeInTheDocument();

    const form = container.querySelector('form') as HTMLElement;
    const companyInput = within(form).getByLabelText('Mã doanh nghiệp') as HTMLInputElement;
    fireEvent.change(companyInput, { target: { value: '9'.repeat(200) } });
    fireEvent.click(within(form).getByRole('button', { name: 'Lọc' }));

    const alerts = within(form).getAllByRole('alert');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent(
      /Lỗi:\s*Mã doanh nghiệp phải là số nguyên dương \(tối đa 10 chữ số\)\./,
    );
    expect(alerts[0].querySelector('svg')).toBeInTheDocument();
    expect(companyInput).toHaveAttribute('aria-invalid', 'true');
    expect(listSpy).toHaveBeenCalledTimes(1);

    const rules = parseCssLeafRules(
      readFrontendSrcFile('features/recruitment/styles/recruitment.css'),
    );
    const actionsCols = rules.filter(
      (rule) =>
        rule.atContext.length === 0 &&
        selectorParts(rule.selector).includes('.rec-filter-actions-col'),
    );
    const alignedActionsCol = actionsCols.find((r) => /align-self\s*:/i.test(r.declarations));
    expect(alignedActionsCol).toBeDefined();
    expect(alignedActionsCol?.declarations).toMatch(/align-self\s*:\s*start/);
    expect(alignedActionsCol?.declarations).toMatch(/padding-top\s*:/);
  });

  it('F10: tunes dense cell widths for 1440/1536px and reveals full cell text via portaled tooltip on hover and keyboard focus without duplicating DOM text in main at rest', async () => {
    const longEmail = 'nguyentranhoangminhquan.enterprise@rikkeijobs.test';
    const longTitle = 'Kỹ sư Phát triển Phần mềm Toàn phần (Java / Spring Boot / ReactJS)';
    vi.spyOn(recruitmentApi, 'listStaffApplications').mockResolvedValueOnce({
      items: [
        {
          ...sampleStaffApps[0],
          id: 405,
          candidateEmail: longEmail,
          jobTitle: longTitle,
        },
      ],
      page: 1,
      size: 20,
      totalItems: 1,
      totalPages: 1,
    });

    const { container } = render(
      <AuthProvider initialToken="jwt" initialUser={staffUser}>
        <MemoryRouter initialEntries={['/staff/applications']}>
          <StaffApplicationsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const main = container.querySelector('main') as HTMLElement;
    const emailEl = await within(main).findByText(longEmail);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    expect(emailEl).toHaveAttribute('tabindex', '0');

    // Keyboard focus reveals portaled tooltip outside <main>
    fireEvent.focus(emailEl);
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent(longEmail);
    expect(main.contains(tooltip)).toBe(false);
    expect(emailEl).toHaveAttribute('aria-describedby', tooltip.id);

    // Escape closes tooltip without losing focus
    fireEvent.keyDown(emailEl, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    // Keyboard focus reveals tooltip even when clientWidth >= scrollWidth (non-zero layout where text fits or is 1px cut)
    const companyEl = within(main).getByText('Rikkei Digital');
    Object.defineProperty(companyEl, 'clientWidth', { configurable: true, value: 200 });
    Object.defineProperty(companyEl, 'scrollWidth', { configurable: true, value: 150 });
    fireEvent.focus(companyEl);
    const fitTooltip = await screen.findByRole('tooltip');
    expect(fitTooltip).toHaveTextContent('Rikkei Digital');
    expect(companyEl).toHaveAttribute('aria-describedby', fitTooltip.id);
    fireEvent.keyDown(companyEl, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    // Hover reveals tooltip and mouseLeave hides it
    const titleEl = within(main).getByText(longTitle);
    fireEvent.mouseEnter(titleEl);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(longTitle);
    fireEvent.mouseLeave(titleEl);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    const rules = parseCssLeafRules(
      readFrontendSrcFile('features/recruitment/styles/recruitment.css'),
    );
    const singleEllipsisDesktop = rules.find(
      (rule) =>
        isInDesktopScaleQuery(rule) &&
        selectorParts(rule.selector).includes('.rec-dense-table .rec-cell-ellipsis'),
    );
    expect(singleEllipsisDesktop?.declarations).toMatch(/max-width\s*:\s*14\.5rem/);
  });
});
