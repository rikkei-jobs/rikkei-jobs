import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import { StaffUpskillingPage } from '../pages/StaffUpskillingPage';

function makeStaffUser(): UserDto {
  return {
    id: 7,
    email: 'staff1@rikkeijobs.test',
    fullName: 'Hoàng Thu Hà',
    role: 'STAFF',
    companyId: null,
    status: 'ACTIVE',
    lmsUserId: 'lms-st-001',
    mustChangePassword: false,
  };
}

const SUMMARY = {
  totalCandidates: 3,
  inProgressCandidates: 2,
  completedCandidates: 1,
  totalEnrollments: 4,
  topMissingSkills: [
    { skillId: 9, skillCode: 'DOCKER', skillName: 'Đóng gói ứng dụng Docker', candidateCount: 2 },
    { skillId: 5, skillCode: 'SQL', skillName: 'SQL', candidateCount: 1 },
  ],
};

const CANDIDATE_ONE = {
  candidateId: 1,
  candidateName: 'Nguyễn Văn An',
  classCode: 'KS25-CNTT1',
  courseName: 'K25',
  target: {
    type: 'POSITION',
    id: 1,
    code: 'JAVA_BACKEND_FRESHER',
    name: 'Java Backend Fresher',
    description: null,
  },
  missingSkills: [
    {
      skillId: 5,
      skillCode: 'SQL',
      skillName: 'SQL',
      required: 65,
      current: 20,
      gap: 45,
      priority: 'HIGH',
      currentLevel: 'BASIC',
      mandatory: true,
    },
  ],
  enrollments: [
    {
      lmsCourseId: 'LMS-C-SQL-01',
      courseName: 'SQL thực hành',
      skillId: 5,
      status: 'IN_PROGRESS',
      progress: 45,
      score: null,
    },
  ],
  readiness: 40,
};

const PATH_ONE = {
  id: 2,
  targetType: 'POSITION',
  targetId: 1,
  targetCode: 'JAVA_BACKEND_FRESHER',
  targetName: 'Java Backend Fresher',
  status: 'ACTIVE',
  readinessAtStart: 30,
  currentReadiness: 40,
  completionPercent: 50,
  steps: [
    {
      stepOrder: 1,
      skillId: 5,
      skillCode: 'SQL',
      skillName: 'SQL',
      gapAtStart: 45,
      priority: 'HIGH',
      lmsCourseId: 'LMS-C-SQL-01',
      courseName: 'SQL thực hành',
      status: 'DOING',
      progress: 45,
      doneAt: null,
    },
  ],
  radarSkills: [],
  history: [],
  createdAt: '2026-12-01T00:00:00Z',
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
    <AuthProvider initialToken="staff-jwt" initialUser={makeStaffUser()}>
      <MemoryRouter initialEntries={['/staff/upskilling']}>
        <Routes>
          <Route path="/staff/upskilling" element={<StaffUpskillingPage />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('StaffUpskillingPage (DT-04)', () => {
  const originalFetch = globalThis.fetch;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('renders KPI totals, top missing skills, and the cohort table with readiness and enrollments', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/skills')) {
        return Promise.resolve(okJson([{ id: 5, code: 'SQL', name: 'SQL', group: 'BE' }]));
      }
      if (url.includes('/summary')) {
        return Promise.resolve(okJson(SUMMARY));
      }
      return Promise.resolve(
        okJson({ items: [CANDIDATE_ONE], page: 1, size: 20, totalItems: 1, totalPages: 1 }),
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderPage();

    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByText('Java Backend Fresher')).toBeInTheDocument();
    expect(screen.getByText('40%')).toBeInTheDocument();
    expect(screen.getByText(/SQL thực hành/)).toBeInTheDocument();
    expect(screen.getByText('Đóng gói ứng dụng Docker')).toBeInTheDocument();
    expect(screen.getByText('2 ứng viên')).toBeInTheDocument();
  });

  it('applies the class filter and opens the candidate learning path dialog', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/learning-path')) {
        return Promise.resolve(okJson(PATH_ONE));
      }
      if (url.includes('/summary')) {
        return Promise.resolve(okJson(SUMMARY));
      }
      if (url.includes('/api/v1/skills')) {
        return Promise.resolve(okJson([]));
      }
      return Promise.resolve(
        okJson({ items: [CANDIDATE_ONE], page: 1, size: 20, totalItems: 1, totalPages: 1 }),
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderPage();
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Lớp'), { target: { value: 'KS25-CNTT1' } });
    fireEvent.click(screen.getByRole('button', { name: /Lọc/ }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url]) =>
          String(url).includes('classCode=KS25-CNTT1'),
        ),
      ).toBe(true),
    );

    fireEvent.click(screen.getByRole('button', { name: /Xem lộ trình/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(await screen.findAllByText('SQL thực hành')).not.toHaveLength(0);
    expect(screen.getByText(/Mức sẵn sàng hiện tại/)).toBeInTheDocument();
  });

  it('shows an honest empty state when the filtered cohort is empty', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/summary')) {
        return Promise.resolve(
          okJson({
            totalCandidates: 0,
            inProgressCandidates: 0,
            completedCandidates: 0,
            totalEnrollments: 0,
            topMissingSkills: [],
          }),
        );
      }
      if (url.includes('/api/v1/skills')) {
        return Promise.resolve(okJson([]));
      }
      return Promise.resolve(
        okJson({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderPage();

    expect(await screen.findByText('Không tìm thấy ứng viên phù hợp')).toBeInTheDocument();
  });

  it('shows the error state with retry when the list request fails', async () => {
    let listCalls = 0;
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/summary')) {
        return Promise.resolve(okJson(SUMMARY));
      }
      if (url.includes('/api/v1/skills')) {
        return Promise.resolve(okJson([]));
      }
      listCalls += 1;
      if (listCalls === 1) {
        return Promise.resolve(
          okJson({ code: 'INTERNAL_ERROR', message: 'Lỗi máy chủ' }, 500),
        );
      }
      return Promise.resolve(
        okJson({ items: [CANDIDATE_ONE], page: 1, size: 20, totalItems: 1, totalPages: 1 }),
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderPage();

    expect(
      await screen.findByText('Không thể tải danh sách đào tạo bổ sung'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/ }));
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(listCalls).toBeGreaterThanOrEqual(2);
  });

  it('exports an Excel file through the authenticated blob client with active filters', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:upskilling-export');
    URL.revokeObjectURL = vi.fn();
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/export')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          blob: () => Promise.resolve(new Blob(['xlsx'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })),
          headers: new Headers({
            'Content-Type':
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition': 'attachment; filename="dao-tao-bo-sung.xlsx"',
          }),
        } as Response);
      }
      if (url.includes('/summary')) {
        return Promise.resolve(okJson(SUMMARY));
      }
      if (url.includes('/api/v1/skills')) {
        return Promise.resolve(okJson([]));
      }
      return Promise.resolve(
        okJson({ items: [CANDIDATE_ONE], page: 1, size: 20, totalItems: 1, totalPages: 1 }),
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderPage();
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Xuất Excel/ }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).includes('/export')),
      ).toBe(true),
    );
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
  });
});
