import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import type { UserDto } from '../types';
import { AdminGovernancePage } from '../pages/AdminGovernancePage';

function makeAdminUser(): UserDto {
  return {
    id: 8,
    email: 'admin1@rikkeijobs.test',
    fullName: 'Đỗ Thanh Hải',
    role: 'ADMIN',
    companyId: null,
    status: 'ACTIVE',
    lmsUserId: null,
    mustChangePassword: false,
  };
}

const SKILLS = [
  {
    id: 1,
    code: 'JAVA',
    nameVi: 'Lập trình Java',
    nameEn: 'Java Programming',
    skillGroup: 'PROGRAMMING',
    scale: '0-100',
    description: null,
    active: true,
  },
];

const WEIGHTS = [
  { source: 'LMS', weight: 30 },
  { source: 'EXAM', weight: 20 },
  { source: 'INTERNSHIP', weight: 25 },
  { source: 'MENTOR', weight: 25 },
];

const REPORT_OPEN = {
  id: 7,
  userId: 1,
  evidenceId: 42,
  content: 'Điểm bằng chứng chưa đúng',
  status: 'OPEN',
  resolution: null,
  resolvedBy: null,
  resolvedAt: null,
  createdAt: '2026-12-20T00:00:00Z',
};

const CHANGE_LOG = {
  id: 3,
  entity: 'EVIDENCE',
  entityId: 42,
  field: 'score',
  oldValue: '80',
  newValue: '85',
  reason: 'Sửa điểm nhập sai',
  adminId: 8,
  createdAt: '2026-12-20T01:00:00Z',
};

function okJson(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(data),
    headers: new Headers({ 'Content-Type': 'application/json' }),
  } as Response;
}

function renderPage() {
  return render(
    <AuthProvider initialToken="admin-jwt" initialUser={makeAdminUser()}>
      <MemoryRouter initialEntries={['/admin/governance']}>
        <Routes>
          <Route path="/admin/governance" element={<AdminGovernancePage />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('AdminGovernancePage (NT-12)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('renders the skills tab with the catalogue and creates a skill', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/admin/skills') && init?.method === 'POST') {
        return Promise.resolve(
          okJson(
            {
              id: 99,
              code: 'NT12_NEW',
              nameVi: 'Kỹ năng NT12',
              nameEn: 'NT12 Skill',
              skillGroup: 'GENERAL',
              scale: '0-100',
              description: null,
              active: true,
            },
            201,
          ),
        );
      }
      if (url.includes('/admin/skills')) {
        return Promise.resolve(okJson(SKILLS));
      }
      return Promise.resolve(okJson({}));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderPage();

    expect(await screen.findByText('Lập trình Java')).toBeInTheDocument();
    expect(screen.getByText('JAVA')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Mã kỹ năng'), { target: { value: 'NT12_NEW' } });
    fireEvent.change(screen.getByLabelText('Tên tiếng Việt'), { target: { value: 'Kỹ năng NT12' } });
    fireEvent.change(screen.getByLabelText('Tên tiếng Anh'), { target: { value: 'NT12 Skill' } });
    fireEvent.click(screen.getByRole('button', { name: /Thêm kỹ năng/ }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([calledUrl, init]) =>
            String(calledUrl).includes('/admin/skills') && init?.method === 'POST',
        ),
      ).toBe(true),
    );
  });

  it('blocks saving weights whose total is not 100 with an inline error', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/admin/score-weights')) {
        return Promise.resolve(okJson(WEIGHTS));
      }
      return Promise.resolve(okJson({}));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: 'Trọng số' }));

    const lmsInput = await screen.findByLabelText('LMS');
    fireEvent.change(lmsInput, { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu trọng số/ }));

    expect(await screen.findByText(/Tổng trọng số phải bằng 100/)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT'),
    ).toBe(false);
  });

  it('resolves an OPEN data report from the reports tab', async () => {
    let resolved = false;
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/admin/data-reports/7') && init?.method === 'PUT') {
        resolved = true;
        return Promise.resolve(
          okJson({ ...REPORT_OPEN, status: 'RESOLVED', resolution: 'Đã sửa điểm' }),
        );
      }
      if (url.includes('/admin/data-reports')) {
        return Promise.resolve(
          okJson({
            items: resolved ? [] : [REPORT_OPEN],
            page: 1,
            size: 20,
            totalItems: resolved ? 0 : 1,
            totalPages: resolved ? 0 : 1,
          }),
        );
      }
      return Promise.resolve(okJson({}));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: 'Báo sai' }));

    expect(await screen.findByText('Điểm bằng chứng chưa đúng')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xử lý' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Nội dung xử lý'), {
      target: { value: 'Đã xác minh và sửa điểm' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Lưu kết quả/ }));

    await waitFor(() => expect(resolved).toBe(true));
  });

  it('lists change-log entries with old/new values in the history tab', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/admin/change-logs')) {
        return Promise.resolve(
          okJson({ items: [CHANGE_LOG], page: 1, size: 20, totalItems: 1, totalPages: 1 }),
        );
      }
      return Promise.resolve(okJson({}));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: 'Lịch sử thay đổi' }));

    expect(await screen.findByText('Sửa điểm nhập sai')).toBeInTheDocument();
    expect(screen.getByText(/80 → 85/)).toBeInTheDocument();
  });
});
