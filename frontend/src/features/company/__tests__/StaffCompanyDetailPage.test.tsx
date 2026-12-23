import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import { StaffCompanyDetailPage } from '../pages/StaffCompanyDetailPage';
import type { CompanyProfile, HrAccountDetail } from '../types/company.types';

function makeStaffUser(): UserDto {
  return {
    id: 7,
    email: 'staff1@rikkei.edu.vn',
    fullName: 'Cán bộ Vận hành',
    role: 'STAFF',
    companyId: null,
    status: 'ACTIVE',
    lmsUserId: null,
    mustChangePassword: false,
  };
}

function makeCompany(): CompanyProfile {
  return {
    id: 2,
    name: 'Công ty Cổ phần Công nghệ Phương Đông',
    taxCode: '0109998888',
    industry: 'Phần mềm',
    size: '51-200',
    address: 'Tầng 12, Duy Tân',
    city: 'Hà Nội',
    website: 'https://phuongdong.example.vn',
    logoUrl: null,
    description: 'Dòng 1 công ty\nDòng 2 văn hóa',
    status: 'ACTIVE',
    createdBy: 7,
    createdAt: '2026-11-01T08:00:00Z',
    updatedAt: '2026-11-10T08:00:00Z',
    version: 1,
    hrCount: 1,
    jobCount: 4,
  };
}

function makeHrAccount(overrides: Partial<HrAccountDetail> = {}): HrAccountDetail {
  return {
    id: 20,
    companyId: 2,
    email: 'hr2@phuongdong.example.vn',
    fullName: 'Lê Thị HR',
    role: 'HR',
    status: 'ACTIVE',
    mustChangePassword: false,
    lockedReason: null,
    lockedAt: null,
    createdAt: '2026-11-05T08:00:00Z',
    ...overrides,
  };
}

function okJson(data: unknown, status = 200): Response {
  return {
    ok: true,
    status,
    json: () => Promise.resolve(data),
    headers: new Headers({ 'Content-Type': 'application/json' }),
  } as Response;
}

function errorJson(status: number, code: string, message: string): Response {
  return {
    ok: false,
    status,
    statusText: code,
    json: () => Promise.resolve({ code, message }),
    headers: new Headers({ 'Content-Type': 'application/json' }),
  } as Response;
}

describe('StaffCompanyDetailPage (DN-05)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('creates HR account, reloads list on 502 EMAIL_DELIVERY_FAILED, and locks/unlocks with mandatory reason & Escape focus restore', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    const company = makeCompany();
    let currentAccounts: HrAccountDetail[] = [makeHrAccount()];
    let createCallCount = 0;

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/v1/staff/companies/2') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(okJson({ company, hrAccounts: currentAccounts }));
      }
      if (url.endsWith('/api/v1/staff/companies/2/hr-accounts') && init?.method === 'POST') {
        createCallCount += 1;
        if (createCallCount === 1) {
          currentAccounts = [
            ...currentAccounts,
            makeHrAccount({
              id: 21,
              email: 'hr-new@phuongdong.example.vn',
              fullName: 'Trần Văn Mới',
              mustChangePassword: true,
            }),
          ];
          return Promise.resolve(
            errorJson(
              502,
              'EMAIL_DELIVERY_FAILED',
              'Tài khoản đã được tạo nhưng gửi email kích hoạt thất bại.',
            ),
          );
        }
        return Promise.resolve(
          okJson(
            {
              userId: 22,
              companyId: 2,
              email: 'hr3@phuongdong.example.vn',
              fullName: 'Nguyễn Thị Ba',
              role: 'HR',
              status: 'ACTIVE',
              mustChangePassword: true,
              createdAt: '2026-12-01T08:00:00Z',
            },
            201,
          ),
        );
      }
      if (url.endsWith('/api/v1/staff/hr-accounts/20/lock') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { reason: string };
        const locked = makeHrAccount({
          status: 'LOCKED',
          lockedReason: body.reason,
          lockedAt: '2026-12-17T08:00:00Z',
        });
        currentAccounts = currentAccounts.map((acc) => (acc.id === 20 ? locked : acc));
        return Promise.resolve(okJson(locked));
      }
      if (url.endsWith('/api/v1/staff/hr-accounts/20/unlock') && init?.method === 'POST') {
        const unlocked = makeHrAccount({ status: 'ACTIVE', lockedReason: null, lockedAt: null });
        currentAccounts = currentAccounts.map((acc) => (acc.id === 20 ? unlocked : acc));
        return Promise.resolve(okJson(unlocked));
      }
      if (url.includes('/api/v1/staff/companies/2/history')) {
        return Promise.resolve(okJson({ items: [], page: 1, totalPages: 0 }));
      }
      return Promise.resolve(okJson({}));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <AuthProvider initialToken="staff-jwt" initialUser={makeStaffUser()}>
        <MemoryRouter initialEntries={['/staff/companies/2']}>
          <Routes>
            <Route path="/staff/companies/:companyId" element={<StaffCompanyDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Công ty Cổ phần Công nghệ Phương Đông')).toBeInTheDocument();
    expect(screen.getByText('Lê Thị HR')).toBeInTheDocument();

    // 1. Add HR account encountering 502 EMAIL_DELIVERY_FAILED -> shows warning & reloads committed HR account
    fireEvent.click(screen.getByRole('button', { name: /Thêm tài khoản HR/i }));
    const createDialog = await screen.findByRole('dialog');
    fireEvent.change(within(createDialog).getByLabelText(/Họ và tên/), {
      target: { value: 'Trần Văn Mới' },
    });
    fireEvent.change(within(createDialog).getByLabelText(/Email đăng nhập/), {
      target: { value: 'hr-new@phuongdong.example.vn' },
    });
    fireEvent.click(within(createDialog).getByRole('button', { name: 'Tạo tài khoản HR' }));

    expect(
      await screen.findByText('Tài khoản đã được tạo nhưng gửi email kích hoạt thất bại.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Trần Văn Mới')).toBeInTheDocument();

    // 2. Lock modal: Escape closes & restores focus; blank reason blocked; valid reason locks
    const lockButtons = await screen.findAllByRole('button', { name: 'Khoá tài khoản' });
    const firstLockBtn = lockButtons[0];
    fireEvent.click(firstLockBtn);

    const lockDialog = await screen.findByRole('dialog');
    fireEvent.keyDown(lockDialog, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(firstLockBtn).toHaveFocus();
    });

    fireEvent.click(firstLockBtn);
    const activeLockDialog = await screen.findByRole('dialog');
    fireEvent.click(
      within(activeLockDialog).getByRole('button', { name: 'Xác nhận khoá tài khoản' }),
    );
    expect(
      await within(activeLockDialog).findByText('Vui lòng nhập lý do khoá tài khoản.'),
    ).toBeInTheDocument();

    fireEvent.change(within(activeLockDialog).getByLabelText(/Lý do khoá tài khoản/), {
      target: { value: 'Nhân sự đã nghỉ việc' },
    });
    fireEvent.click(
      within(activeLockDialog).getByRole('button', { name: 'Xác nhận khoá tài khoản' }),
    );

    expect(
      await screen.findByText('Đã khóa tài khoản HR hr2@phuongdong.example.vn.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Lý do: Nhân sự đã nghỉ việc')).toBeInTheDocument();
    expect(confirmSpy).not.toHaveBeenCalled();

    // 3. Unlock account via confirm dialog
    fireEvent.click(screen.getByRole('button', { name: 'Mở khoá tài khoản' }));
    const unlockDialog = await screen.findByRole('dialog');
    fireEvent.click(within(unlockDialog).getByRole('button', { name: 'Xác nhận mở khoá' }));

    expect(
      await screen.findByText('Đã mở khóa tài khoản HR hr2@phuongdong.example.vn.'),
    ).toBeInTheDocument();
  });
});
