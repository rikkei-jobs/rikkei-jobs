import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MyCvsPage } from '../pages/MyCvsPage';
import type { Cv, CvContent } from '../api/cvTypes';
import { resetAuthSessionState, setAuthToken } from '../../../shared/api/httpClient';

const CVS: Cv[] = [
  {
    id: 1,
    name: 'CV Java Backend',
    targetPosition: 'Java Backend Fresher',
    template: 'RIKKEI',
    publicToken: 'token-backend',
    publicPath: '/p/token-backend',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    sections: [
      {
        section: 'SUMMARY',
        label: 'Giới thiệu',
        itemIds: [],
        sortOrder: 0,
        included: true,
      },
      {
        section: 'SKILLS',
        label: 'Kỹ năng',
        itemIds: [],
        sortOrder: 1,
        included: true,
      },
    ],
  },
];

const CATALOG: CvContent = {
  cvId: 1,
  name: 'CV Java Backend',
  targetPosition: 'Java Backend Fresher',
  template: 'RIKKEI',
  publicPath: '/p/token-backend',
  fullName: 'Nguyễn Văn An',
  email: 'candidate1@rikkeijobs.test',
  phone: '0901234567',
  address: 'Hà Nội',
  headline: 'Lập trình viên Backend',
  summary: 'Sinh viên kỹ sư phần mềm.',
  sections: [
    {
      type: 'SUMMARY',
      label: 'Giới thiệu',
      items: [
        {
          id: null,
          title: 'Nguyễn Văn An',
          subtitle: 'Lập trình viên Backend',
          period: null,
          description: 'Sinh viên kỹ sư phần mềm.',
          techStack: null,
          level: null,
          score: null,
          verified: true,
          details: [],
        },
      ],
    },
    {
      type: 'SKILLS',
      label: 'Kỹ năng',
      items: [
        {
          id: 1,
          title: 'Lập trình Java',
          subtitle: 'JAVA',
          period: null,
          description: null,
          techStack: null,
          level: 'ADVANCED',
          score: 79.1,
          verified: true,
          details: ['Đã xác thực từ LMS, bài thi và kết quả thực tập'],
        },
        {
          id: 20,
          title: 'Giao tiếp',
          subtitle: 'COMMUNICATION',
          period: null,
          description: null,
          techStack: null,
          level: 'INTERMEDIATE',
          score: 70,
          verified: false,
          details: ['Tự khai'],
        },
      ],
    },
  ],
};

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const stubFetch = (saveSections = () => Promise.resolve(jsonResponse(CVS[0]))) => {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/api/v1/cvs') && (init?.method ?? 'GET') === 'GET') {
      return Promise.resolve(jsonResponse(CVS));
    }
    if (url.endsWith('/api/v1/cvs/1/catalog')) {
      return Promise.resolve(jsonResponse(CATALOG));
    }
    if (url.endsWith('/api/v1/cvs/1/sections')) {
      return saveSections();
    }
    if (url.endsWith('/api/v1/cvs/1/pdf')) {
      return Promise.resolve(
        new Response(new Blob(['%PDF-1.7'], { type: 'application/pdf' }), {
          status: 200,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': "attachment; filename*=UTF-8''CV-CV%20Java%20Backend.pdf",
          },
        }),
      );
    }
    return Promise.resolve(jsonResponse({}, 404));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('MyCvsPage (HS-04)', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    resetAuthSessionState();
    setAuthToken('test-token');
    URL.createObjectURL = vi.fn(() => 'blob:cv');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('lists CVs, shows the catalogue with verified and self-declared badges, and a live preview', async () => {
    stubFetch();
    render(<MyCvsPage />);

    expect((await screen.findAllByText('CV Java Backend')).length).toBeGreaterThan(0);
    expect(screen.getByText('1/5 CV')).toBeInTheDocument();
    expect((await screen.findAllByText('Lập trình Java')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Đã xác thực').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Tự khai').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Nguyễn Văn An').length).toBeGreaterThan(0);
  });

  it('saves the section selection through PUT /cvs/{id}/sections', async () => {
    const fetchMock = stubFetch();
    render(<MyCvsPage />);

    const ToggleSkill = await screen.findByRole('checkbox', { name: /Lập trình Java/i });
    fireEvent.click(ToggleSkill);
    fireEvent.click(screen.getByRole('button', { name: /Lưu lựa chọn/i }));

    await waitFor(() => {
      const sectionCall = fetchMock.mock.calls.find(
        ([input, init]) =>
          String(input).endsWith('/api/v1/cvs/1/sections') && init?.method === 'PUT',
      );
      expect(sectionCall).toBeTruthy();
      const body = JSON.parse(String(sectionCall?.[1]?.body)) as {
        sections: { section: string; itemIds: number[]; included: boolean }[];
      };
      const skills = body.sections.find((section) => section.section === 'SKILLS');
      expect(skills?.itemIds).toEqual([20]);
    });
  });

  it('downloads the PDF through the authenticated blob client', async () => {
    stubFetch();
    render(<MyCvsPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Tải PDF/i }));

    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:cv');
  });

  it('saves the current selection before requesting the PDF', async () => {
    let completeSave = () => {};
    const saving = new Promise<Response>((resolve) => {
      completeSave = () => resolve(jsonResponse(CVS[0]));
    });
    const fetchMock = stubFetch(() => saving);
    render(<MyCvsPage />);
    fireEvent.click(await screen.findByRole('checkbox', { name: /Lập trình Java/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tải PDF/i }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/sections'))).toBe(
        true,
      ),
    );
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/pdf'))).toBe(false);
    const saveCall = fetchMock.mock.calls.find(([input]) => String(input).endsWith('/sections'));
    const payload = JSON.parse(String(saveCall?.[1]?.body)) as {
      sections: { section: string; itemIds: number[] }[];
    };
    expect(payload.sections.find((section) => section.section === 'SKILLS')?.itemIds).toEqual([20]);
    expect(screen.getByRole('button', { name: /Tải PDF/i })).toBeDisabled();

    completeSave();
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
  });

  it('keeps the selection and skips downloading when saving fails', async () => {
    const fetchMock = stubFetch(() =>
      Promise.resolve(jsonResponse({ code: 'INTERNAL_SERVER_ERROR' }, 500)),
    );
    render(<MyCvsPage />);
    fireEvent.click(await screen.findByRole('checkbox', { name: /Lập trình Java/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tải PDF/i }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/pdf'))).toBe(false);
    expect(screen.getByRole('checkbox', { name: /Lập trình Java/i })).not.toBeChecked();
  });

  it('shows the CV limit copy when creating past the 5 CV cap', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/cvs') && init?.method === 'POST') {
        return Promise.resolve(
          new Response(JSON.stringify({ code: 'CV_LIMIT_REACHED', message: 'limit' }), {
            status: 409,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.endsWith('/api/v1/cvs/1/catalog')) {
        return Promise.resolve(jsonResponse(CATALOG));
      }
      return Promise.resolve(jsonResponse(CVS));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MyCvsPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Tạo CV mới/i }));
    fireEvent.change(screen.getByPlaceholderText(/Ví dụ: CV Java Backend/i), {
      target: { value: 'CV thứ 6' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Tạo CV$/i }));

    expect(await screen.findByText(/Mỗi ứng viên chỉ được tạo tối đa 5 CV/)).toBeInTheDocument();
  });
});
