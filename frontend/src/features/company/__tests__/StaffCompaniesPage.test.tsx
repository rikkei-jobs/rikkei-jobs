import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../identity/context/AuthContext';
import { SharedAppLayout } from '../../identity/components/SharedAppLayout';
import type { UserDto } from '../../identity/types';
import { StaffCompaniesPage } from '../pages/StaffCompaniesPage';
import type { CompanyProfile } from '../types/company.types';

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

function makeCompany(overrides: Partial<CompanyProfile> = {}): CompanyProfile {
  return {
    id: 1,
    name: 'Công ty Cổ phần Rikkeisoft',
    taxCode: '0106026495',
    industry: 'Công nghệ thông tin',
    size: '1000+',
    address: 'Tầng 21, Phạm Hùng',
    city: 'Hà Nội',
    website: 'https://rikkeisoft.com',
    logoUrl: null,
    description: 'Đối tác tuyển dụng',
    status: 'ACTIVE',
    createdBy: 7,
    createdAt: '2026-11-01T08:00:00Z',
    updatedAt: '2026-11-01T08:00:00Z',
    version: 1,
    hrCount: 3,
    jobCount: 5,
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

describe('StaffCompaniesPage (DN-05)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('loads paginated companies, searches by name/MST, filters by status, and links to detail', async () => {
    const rikkei = makeCompany({
      id: 1,
      name: 'Công ty Cổ phần Rikkeisoft',
      taxCode: '0106026495',
      hrCount: 3,
      jobCount: 5,
    });
    const lockedCo = makeCompany({
      id: 2,
      name: 'Công ty Cổ phần Công nghệ Phương Đông',
      taxCode: '0109998888',
      status: 'LOCKED',
      hrCount: 1,
      jobCount: 0,
    });

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('q=0109998888')) {
        return Promise.resolve(
          okJson({ items: [lockedCo], page: 1, size: 20, totalItems: 1, totalPages: 1 }),
        );
      }
      if (url.includes('status=LOCKED')) {
        return Promise.resolve(
          okJson({ items: [lockedCo], page: 1, size: 20, totalItems: 1, totalPages: 1 }),
        );
      }
      return Promise.resolve(
        okJson({ items: [rikkei, lockedCo], page: 1, size: 20, totalItems: 2, totalPages: 1 }),
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <AuthProvider initialToken="staff-jwt" initialUser={makeStaffUser()}>
        <MemoryRouter initialEntries={['/staff/companies']}>
          <Routes>
            <Route path="/staff/companies" element={<StaffCompaniesPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Công ty Cổ phần Rikkeisoft')).toBeInTheDocument();
    expect(screen.getByText('0106026495')).toBeInTheDocument();
    expect(screen.getByText('Công ty Cổ phần Công nghệ Phương Đông')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Xem chi tiết' })).toHaveLength(2);

    // Filter by status
    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'LOCKED' } });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/staff/companies?page=1&size=20&status=LOCKED'),
        expect.anything(),
      );
    });

    // Search by tax code
    fireEvent.change(screen.getByLabelText(/Tìm theo tên công ty hoặc mã số thuế/i), {
      target: { value: '0109998888' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Tìm kiếm/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('q=0109998888'),
        expect.anything(),
      );
    });
    expect(screen.queryByText('Công ty Cổ phần Rikkeisoft')).not.toBeInTheDocument();
    expect(screen.getByText('Công ty Cổ phần Công nghệ Phương Đông')).toBeInTheDocument();
  });

  it('shows error retry, empty reset, aborts pending fetch, and keeps Doanh nghiệp active on detail route', async () => {
    let capturedSignal: AbortSignal | undefined;
    let shouldFail = true;

    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal as AbortSignal | undefined;
      if (shouldFail) {
        return Promise.reject(new Error('Không thể kết nối máy chủ'));
      }
      return Promise.resolve(
        okJson({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 1 }),
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const view = render(
      <AuthProvider initialToken="staff-jwt" initialUser={makeStaffUser()}>
        <MemoryRouter initialEntries={['/staff/companies']}>
          <Routes>
            <Route path="/staff/companies" element={<StaffCompaniesPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText(/Không thể kết nối máy chủ/)).toBeInTheDocument();

    shouldFail = false;
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));
    expect(await screen.findByText('Không tìm thấy doanh nghiệp phù hợp')).toBeInTheDocument();

    expect(capturedSignal?.aborted).toBe(false);
    view.unmount();
    expect(capturedSignal?.aborted).toBe(true);

    // Check SharedAppLayout active state on /staff/companies/5
    render(
      <AuthProvider initialToken="staff-jwt" initialUser={makeStaffUser()}>
        <MemoryRouter initialEntries={['/staff/companies/5']}>
          <Routes>
            <Route
              path="/staff/companies/:companyId"
              element={
                <SharedAppLayout roleBadgeClass="rj-role-staff" roleIcon="building">
                  <div>Chi tiết công ty</div>
                </SharedAppLayout>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(screen.getByRole('link', { name: 'Doanh nghiệp' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
