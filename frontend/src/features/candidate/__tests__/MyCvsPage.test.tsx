import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MyCvsPage } from '../pages/MyCvsPage';
import type { Cv, CvContent } from '../api/cvTypes';
import { resetAuthSessionState, setAuthToken } from '../../../shared/api/httpClient';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';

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
  const originalAnchorClick = HTMLAnchorElement.prototype.click;

  beforeEach(() => {
    resetScrollLockForTests();
    resetAuthSessionState();
    setAuthToken('test-token');
    URL.createObjectURL = vi.fn(() => 'blob:cv');
    URL.revokeObjectURL = vi.fn();
    HTMLAnchorElement.prototype.click = vi.fn();
  });

  afterEach(() => {
    resetScrollLockForTests();
    vi.unstubAllGlobals();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    HTMLAnchorElement.prototype.click = originalAnchorClick;
  });

  it('lists CVs, shows both verified and self-declared badges in both catalogue and preview', async () => {
    stubFetch();
    render(<MyCvsPage />);

    expect((await screen.findAllByText('CV Java Backend')).length).toBeGreaterThan(0);
    expect(screen.getByText('1/5 CV')).toBeInTheDocument();
    expect((await screen.findAllByText('Lập trình Java')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Đã xác thực').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Tự khai').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Nguyễn Văn An').length).toBeGreaterThan(0);

    const previewRegion = screen.getByRole('region', { name: 'Xem trước CV' });
    expect(within(previewRegion).getByText('Đã xác thực')).toBeInTheDocument();
    expect(within(previewRegion).getByText('Tự khai')).toBeInTheDocument();

    const summaryItemCheckbox = screen.getByRole('checkbox', { name: /Nguyễn Văn An/i });
    expect(summaryItemCheckbox).toBeDisabled();
    expect(summaryItemCheckbox).toBeChecked();
  });

  it('trims whitespace fullName in preview header and falls back to selected CV name', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/cvs') && (init?.method ?? 'GET') === 'GET') {
        return Promise.resolve(jsonResponse(CVS));
      }
      if (url.endsWith('/api/v1/cvs/1/catalog')) {
        return Promise.resolve(jsonResponse({ ...CATALOG, fullName: '   ' }));
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MyCvsPage />);

    const previewRegion = await screen.findByRole('region', { name: 'Xem trước CV' });
    await waitFor(() => {
      expect(within(previewRegion).getByText('CV Java Backend')).toBeInTheDocument();
    });
    expect(within(previewRegion).queryByText(/^\s+$/)).not.toBeInTheDocument();
  });

  it('shows loading/error catalog copy instead of empty-profile copy and clears stale error when switching CVs', async () => {
    const cv2: Cv = {
      ...CVS[0],
      id: 2,
      name: 'CV Frontend React',
      targetPosition: 'Frontend Fresher',
      publicToken: 'token-fe',
      publicPath: '/p/token-fe',
    };
    let resolveCv2Catalog: (res: Response) => void = () => {};
    const cv2CatalogPending = new Promise<Response>((resolve) => {
      resolveCv2Catalog = resolve;
    });

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/cvs') && (init?.method ?? 'GET') === 'GET') {
        return Promise.resolve(jsonResponse([CVS[0], cv2]));
      }
      if (url.endsWith('/api/v1/cvs/1/catalog')) {
        return Promise.resolve(jsonResponse({ code: 'INTERNAL_SERVER_ERROR' }, 500));
      }
      if (url.endsWith('/api/v1/cvs/2/catalog')) {
        return cv2CatalogPending;
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MyCvsPage />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Lỗi:/);
    expect(screen.getAllByText('Không tải được dữ liệu mục.').length).toBeGreaterThan(0);
    expect(screen.queryByText('Chưa có dữ liệu cho mục này trong hồ sơ.')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^CV Frontend React/i }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getAllByText('Đang tải dữ liệu mục...').length).toBeGreaterThan(0);
    expect(screen.queryByText('Chưa có dữ liệu cho mục này trong hồ sơ.')).not.toBeInTheDocument();

    resolveCv2Catalog(
      jsonResponse({
        ...CATALOG,
        cvId: 2,
        name: 'CV Frontend React',
      }),
    );
    expect((await screen.findAllByText('Lập trình Java')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('collapses the content panel so the preview stands alone, and reopens it', async () => {
    stubFetch();
    render(<MyCvsPage />);
    const toggle = await screen.findByRole('button', { name: /Ẩn nội dung/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(toggle);
    expect(screen.queryByRole('region', { name: 'Chọn mục cho CV' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Xem trước CV' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Chọn nội dung/i }));
    expect(screen.getByRole('region', { name: 'Chọn mục cho CV' })).toBeInTheDocument();
  });

  it('saves the section selection through PUT /cvs/{id}/sections and focuses status banner', async () => {
    const fetchMock = stubFetch();
    render(<MyCvsPage />);

    const toggleSkill = await screen.findByRole('checkbox', { name: /Lập trình Java/i });
    fireEvent.click(toggleSkill);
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
      expect(skills?.included).toBe(true);
    });

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent(/Đã lưu lựa chọn mục của CV/);
    expect(status).toHaveAttribute('tabindex', '-1');
    await waitFor(() => expect(status).toHaveFocus());
  });

  it('sets included=false when unchecking the last checked item in a section (no snap-back)', async () => {
    const fetchMock = stubFetch();
    render(<MyCvsPage />);

    const javaCheckbox = await screen.findByRole('checkbox', { name: /Lập trình Java/i });
    const commCheckbox = screen.getByRole('checkbox', { name: /Giao tiếp/i });

    fireEvent.click(javaCheckbox);
    expect(commCheckbox).toBeChecked();
    fireEvent.click(commCheckbox);

    const skillsSectionCheckbox = screen.getByRole('checkbox', { name: /^Kỹ năng$/i });
    expect(skillsSectionCheckbox).not.toBeChecked();

    const previewRegion = screen.getByRole('region', { name: 'Xem trước CV' });
    expect(within(previewRegion).queryByText('Lập trình Java')).not.toBeInTheDocument();
    expect(within(previewRegion).queryByText('Giao tiếp')).not.toBeInTheDocument();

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
      expect(skills?.itemIds).toEqual([]);
      expect(skills?.included).toBe(false);
    });
  });

  it('reorders sections cleanly and sends updated sortOrder', async () => {
    const fetchMock = stubFetch();
    render(<MyCvsPage />);

    await screen.findByRole('checkbox', { name: /Lập trình Java/i });
    const moveUpBtn = screen.getByRole('button', { name: 'Đưa Kỹ năng lên' });
    fireEvent.click(moveUpBtn);
    fireEvent.click(screen.getByRole('button', { name: /Lưu lựa chọn/i }));

    await waitFor(() => {
      const sectionCall = fetchMock.mock.calls.find(
        ([input, init]) =>
          String(input).endsWith('/api/v1/cvs/1/sections') && init?.method === 'PUT',
      );
      expect(sectionCall).toBeTruthy();
      const body = JSON.parse(String(sectionCall?.[1]?.body)) as {
        sections: { section: string; sortOrder: number }[];
      };
      expect(body.sections.find((s) => s.section === 'SKILLS')?.sortOrder).toBe(0);
      expect(body.sections.find((s) => s.section === 'SUMMARY')?.sortOrder).toBe(1);
    });
  });

  it('downloads the PDF through the authenticated blob client', async () => {
    stubFetch();
    render(<MyCvsPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Tải PDF/i }));

    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:cv');
  });

  it('saves the current selection before requesting the PDF and guards against synchronous double-clicks', async () => {
    let completeSave = () => {};
    const saving = new Promise<Response>((resolve) => {
      completeSave = () => resolve(jsonResponse(CVS[0]));
    });
    const fetchMock = stubFetch(() => saving);
    render(<MyCvsPage />);
    fireEvent.click(await screen.findByRole('checkbox', { name: /Lập trình Java/i }));

    const downloadBtn = screen.getByRole('button', { name: /Tải PDF/i });
    fireEvent.click(downloadBtn);
    fireEvent.click(downloadBtn);

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.filter(([input]) => String(input).endsWith('/sections')),
      ).toHaveLength(1),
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

  it('keeps the selection, skips downloading, and shows "Lỗi:" alert when saving fails', async () => {
    const fetchMock = stubFetch(() =>
      Promise.resolve(jsonResponse({ code: 'INTERNAL_SERVER_ERROR' }, 500)),
    );
    render(<MyCvsPage />);
    fireEvent.click(await screen.findByRole('checkbox', { name: /Lập trình Java/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tải PDF/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Lỗi:/);
    expect(alert).toHaveAttribute('tabindex', '-1');
    await waitFor(() => expect(alert).toHaveFocus());
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/pdf'))).toBe(false);
    expect(screen.getByRole('checkbox', { name: /Lập trình Java/i })).not.toBeChecked();
  });

  it('handles create CV <form> validation, Enter submission, Huỷ reset, and 5 CV limit copy', async () => {
    let createdCount = 0;
    const createdCv: Cv = {
      ...CVS[0],
      id: 2,
      name: 'CV Frontend',
      targetPosition: 'ReactJS Fresher',
      publicToken: 'token-fe',
      publicPath: '/p/token-fe',
    };
    let currentCvs: Cv[] = [...CVS];

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/cvs') && init?.method === 'POST') {
        createdCount += 1;
        if (createdCount === 1) {
          currentCvs = [...CVS, createdCv];
          return Promise.resolve(jsonResponse(createdCv, 201));
        }
        return Promise.resolve(
          new Response(JSON.stringify({ code: 'CV_LIMIT_REACHED', message: 'limit' }), {
            status: 409,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.endsWith('/api/v1/cvs/2/catalog')) {
        return Promise.resolve(jsonResponse({ ...CATALOG, cvId: 2, name: 'CV Frontend' }));
      }
      if (url.endsWith('/api/v1/cvs/1/catalog')) {
        return Promise.resolve(jsonResponse(CATALOG));
      }
      return Promise.resolve(jsonResponse(currentCvs));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MyCvsPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Tạo CV mới/i }));
    const nameInput = screen.getByLabelText(/Tên CV/i);
    const posInput = screen.getByLabelText(/Vị trí ứng tuyển/i);
    expect(nameInput).toHaveFocus();

    const createForm = nameInput.closest('form');
    expect(createForm).not.toBeNull();

    // Empty name validation
    fireEvent.submit(createForm!);
    const nameError = await screen.findByText(/Vui lòng nhập tên CV/);
    const nameErrorContainer = nameError.closest('p');
    expect(nameErrorContainer).not.toBeNull();
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(nameInput).toHaveAttribute('aria-describedby', nameErrorContainer!.id);

    // Huỷ resets fields and clears errors
    fireEvent.change(nameInput, { target: { value: 'Nháp' } });
    fireEvent.change(posInput, { target: { value: 'Vị trí nháp' } });
    fireEvent.click(screen.getByRole('button', { name: /^Huỷ$/i }));
    expect(screen.queryByLabelText(/Tên CV/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tạo CV mới/i }));
    const reopenedName = screen.getByLabelText(/Tên CV/i);
    const reopenedPos = screen.getByLabelText(/Vị trí ứng tuyển/i);
    expect(reopenedName).toHaveValue('');
    expect(reopenedPos).toHaveValue('');
    expect(reopenedName).not.toHaveAttribute('aria-invalid');

    // Submit via form creates CV and focuses status notice
    fireEvent.change(reopenedName, { target: { value: 'CV Frontend' } });
    fireEvent.change(reopenedPos, { target: { value: 'ReactJS Fresher' } });
    fireEvent.submit(reopenedName.closest('form')!);

    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent(/Đã tạo CV “CV Frontend”/);
    await waitFor(() => expect(notice).toHaveFocus());

    // Creating past 5 CV cap shows 409 copy with "Lỗi:" prefix
    fireEvent.click(screen.getByRole('button', { name: /Tạo CV mới/i }));
    fireEvent.change(screen.getByLabelText(/Tên CV/i), { target: { value: 'CV thứ 6' } });
    fireEvent.click(screen.getByRole('button', { name: /^Tạo CV$/i }));

    const limitAlert = await screen.findByRole('alert');
    expect(limitAlert).toHaveTextContent(/Lỗi:/);
    expect(limitAlert).toHaveTextContent(/Mỗi ứng viên chỉ được tạo tối đa 5 CV/);
  });

  it('supports inline rename and position edit via PUT /api/v1/cvs/{id}', async () => {
    const updatedCv: Cv = {
      ...CVS[0],
      name: 'CV Java Senior',
      targetPosition: 'Senior Java Engineer',
    };
    let currentCvs: Cv[] = [...CVS];

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/cvs/1') && init?.method === 'PUT') {
        currentCvs = [updatedCv];
        return Promise.resolve(jsonResponse(updatedCv));
      }
      if (url.endsWith('/api/v1/cvs/1/catalog')) {
        return Promise.resolve(jsonResponse(CATALOG));
      }
      return Promise.resolve(jsonResponse(currentCvs));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MyCvsPage />);

    const editBtn = await screen.findByRole('button', { name: /Đổi tên \/ Vị trí/i });
    fireEvent.click(editBtn);

    const editNameInput = screen.getByLabelText(/Tên CV mới/i);
    const editPosInput = screen.getByLabelText(/Vị trí ứng tuyển mới/i);
    expect(editNameInput).toHaveFocus();
    expect(editNameInput).toHaveValue('CV Java Backend');
    expect(editPosInput).toHaveValue('Java Backend Fresher');

    fireEvent.change(editNameInput, { target: { value: 'CV Java Senior' } });
    fireEvent.change(editPosInput, { target: { value: 'Senior Java Engineer' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thông tin CV/i }));

    await waitFor(() => {
      const putCall = fetchMock.mock.calls.find(
        ([input, init]) => String(input).endsWith('/api/v1/cvs/1') && init?.method === 'PUT',
      );
      expect(putCall).toBeTruthy();
      expect(JSON.parse(String(putCall?.[1]?.body))).toEqual({
        name: 'CV Java Senior',
        targetPosition: 'Senior Java Engineer',
      });
    });

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent(/Đã cập nhật thông tin CV “CV Java Senior”/);
    await waitFor(() => expect(status).toHaveFocus());
  });

  it('uses a portaled .rj-dialog modal for delete confirmation with Escape, scroll lock, and focus restoration', async () => {
    let currentCvs: Cv[] = [...CVS];
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/cvs/1') && init?.method === 'DELETE') {
        currentCvs = [];
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (url.endsWith('/api/v1/cvs/1/catalog')) {
        return Promise.resolve(jsonResponse(CATALOG));
      }
      return Promise.resolve(jsonResponse(currentCvs));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MyCvsPage />);

    const deleteBtn = await screen.findByRole('button', { name: /Xoá CV Java Backend/i });
    deleteBtn.focus();
    fireEvent.click(deleteBtn);

    const dialog = await screen.findByRole('dialog', { name: /Xác nhận xoá CV/i });
    expect(dialog).toHaveClass('rj-dialog');
    expect(dialog.closest('.rj-dialog-backdrop')?.parentElement).toBe(document.body);
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

    // Focus trap cycles Tab / Shift+Tab inside the dialog
    const cancelBtn = within(dialog).getByRole('button', { name: /^Huỷ$/i });
    const confirmBtn = within(dialog).getByRole('button', { name: /^Xác nhận xoá$/i });
    const closeBtn = within(dialog).getByRole('button', { name: /Đóng hộp thoại/i });
    expect(cancelBtn).toHaveFocus();
    confirmBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(closeBtn).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(confirmBtn).toHaveFocus();

    // Escape closes dialog without deleting and restores focus to trigger button
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(deleteBtn).toHaveFocus();
    });
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);

    // Confirm delete calls DELETE, closes dialog, and moves focus to status banner
    fireEvent.click(deleteBtn);
    const reopenedDialog = await screen.findByRole('dialog', { name: /Xác nhận xoá CV/i });
    fireEvent.click(within(reopenedDialog).getByRole('button', { name: /^Xác nhận xoá$/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
    });

    const noticeText = await screen.findByText(/Đã xoá CV “CV Java Backend”/);
    const notice = noticeText.closest('[role="status"]');
    expect(notice).not.toBeNull();
    await waitFor(() => expect(notice).toHaveFocus());
  });

  it('restores first CV selection and fetches catalog when clicking "Thử lại" after initial load error', async () => {
    let attempt = 0;
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/v1/cvs')) {
        attempt += 1;
        if (attempt === 1) {
          return Promise.resolve(jsonResponse({ code: 'INTERNAL_SERVER_ERROR' }, 500));
        }
        return Promise.resolve(jsonResponse(CVS));
      }
      if (url.endsWith('/api/v1/cvs/1/catalog')) {
        return Promise.resolve(jsonResponse(CATALOG));
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MyCvsPage />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Lỗi:/);

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    expect((await screen.findAllByText('CV Java Backend')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Lập trình Java')).length).toBeGreaterThan(0);
  });

  it('opens the AI compare dialog from the SUMMARY card and requests an AI draft', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/v1/cvs/1/ai-write') && method === 'POST') {
        return Promise.resolve(
          jsonResponse(
            {
              id: 7,
              cvId: 1,
              section: 'SUMMARY',
              projectId: null,
              targetJobId: null,
              output: 'Lập trình viên Backend với nền tảng Java, Spring Boot và Kubernetes.',
              warnings: [{ kind: 'UNSUPPORTED_CLAIM', value: 'Kubernetes' }],
              status: 'DRAFT',
              createdAt: '2026-12-07T09:00:00Z',
              currentText: 'Sinh viên kỹ sư phần mềm.',
            },
            201,
          ),
        );
      }
      if (url.includes('/api/v1/cvs/1/ai-drafts')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 5, totalItems: 0, totalPages: 0 }),
        );
      }
      if (url.endsWith('/api/v1/cvs/1/catalog')) {
        return Promise.resolve(jsonResponse(CATALOG));
      }
      return Promise.resolve(jsonResponse(CVS));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MyCvsPage />);

    const aiBtn = await screen.findByRole('button', { name: /AI viết giúp/i });
    await waitFor(() => expect(aiBtn).not.toBeDisabled());
    fireEvent.click(aiBtn);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(await screen.findByText('Kubernetes', { selector: 'mark' })).toBeInTheDocument();
    const writeCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input).endsWith('/api/v1/cvs/1/ai-write') && init?.method === 'POST',
    );
    expect(writeCall).toBeTruthy();
    expect(JSON.parse(String(writeCall?.[1]?.body))).toMatchObject({ section: 'SUMMARY' });
  });

  it('renders PROJECT "AI viết giúp" outside <label>, accepts draft to update catalog and focus status banner, and restores focus on Escape', async () => {
    const cvsWithProjects: Cv[] = [
      {
        ...CVS[0],
        sections: [
          ...CVS[0].sections,
          {
            section: 'PROJECTS',
            label: 'Dự án',
            itemIds: [],
            sortOrder: 2,
            included: true,
          },
        ],
      },
    ];
    const currentSummary = 'Sinh viên kỹ sư phần mềm.';
    let currentProjectDesc = 'Mô tả dự án ban đầu.';
    const buildCatalog = (): CvContent => ({
      ...CATALOG,
      summary: currentSummary,
      sections: [
        ...CATALOG.sections,
        {
          type: 'PROJECTS',
          label: 'Dự án',
          items: [
            {
              id: 101,
              title: 'Rikkei Jobs',
              subtitle: 'Spring Boot · React',
              period: '2026',
              description: currentProjectDesc,
              techStack: 'Java, React',
              level: null,
              score: null,
              verified: true,
              details: [],
            },
          ],
        },
      ],
    });

    const projectDraft = {
      id: 19,
      cvId: 1,
      section: 'PROJECT',
      projectId: 101,
      targetJobId: null,
      output: 'Xây dựng hệ thống tuyển dụng Rikkei Jobs với Java và React.',
      warnings: [],
      status: 'DRAFT',
      createdAt: '2026-12-07T09:00:00Z',
      currentText: 'Mô tả dự án ban đầu.',
    };

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/v1/cvs/1/ai-write') && method === 'POST') {
        return Promise.resolve(jsonResponse(projectDraft, 201));
      }
      if (url.includes('/api/v1/cvs/1/ai-drafts')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 5, totalItems: 0, totalPages: 0 }),
        );
      }
      if (url.endsWith('/api/v1/ai-drafts/19/accept') && method === 'POST') {
        currentProjectDesc = projectDraft.output;
        return Promise.resolve(jsonResponse({ ...projectDraft, status: 'ACCEPTED' }));
      }
      if (url.endsWith('/api/v1/cvs/1/catalog')) {
        return Promise.resolve(jsonResponse(buildCatalog()));
      }
      return Promise.resolve(jsonResponse(cvsWithProjects));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MyCvsPage />);

    const projectTrigger = await screen.findByRole('button', {
      name: 'AI viết giúp mô tả dự án Rikkei Jobs',
    });
    expect(projectTrigger).toHaveClass('hs04-link');
    expect(projectTrigger.closest('label')).toBeNull();
    expect(projectTrigger.closest('li')).toHaveClass('rj-stack-xs');

    // Escape closes dialog and restores focus to trigger
    projectTrigger.focus();
    fireEvent.click(projectTrigger);
    await screen.findByRole('dialog');
    await screen.findByText('Xây dựng hệ thống tuyển dụng Rikkei Jobs với Java và React.');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(projectTrigger).toHaveFocus();
    });

    // Accept closes dialog, refreshes catalog preview, and moves focus to status banner
    fireEvent.click(projectTrigger);
    await screen.findByRole('dialog');
    fireEvent.click(await screen.findByRole('button', { name: /Dùng bản này/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent(/Đã áp dụng bản AI vào mô tả dự án của CV/);
    await waitFor(() => expect(status).toHaveFocus());
    const previewRegion = screen.getByRole('region', { name: 'Xem trước CV' });
    expect(
      await within(previewRegion).findByText(
        'Xây dựng hệ thống tuyển dụng Rikkei Jobs với Java và React.',
      ),
    ).toBeInTheDocument();
  });

  it('keeps focus on status banner when accepting SUMMARY twice in a row and falls back currentText to headline when summary is blank', async () => {
    let summaryText: string | null = '   ';
    let draftSeq = 0;
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/v1/cvs/1/ai-write') && method === 'POST') {
        draftSeq += 1;
        return Promise.resolve(
          jsonResponse(
            {
              id: 30 + draftSeq,
              cvId: 1,
              section: 'SUMMARY',
              projectId: null,
              targetJobId: null,
              output: `Bản giới thiệu AI lần ${draftSeq}.`,
              warnings: [],
              status: 'DRAFT',
              createdAt: '2026-12-07T09:00:00Z',
              currentText: summaryText?.trim() ? summaryText : 'Lập trình viên Backend',
            },
            201,
          ),
        );
      }
      if (url.includes('/api/v1/cvs/1/ai-drafts')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 5, totalItems: 0, totalPages: 0 }),
        );
      }
      if (url.endsWith('/api/v1/ai-drafts/31/accept') && method === 'POST') {
        summaryText = 'Bản giới thiệu AI lần 1.';
        return Promise.resolve(
          jsonResponse({
            id: 31,
            cvId: 1,
            section: 'SUMMARY',
            projectId: null,
            targetJobId: null,
            output: 'Bản giới thiệu AI lần 1.',
            warnings: [],
            status: 'ACCEPTED',
            createdAt: '2026-12-07T09:00:00Z',
            currentText: 'Lập trình viên Backend',
          }),
        );
      }
      if (url.endsWith('/api/v1/ai-drafts/32/accept') && method === 'POST') {
        summaryText = 'Bản giới thiệu AI lần 2.';
        return Promise.resolve(
          jsonResponse({
            id: 32,
            cvId: 1,
            section: 'SUMMARY',
            projectId: null,
            targetJobId: null,
            output: 'Bản giới thiệu AI lần 2.',
            warnings: [],
            status: 'ACCEPTED',
            createdAt: '2026-12-07T09:00:00Z',
            currentText: 'Bản giới thiệu AI lần 1.',
          }),
        );
      }
      if (url.endsWith('/api/v1/cvs/1/catalog')) {
        return Promise.resolve(
          jsonResponse({
            ...CATALOG,
            summary: summaryText,
          }),
        );
      }
      return Promise.resolve(jsonResponse(CVS));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MyCvsPage />);

    const aiBtn = await screen.findByRole('button', { name: /AI viết giúp/i });
    await waitFor(() => expect(aiBtn).not.toBeDisabled());
    fireEvent.click(aiBtn);

    const dialog1 = await screen.findByRole('dialog');
    const currentRegion1 = within(dialog1).getByRole('region', { name: 'Nội dung hiện tại' });
    expect(currentRegion1).toHaveTextContent('Lập trình viên Backend');
    expect(currentRegion1).not.toHaveTextContent('Mục này đang trống trong hồ sơ.');

    fireEvent.click(await within(dialog1).findByRole('button', { name: /Dùng bản này/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const status1 = await screen.findByRole('status');
    await waitFor(() => expect(status1).toHaveFocus());

    // Accept SUMMARY a second time in a row (same notice string)
    fireEvent.click(screen.getByRole('button', { name: /AI viết giúp/i }));
    const dialog2 = await screen.findByRole('dialog');
    fireEvent.click(await within(dialog2).findByRole('button', { name: /Dùng bản này/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const status2 = await screen.findByRole('status');
    await waitFor(() => expect(status2).toHaveFocus());
    expect(document.activeElement).not.toBe(document.body);
  });

  it('disables SUMMARY "AI viết giúp" while catalog is still loading', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/v1/cvs/1/catalog')) {
        return new Promise<Response>(() => {});
      }
      return Promise.resolve(jsonResponse(CVS));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MyCvsPage />);

    const aiBtn = await screen.findByRole('button', { name: /AI viết giúp/i });
    expect(aiBtn).toBeDisabled();
  });
});
