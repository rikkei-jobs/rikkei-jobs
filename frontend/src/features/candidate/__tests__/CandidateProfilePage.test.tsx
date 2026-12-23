import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent, act } from '@testing-library/react';
import { CandidateProfilePage } from '../pages/CandidateProfilePage';
import type { CandidateProfile, Certificate, Education } from '../api/profileTypes';
import type { SkillProfileItem } from '../api/skillProfile';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';

const PROFILE: CandidateProfile = {
  userId: 1,
  fullName: 'Nguyễn Văn An',
  dob: '2003-04-12',
  gender: 'MALE',
  phone: '0901234567',
  email: 'candidate1@rikkeijobs.test',
  address: 'Hà Nội',
  avatarUrl: null,
  headline: 'Lập trình viên Backend',
  summary: 'Sinh viên kỹ sư phần mềm.',
  program: 'Kỹ sư phần mềm',
  classCode: 'KS25-CNTT1',
  courseName: 'K25',
  publicProfile: false,
  updatedAt: '2026-11-28T00:00:00Z',
};

const EDUCATIONS: Education[] = [
  {
    id: 1,
    school: 'Đại học Rikkei',
    major: 'Kỹ thuật phần mềm',
    fromDate: '2021-09-01',
    toDate: '2025-06-30',
    gpa: 3.45,
    note: null,
  },
];

const CERTIFICATES: Certificate[] = [
  {
    id: 1,
    name: 'AWS Certified Cloud Practitioner',
    issuer: 'Amazon Web Services',
    issuedAt: '2025-03-15',
    expiresAt: '2028-03-15',
    fileUrl: null,
    fileType: null,
  },
];

const SKILLS: SkillProfileItem[] = [
  {
    skill: { id: 1, code: 'JAVA', name: 'Lập trình Java', group: 'PROGRAMMING' },
    verifiedScore: 79.07,
    selfScore: 90,
    level: 'ADVANCED',
    evidences: [],
  },
];

const jsonResponse = (body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

type FetchCall = readonly [input: RequestInfo | URL, init?: RequestInit];

const mockFetch = (
  employmentRecords: readonly unknown[] = [],
  internships: readonly unknown[] = [],
) => {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    void init;
    const url = new URL(String(input), 'http://localhost').pathname;
    if (url.endsWith('/api/v1/me/employment-records')) {
      return Promise.resolve(jsonResponse(employmentRecords));
    }
    if (url.endsWith('/api/v1/profiles/me/internships')) {
      return Promise.resolve(jsonResponse(internships));
    }
    if (url.endsWith('/api/v1/profiles/me/educations')) {
      return Promise.resolve(jsonResponse(EDUCATIONS));
    }
    if (url.endsWith('/api/v1/profiles/me/certificates')) {
      return Promise.resolve(jsonResponse(CERTIFICATES));
    }
    if (url.endsWith('/api/v1/profiles/me/skills')) {
      return Promise.resolve(jsonResponse(SKILLS));
    }
    if (url.endsWith('/api/v1/profiles/me/visibility')) {
      return Promise.resolve(
        jsonResponse({
          visibility: 'PRIVATE',
          publicProfile: false,
          visibleToRecruiters: false,
          lastRejectionReason: null,
          consentAt: null,
          consentWithdrawnAt: null,
        }),
      );
    }
    if (url.endsWith('/api/v1/profiles/me/review-history')) {
      return Promise.resolve(
        jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
      );
    }
    if (url.endsWith('/api/v1/profiles/me')) {
      if (url.endsWith('/api/v1/profiles/me/visibility')) {
        return Promise.resolve(
          jsonResponse({
            visibility: 'PRIVATE',
            publicProfile: false,
            visibleToRecruiters: false,
            lastRejectionReason: null,
            consentAt: null,
            consentWithdrawnAt: null,
          }),
        );
      }
      if (url.endsWith('/api/v1/profiles/me/review-history')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
        );
      }
      return Promise.resolve(jsonResponse(PROFILE));
    }
    return Promise.resolve(jsonResponse({}));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('CandidateProfilePage (HS-02)', () => {
  beforeEach(() => {
    resetScrollLockForTests();
    setAuthToken('test-token');
    resetAuthSessionState();
  });

  afterEach(() => {
    resetScrollLockForTests();
    setAuthToken(null);
    setAuthSessionHandlers({});
    vi.restoreAllMocks();
    // Remove any global fetch stub installed by the test.
    delete (globalThis as { fetch?: unknown }).fetch;
  });

  it('renders the four HS-02 blocks with LMS-locked fields', async () => {
    mockFetch();
    render(<CandidateProfilePage />);

    await waitFor(() => expect(screen.getByText('Hồ sơ của tôi')).toBeInTheDocument());

    expect(screen.getByRole('heading', { name: 'Thông tin' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Học vấn' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Kỹ năng tự đánh giá' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Chứng chỉ' })).toBeInTheDocument();

    expect(screen.getByText('Lấy từ LMS')).toBeInTheDocument();
    expect(screen.getByText('KS25-CNTT1')).toBeInTheDocument();
    expect(screen.getByText('K25')).toBeInTheDocument();
    expect(screen.getByText('Kỹ sư phần mềm')).toBeInTheDocument();
  });

  it('shows education and certificate entries from the API', async () => {
    mockFetch();
    render(<CandidateProfilePage />);

    await waitFor(() => expect(screen.getByText('Đại học Rikkei')).toBeInTheDocument());
    expect(screen.getByText(/AWS Certified Cloud Practitioner/)).toBeInTheDocument();
  });

  it('labels verified skills and shows the self-declared score', async () => {
    mockFetch();
    render(<CandidateProfilePage />);

    await waitFor(() => expect(screen.getByText('Lập trình Java')).toBeInTheDocument());
    expect(screen.getByText(/Đã xác thực 79/)).toBeInTheDocument();
    expect(screen.getByText(/Tự khai 90/)).toBeInTheDocument();
  });

  it('confirms that the profile information was saved', async () => {
    mockFetch();
    render(<CandidateProfilePage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Lưu thông tin' }));

    expect(await screen.findByText('Đã lưu thông tin.')).toBeInTheDocument();
  });

  it('blocks an invalid Vietnamese phone number before calling the API', async () => {
    const fetchMock = mockFetch();
    render(<CandidateProfilePage />);

    await waitFor(() => expect(screen.getByLabelText('Số điện thoại')).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText('Số điện thoại'), {
      target: { value: '12345' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thông tin' }));

    expect(
      await screen.findByText('Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0'),
    ).toBeInTheDocument();

    const putCalls = (fetchMock.mock.calls as readonly FetchCall[]).filter(
      (call) => call[1]?.method === 'PUT',
    );
    expect(putCalls).toHaveLength(0);
  });

  it('validates the email format', async () => {
    mockFetch();
    render(<CandidateProfilePage />);

    await waitFor(() => expect(screen.getByLabelText('Email')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thông tin' }));

    expect(await screen.findByText('Email không đúng định dạng')).toBeInTheDocument();
  });

  it('sends a PUT with only editable fields and keeps LMS fields out of the payload', async () => {
    const fetchMock = mockFetch();
    render(<CandidateProfilePage />);

    await waitFor(() => expect(screen.getByLabelText('Số điện thoại')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Số điện thoại'), {
      target: { value: '0912345678' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thông tin' }));

    await waitFor(() => {
      const putCall = (fetchMock.mock.calls as readonly FetchCall[]).find(
        (call) => call[1]?.method === 'PUT',
      );
      expect(putCall).toBeDefined();
      const body = JSON.parse(String(putCall?.[1]?.body));
      expect(body.phone).toBe('0912345678');
      expect(body.program).toBeUndefined();
      expect(body.classCode).toBeUndefined();
      expect(body.courseName).toBeUndefined();
      expect(body.publicProfile).toBeUndefined();
    });
  });

  it('renders the empty state for education and certificates when lists are empty', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = new URL(String(input), 'http://localhost').pathname;
        if (url.endsWith('/api/v1/profiles/me')) {
          if (url.endsWith('/api/v1/profiles/me/visibility')) {
            return Promise.resolve(
              jsonResponse({
                visibility: 'PRIVATE',
                publicProfile: false,
                visibleToRecruiters: false,
                lastRejectionReason: null,
                consentAt: null,
                consentWithdrawnAt: null,
              }),
            );
          }
          if (url.endsWith('/api/v1/profiles/me/review-history')) {
            return Promise.resolve(
              jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
            );
          }
          return Promise.resolve(jsonResponse(PROFILE));
        }
        if (url.endsWith('/api/v1/profiles/me/visibility')) {
          return Promise.resolve(
            jsonResponse({
              visibility: 'PRIVATE',
              publicProfile: false,
              visibleToRecruiters: false,
              lastRejectionReason: null,
              consentAt: null,
              consentWithdrawnAt: null,
            }),
          );
        }
        if (url.endsWith('/api/v1/profiles/me/review-history')) {
          return Promise.resolve(
            jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
          );
        }
        return Promise.resolve(jsonResponse([]));
      }),
    );

    render(<CandidateProfilePage />);

    await waitFor(() => expect(screen.getByText('Chưa có thông tin học vấn.')).toBeInTheDocument());
    expect(screen.getByText('Chưa có chứng chỉ nào.')).toBeInTheDocument();
    expect(screen.getByText('Chưa có kỹ năng nào trong hồ sơ.')).toBeInTheDocument();
  });

  it('shows a retry affordance when the profile request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify({ code: 'UNAUTHORIZED', message: 'no' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          }),
        ),
      ),
    );

    render(<CandidateProfilePage />);

    await waitFor(() =>
      expect(
        screen.getByText('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'),
      ).toBeInTheDocument(),
    );
  });

  it('renders an add-education form with a required school field', async () => {
    mockFetch();
    render(<CandidateProfilePage />);

    await waitFor(() => expect(screen.getByText('Đại học Rikkei')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Thêm học vấn' }));

    const form = screen.getByLabelText('Trường').closest('form');
    expect(form).not.toBeNull();
    fireEvent.click(within(form as HTMLElement).getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Tên trường không được để trống')).toBeInTheDocument();
  });

  it('opens a certificate attachment through httpClient.requestBlob with the Bearer token', async () => {
    const withAttachment: Certificate[] = [
      {
        ...CERTIFICATES[0],
        fileUrl: '/api/v1/files/7',
        fileType: 'PDF',
      },
    ];
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      void init;
      const url = new URL(String(input), 'http://localhost').pathname;
      if (url.endsWith('/api/v1/profiles/me/educations')) {
        return Promise.resolve(jsonResponse(EDUCATIONS));
      }
      if (url.endsWith('/api/v1/profiles/me/certificates')) {
        return Promise.resolve(jsonResponse(withAttachment));
      }
      if (url.endsWith('/api/v1/profiles/me/skills')) {
        return Promise.resolve(jsonResponse(SKILLS));
      }
      if (url.endsWith('/api/v1/profiles/me/visibility')) {
        return Promise.resolve(
          jsonResponse({
            visibility: 'PRIVATE',
            publicProfile: false,
            visibleToRecruiters: false,
            lastRejectionReason: null,
            consentAt: null,
            consentWithdrawnAt: null,
          }),
        );
      }
      if (url.endsWith('/api/v1/profiles/me/review-history')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
        );
      }
      if (url.endsWith('/api/v1/files/7')) {
        return Promise.resolve(
          new Response(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), {
            status: 200,
            headers: { 'Content-Type': 'application/pdf' },
          }),
        );
      }
      if (url.endsWith('/api/v1/profiles/me/visibility')) {
        return Promise.resolve(
          jsonResponse({
            visibility: 'PRIVATE',
            publicProfile: false,
            visibleToRecruiters: false,
            lastRejectionReason: null,
            consentAt: null,
            consentWithdrawnAt: null,
          }),
        );
      }
      if (url.endsWith('/api/v1/profiles/me/review-history')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
        );
      }
      return Promise.resolve(jsonResponse(PROFILE));
    });
    vi.stubGlobal('fetch', fetchMock);

    const createObjectURL = vi.fn(() => 'blob:certificate-7');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURL,
    });
    const openMock = vi.fn(() => ({}) as Window);
    vi.stubGlobal('open', openMock);

    render(<CandidateProfilePage />);

    const link = await screen.findByRole('button', { name: /Xem tệp đính kèm \(PDF\)/ });
    fireEvent.click(link);

    await waitFor(() =>
      expect(openMock).toHaveBeenCalledWith('blob:certificate-7', '_blank', 'noopener,noreferrer'),
    );
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const fileCall = fetchMock.mock.calls.find(([input]) =>
      String(input).endsWith('/api/v1/files/7'),
    );
    expect(fileCall).toBeDefined();
    const init = fileCall?.[1] as RequestInit | undefined;
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer test-token');
  });

  it('shows an inline error when the certificate attachment cannot be loaded', async () => {
    const withAttachment: Certificate[] = [
      {
        ...CERTIFICATES[0],
        fileUrl: '/api/v1/files/9',
        fileType: 'PNG',
      },
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = new URL(String(input), 'http://localhost').pathname;
        if (url.endsWith('/api/v1/profiles/me/educations')) {
          return Promise.resolve(jsonResponse(EDUCATIONS));
        }
        if (url.endsWith('/api/v1/profiles/me/certificates')) {
          return Promise.resolve(jsonResponse(withAttachment));
        }
        if (url.endsWith('/api/v1/profiles/me/skills')) {
          return Promise.resolve(jsonResponse(SKILLS));
        }
        if (url.endsWith('/api/v1/profiles/me/visibility')) {
          return Promise.resolve(
            jsonResponse({
              visibility: 'PRIVATE',
              publicProfile: false,
              visibleToRecruiters: false,
              lastRejectionReason: null,
              consentAt: null,
              consentWithdrawnAt: null,
            }),
          );
        }
        if (url.endsWith('/api/v1/profiles/me/review-history')) {
          return Promise.resolve(
            jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
          );
        }
        if (url.endsWith('/api/v1/files/9')) {
          return Promise.resolve(
            new Response(JSON.stringify({ code: 'NOT_FOUND', message: 'missing' }), {
              status: 404,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        if (url.endsWith('/api/v1/profiles/me/visibility')) {
          return Promise.resolve(
            jsonResponse({
              visibility: 'PRIVATE',
              publicProfile: false,
              visibleToRecruiters: false,
              lastRejectionReason: null,
              consentAt: null,
              consentWithdrawnAt: null,
            }),
          );
        }
        if (url.endsWith('/api/v1/profiles/me/review-history')) {
          return Promise.resolve(
            jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
          );
        }
        return Promise.resolve(jsonResponse(PROFILE));
      }),
    );

    render(<CandidateProfilePage />);

    fireEvent.click(await screen.findByRole('button', { name: /Xem tệp đính kèm \(PNG\)/ }));

    expect(
      await screen.findByText('Không thể mở tệp đính kèm. Vui lòng thử lại sau.'),
    ).toBeInTheDocument();
  });

  it('rejects today local date for dob and links aria-describedby, aria-invalid, and focus on first invalid ProfileInfo field', async () => {
    const fetchMock = mockFetch();
    render(<CandidateProfilePage />);

    const dobInput = await screen.findByLabelText('Ngày sinh');
    const now = new Date();
    const todayLocal = `${String(now.getFullYear()).padStart(4, '0')}-${String(
      now.getMonth() + 1,
    ).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    fireEvent.change(dobInput, { target: { value: todayLocal } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thông tin' }));

    expect(await screen.findByText('Ngày sinh phải là ngày trong quá khứ')).toBeInTheDocument();
    expect(dobInput).toHaveAttribute('aria-invalid', 'true');
    expect(dobInput).toHaveAttribute('aria-describedby', 'hs02-dob-error');
    expect(dobInput).toHaveFocus();

    const fullNameInput = screen.getByLabelText('Họ và tên');
    const emailInput = screen.getByLabelText('Email');
    fireEvent.change(fullNameInput, { target: { value: '   ' } });
    fireEvent.change(emailInput, { target: { value: 'bad-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thông tin' }));

    expect(await screen.findByText('Họ và tên không được để trống')).toBeInTheDocument();
    expect(fullNameInput).toHaveAttribute('aria-invalid', 'true');
    expect(fullNameInput).toHaveAttribute('aria-describedby', 'hs02-fullname-error');
    expect(fullNameInput).toHaveFocus();

    fireEvent.change(fullNameInput, { target: { value: 'Nguyễn Văn An' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thông tin' }));
    expect(emailInput).toHaveAttribute('aria-invalid', 'true');
    expect(emailInput).toHaveAttribute('aria-describedby', 'hs02-email-error');
    expect(emailInput).toHaveFocus();

    const putCalls = (fetchMock.mock.calls as readonly FetchCall[]).filter(
      (call) => call[1]?.method === 'PUT',
    );
    expect(putCalls).toHaveLength(0);
  });

  it('manages Education portaled .rj-dialog focus trap, field validation focus, server error persistence, Escape, and delete confirmation', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), 'http://localhost').pathname;
        if (url.endsWith('/api/v1/profiles/me/educations') && init?.method === 'POST') {
          return Promise.resolve(
            new Response(JSON.stringify({ code: 'BAD_REQUEST', message: 'bad' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        if (url.includes('/api/v1/profiles/me/educations/') && init?.method === 'DELETE') {
          return Promise.resolve(
            new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'fail' }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        if (url.endsWith('/api/v1/profiles/me/educations')) {
          return Promise.resolve(jsonResponse(EDUCATIONS));
        }
        if (url.endsWith('/api/v1/profiles/me/certificates')) {
          return Promise.resolve(jsonResponse(CERTIFICATES));
        }
        if (url.endsWith('/api/v1/profiles/me/skills')) {
          return Promise.resolve(jsonResponse(SKILLS));
        }
        if (url.endsWith('/api/v1/profiles/me/visibility')) {
          return Promise.resolve(
            jsonResponse({
              visibility: 'PRIVATE',
              publicProfile: false,
              visibleToRecruiters: false,
              lastRejectionReason: null,
              consentAt: null,
              consentWithdrawnAt: null,
            }),
          );
        }
        if (url.endsWith('/api/v1/profiles/me/review-history')) {
          return Promise.resolve(
            jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
          );
        }
        return Promise.resolve(jsonResponse(PROFILE));
      }),
    );

    render(<CandidateProfilePage />);
    const addBtn = await screen.findByRole('button', { name: 'Thêm học vấn' });
    addBtn.focus();
    fireEvent.click(addBtn);

    const dialog = await screen.findByRole('dialog', { name: 'Thêm học vấn' });
    expect(dialog.closest('.rj-dialog-backdrop')?.parentElement).toBe(document.body);
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

    const dialogScope = within(dialog);
    const schoolInput = dialogScope.getByLabelText('Trường');
    await waitFor(() => expect(schoolInput).toHaveFocus());

    // Invalid empty school -> focuses school with aria-describedby
    fireEvent.click(dialogScope.getByRole('button', { name: 'Lưu' }));
    expect(await dialogScope.findByText('Tên trường không được để trống')).toBeInTheDocument();
    expect(schoolInput).toHaveAttribute('aria-invalid', 'true');
    expect(schoolInput).toHaveAttribute('aria-describedby', 'hs02-edu-school-error');
    expect(schoolInput).toHaveFocus();

    // Fill school, set invalid GPA -> focuses GPA
    fireEvent.change(schoolInput, { target: { value: 'ĐH Bách Khoa' } });
    const gpaInput = dialogScope.getByLabelText('GPA (0-10)');
    fireEvent.change(gpaInput, { target: { value: '12' } });
    fireEvent.click(dialogScope.getByRole('button', { name: 'Lưu' }));
    expect(
      await dialogScope.findByText('Điểm trung bình phải nằm trong khoảng 0 đến 10'),
    ).toBeInTheDocument();
    expect(gpaInput).toHaveAttribute('aria-invalid', 'true');
    expect(gpaInput).toHaveAttribute('aria-describedby', 'hs02-edu-gpa-error');
    expect(gpaInput).toHaveFocus();

    // Fix GPA, submit -> server 400 keeps dialog open and renders alert inside dialog
    fireEvent.change(gpaInput, { target: { value: '3.6' } });
    fireEvent.click(dialogScope.getByRole('button', { name: 'Lưu' }));
    expect(await dialogScope.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Thêm học vấn' })).toBeInTheDocument();
    await act(async () => {});

    // Focus trap Tab / Shift+Tab inside dialog
    const closeBtn = dialogScope.getByRole('button', { name: 'Đóng hộp thoại học vấn' });
    const saveBtn = dialogScope.getByRole('button', { name: 'Lưu' });
    closeBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(saveBtn).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(closeBtn).toHaveFocus();

    // Escape closes dialog, unlocks scroll, and restores focus to trigger button
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(addBtn).toHaveFocus();
    });

    // Delete dialog keeps open and renders alert inside dialog on failure
    const deleteBtn = screen.getByRole('button', { name: 'Xoá học vấn Đại học Rikkei' });
    deleteBtn.focus();
    fireEvent.click(deleteBtn);
    const delDialog = await screen.findByRole('dialog', { name: 'Xác nhận xoá học vấn' });
    fireEvent.click(within(delDialog).getByRole('button', { name: 'Xác nhận xoá' }));
    expect(await within(delDialog).findByRole('alert')).toBeInTheDocument();
    await act(async () => {});
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(deleteBtn).toHaveFocus();
    });
  });

  it('tracks per-row SelfSkills validation without disabling Save and focuses first invalid skill input', async () => {
    const twoSkills: SkillProfileItem[] = [
      ...SKILLS,
      {
        skill: { id: 2, code: 'REACT', name: 'ReactJS', group: 'FRONTEND' },
        verifiedScore: null,
        selfScore: 70,
        level: 'INTERMEDIATE',
        evidences: [],
      },
    ];
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost').pathname;
      if (url.endsWith('/api/v1/profiles/me/educations')) {
        return Promise.resolve(jsonResponse(EDUCATIONS));
      }
      if (url.endsWith('/api/v1/profiles/me/certificates')) {
        return Promise.resolve(jsonResponse(CERTIFICATES));
      }
      if (url.endsWith('/api/v1/profiles/me/skills')) {
        return Promise.resolve(jsonResponse(twoSkills));
      }
      if (url.endsWith('/api/v1/profiles/me/visibility')) {
        return Promise.resolve(
          jsonResponse({
            visibility: 'PRIVATE',
            publicProfile: false,
            visibleToRecruiters: false,
            lastRejectionReason: null,
            consentAt: null,
            consentWithdrawnAt: null,
          }),
        );
      }
      if (url.endsWith('/api/v1/profiles/me/review-history')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
        );
      }
      return Promise.resolve(jsonResponse(PROFILE));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<CandidateProfilePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cập nhật điểm tự đánh giá' }));

    const javaInput = screen.getByLabelText('Điểm tự đánh giá cho Lập trình Java');
    const reactInput = screen.getByLabelText('Điểm tự đánh giá cho ReactJS');
    fireEvent.change(javaInput, { target: { value: '80abc' } });
    fireEvent.change(reactInput, { target: { value: '120' } });

    const saveSkillsBtn = screen.getByRole('button', { name: 'Lưu kỹ năng tự đánh giá' });
    expect(saveSkillsBtn).toBeEnabled();
    fireEvent.click(saveSkillsBtn);

    expect(
      await screen.findAllByText('Điểm tự đánh giá phải nằm trong khoảng 0 đến 100.'),
    ).toHaveLength(2);
    expect(javaInput).toHaveAttribute('aria-invalid', 'true');
    expect(javaInput).toHaveAttribute('aria-describedby', 'hs02-skill-error-1');
    expect(reactInput).toHaveAttribute('aria-invalid', 'true');
    expect(reactInput).toHaveAttribute('aria-describedby', 'hs02-skill-error-2');
    expect(javaInput).toHaveFocus();

    const putCalls = (fetchMock.mock.calls as readonly FetchCall[]).filter(
      (call) => call[1]?.method === 'PUT',
    );
    expect(putCalls).toHaveLength(0);
  });

  it('shows Certificate upload progress, preserves failedUploadFile on error, blocks Escape while uploading, and succeeds on "Thử tải lại"', async () => {
    let resolveUpload!: (res: Response) => void;
    let uploadAttempt = 0;
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost').pathname;
      if (url.endsWith('/api/v1/files') && init?.method === 'POST') {
        uploadAttempt += 1;
        if (uploadAttempt === 1) {
          return new Promise<Response>((resolve) => {
            resolveUpload = resolve;
          });
        }
        return Promise.resolve(jsonResponse({ url: '/api/v1/files/88', fileType: 'PDF' }));
      }
      if (url.endsWith('/api/v1/profiles/me/certificates') && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse({
            id: 2,
            name: 'AWS Cert',
            issuer: null,
            issuedAt: null,
            expiresAt: null,
            fileUrl: '/api/v1/files/88',
            fileType: 'PDF',
          }),
        );
      }
      if (url.endsWith('/api/v1/profiles/me/educations')) {
        return Promise.resolve(jsonResponse(EDUCATIONS));
      }
      if (url.endsWith('/api/v1/profiles/me/certificates')) {
        return Promise.resolve(jsonResponse(CERTIFICATES));
      }
      if (url.endsWith('/api/v1/profiles/me/skills')) {
        return Promise.resolve(jsonResponse(SKILLS));
      }
      if (url.endsWith('/api/v1/profiles/me/visibility')) {
        return Promise.resolve(
          jsonResponse({
            visibility: 'PRIVATE',
            publicProfile: false,
            visibleToRecruiters: false,
            lastRejectionReason: null,
            consentAt: null,
            consentWithdrawnAt: null,
          }),
        );
      }
      if (url.endsWith('/api/v1/profiles/me/review-history')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
        );
      }
      return Promise.resolve(jsonResponse(PROFILE));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<CandidateProfilePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Thêm chứng chỉ' }));

    const dialog = await screen.findByRole('dialog', { name: 'Thêm chứng chỉ' });
    const dialogScope = within(dialog);

    // Empty name focuses #hs02-cert-name with aria-describedby
    fireEvent.click(dialogScope.getByRole('button', { name: 'Lưu' }));
    const nameInput = dialogScope.getByLabelText('Tên chứng chỉ');
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(nameInput).toHaveAttribute('aria-describedby', 'hs02-cert-name-error');
    expect(nameInput).toHaveFocus();

    fireEvent.change(nameInput, { target: { value: 'AWS Cert' } });
    const fileInput = dialogScope.getByLabelText(/Tệp đính kèm/i);
    const pdfFile = new File(['%PDF-1.4'], 'aws-cert.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    expect(await dialogScope.findByRole('status')).toHaveTextContent(
      'Đang tải tệp lên: aws-cert.pdf',
    );
    expect(
      dialogScope.getByRole('progressbar', { name: 'Đang tải tệp chứng chỉ' }),
    ).toBeInTheDocument();

    // Escape must not close dialog while upload is in progress
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'Thêm chứng chỉ' })).toBeInTheDocument();

    await act(async () => {
      resolveUpload(
        new Response(JSON.stringify({ code: 'INTERNAL_ERROR', message: 'fail' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      await Promise.resolve();
    });

    expect(await dialogScope.findByRole('alert')).toBeInTheDocument();
    expect(fileInput).toHaveAttribute('aria-invalid', 'true');
    expect(fileInput).toHaveAttribute('aria-describedby', 'hs02-cert-file-error');

    const retryUploadBtn = dialogScope.getByRole('button', { name: 'Thử tải lại' });
    fireEvent.click(retryUploadBtn);

    expect(await dialogScope.findByText('Đã đính kèm: PDF')).toBeInTheDocument();
    expect(dialogScope.queryByRole('button', { name: 'Thử tải lại' })).not.toBeInTheDocument();

    fireEvent.click(dialogScope.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => {
      const postCert = (fetchMock.mock.calls as readonly FetchCall[]).find(
        ([url, init]) =>
          String(url).endsWith('/api/v1/profiles/me/certificates') && init?.method === 'POST',
      );
      expect(postCert).toBeDefined();
      expect(JSON.parse(String(postCert?.[1]?.body))).toMatchObject({
        name: 'AWS Cert',
        fileUrl: '/api/v1/files/88',
        fileType: 'PDF',
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('rejects non-leap 2025-02-29, invalid month 2026-13-01, and UTC-boundary today/yesterday at 01:00+07:00 and 12:00+07:00 while accepting valid past dates', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-08T01:00:00+07:00'));
    try {
      // Verify isValidIsoCalendarDate rejects invalid calendar strings when present in profile state
      for (const invalidCalendarDob of ['2025-02-29', '2026-13-01']) {
        vi.stubGlobal(
          'fetch',
          vi.fn((input: RequestInfo | URL) => {
            const url = new URL(String(input), 'http://localhost').pathname;
            if (url.endsWith('/api/v1/profiles/me')) {
              return Promise.resolve(jsonResponse({ ...PROFILE, dob: invalidCalendarDob }));
            }
            if (url.endsWith('/api/v1/profiles/me/visibility')) {
              return Promise.resolve(
                jsonResponse({
                  visibility: 'PRIVATE',
                  publicProfile: false,
                  visibleToRecruiters: false,
                  lastRejectionReason: null,
                  consentAt: null,
                  consentWithdrawnAt: null,
                }),
              );
            }
            if (url.endsWith('/api/v1/profiles/me/review-history')) {
              return Promise.resolve(
                jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
              );
            }
            return Promise.resolve(jsonResponse([]));
          }),
        );
        const { unmount } = render(<CandidateProfilePage />);
        const saveBtn = await screen.findByRole('button', { name: 'Lưu thông tin' });
        const dobInput = screen.getByLabelText('Ngày sinh');
        fireEvent.click(saveBtn);
        expect(await screen.findByText('Ngày sinh phải là ngày trong quá khứ')).toBeInTheDocument();
        expect(dobInput).toHaveAttribute('aria-invalid', 'true');
        expect(dobInput).toHaveFocus();
        unmount();
      }

      const fetchMock = mockFetch();
      const { unmount } = render(<CandidateProfilePage />);
      const dobInput = await screen.findByLabelText('Ngày sinh');
      const saveBtn = screen.getByRole('button', { name: 'Lưu thông tin' });

      // At 2026-12-08T01:00:00+07:00 (2026-12-07T18:00:00Z), UTC today is 2026-12-07:
      // both 2026-12-07 (VN yesterday / UTC today) and 2026-12-08 (VN today) must be rejected.
      for (const badDob of ['2026-12-07', '2026-12-08']) {
        fireEvent.change(dobInput, { target: { value: badDob } });
        fireEvent.click(saveBtn);
        expect(await screen.findByText('Ngày sinh phải là ngày trong quá khứ')).toBeInTheDocument();
        expect(dobInput).toHaveAttribute('aria-invalid', 'true');
        expect(dobInput).toHaveFocus();
      }

      expect(
        (fetchMock.mock.calls as readonly FetchCall[]).filter((c) => c[1]?.method === 'PUT'),
      ).toHaveLength(0);

      fireEvent.change(dobInput, { target: { value: '2024-02-29' } });
      fireEvent.click(saveBtn);
      await waitFor(() => {
        const putCalls = (fetchMock.mock.calls as readonly FetchCall[]).filter(
          (c) => c[1]?.method === 'PUT',
        );
        expect(putCalls).toHaveLength(1);
        expect(JSON.parse(String(putCalls[0][1]?.body)).dob).toBe('2024-02-29');
      });

      fireEvent.change(dobInput, { target: { value: '2026-12-06' } });
      fireEvent.click(saveBtn);
      await waitFor(() => {
        const putCalls = (fetchMock.mock.calls as readonly FetchCall[]).filter(
          (c) => c[1]?.method === 'PUT',
        );
        expect(putCalls).toHaveLength(2);
        expect(JSON.parse(String(putCalls[1][1]?.body)).dob).toBe('2026-12-06');
      });
      unmount();

      // At 2026-12-08T12:00:00+07:00 (2026-12-08T05:00:00Z), UTC and VN today are both 2026-12-08:
      // 2026-12-08 is rejected and 2026-12-07 is accepted.
      vi.setSystemTime(new Date('2026-12-08T12:00:00+07:00'));
      const afternoonFetchMock = mockFetch();
      render(<CandidateProfilePage />);
      const afternoonDobInput = await screen.findByLabelText('Ngày sinh');
      const afternoonSaveBtn = screen.getByRole('button', { name: 'Lưu thông tin' });

      fireEvent.change(afternoonDobInput, { target: { value: '2026-12-08' } });
      fireEvent.click(afternoonSaveBtn);
      expect(await screen.findByText('Ngày sinh phải là ngày trong quá khứ')).toBeInTheDocument();
      expect(afternoonDobInput).toHaveAttribute('aria-invalid', 'true');
      expect(afternoonDobInput).toHaveFocus();
      expect(
        (afternoonFetchMock.mock.calls as readonly FetchCall[]).filter(
          (c) => c[1]?.method === 'PUT',
        ),
      ).toHaveLength(0);

      fireEvent.change(afternoonDobInput, { target: { value: '2026-12-07' } });
      fireEvent.click(afternoonSaveBtn);
      await waitFor(() => {
        const putCalls = (afternoonFetchMock.mock.calls as readonly FetchCall[]).filter(
          (c) => c[1]?.method === 'PUT',
        );
        expect(putCalls).toHaveLength(1);
        expect(JSON.parse(String(putCalls[0][1]?.body)).dob).toBe('2026-12-07');
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('enforces exact 5 MB Certificate limit, preserves prior fileUrl on failed replacement (.exe renamed .pdf 400), and discards stale upload after unmount', async () => {
    const withAttachment: Certificate[] = [
      {
        ...CERTIFICATES[0],
        fileUrl: '/api/v1/files/7',
        fileType: 'PDF',
      },
    ];
    let uploadAttempt = 0;
    let resolveStaleUpload!: (res: Response) => void;
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost').pathname;
      if (url.endsWith('/api/v1/files') && init?.method === 'POST') {
        uploadAttempt += 1;
        if (uploadAttempt === 1) {
          return Promise.resolve(
            new Response(JSON.stringify({ code: 'VALIDATION_ERROR', message: 'Invalid magic' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        if (uploadAttempt === 2) {
          return Promise.resolve(jsonResponse({ url: '/api/v1/files/99', fileType: 'PNG' }));
        }
        return new Promise<Response>((resolve) => {
          resolveStaleUpload = resolve;
        });
      }
      if (url.endsWith('/api/v1/profiles/me/educations')) {
        return Promise.resolve(jsonResponse(EDUCATIONS));
      }
      if (url.endsWith('/api/v1/profiles/me/certificates')) {
        return Promise.resolve(jsonResponse(withAttachment));
      }
      if (url.endsWith('/api/v1/profiles/me/skills')) {
        return Promise.resolve(jsonResponse(SKILLS));
      }
      if (url.endsWith('/api/v1/profiles/me/visibility')) {
        return Promise.resolve(
          jsonResponse({
            visibility: 'PRIVATE',
            publicProfile: false,
            visibleToRecruiters: false,
            lastRejectionReason: null,
            consentAt: null,
            consentWithdrawnAt: null,
          }),
        );
      }
      if (url.endsWith('/api/v1/profiles/me/review-history')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
        );
      }
      return Promise.resolve(jsonResponse(PROFILE));
    });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const { unmount } = render(<CandidateProfilePage />);
      fireEvent.click(
        await screen.findByRole('button', {
          name: `Sửa chứng chỉ ${CERTIFICATES[0].name}`,
        }),
      );

      const dialog = await screen.findByRole('dialog', { name: 'Sửa chứng chỉ' });
      const dialogScope = within(dialog);
      const fileInput = dialogScope.getByLabelText(/Tệp đính kèm/i);

      // 5 MB + 1 byte rejected client-side, prior attachment kept
      const over5Mb = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'over.pdf', {
        type: 'application/pdf',
      });
      fireEvent.change(fileInput, { target: { files: [over5Mb] } });
      expect(dialogScope.getByRole('alert')).toHaveTextContent(
        'Tệp tải lên vượt quá dung lượng cho phép (tối đa 5 MB)',
      );
      expect(dialogScope.getByText('Đã đính kèm: PDF')).toBeInTheDocument();
      expect(uploadAttempt).toBe(0);

      // Exact 5 MB (.exe renamed .pdf) reaches server, 400 keeps prior fileUrl + failedUploadFile
      const exact5MbSpoofed = new File([new Uint8Array(5 * 1024 * 1024)], 'payload.exe.pdf', {
        type: 'application/pdf',
      });
      fireEvent.change(fileInput, { target: { files: [exact5MbSpoofed] } });

      expect(await dialogScope.findByRole('alert')).toHaveTextContent(
        'Không thể tải tệp lên. Chỉ chấp nhận PDF, JPG hoặc PNG tối đa 5 MB.',
      );
      expect(uploadAttempt).toBe(1);
      expect(dialogScope.getByText('Đã đính kèm: PDF')).toBeInTheDocument();

      // Retry succeeds with exact failed File
      fireEvent.click(dialogScope.getByRole('button', { name: 'Thử tải lại' }));
      expect(await dialogScope.findByText('Đã đính kèm: PNG')).toBeInTheDocument();
      expect(uploadAttempt).toBe(2);

      // Start 3rd upload and unmount mid-flight -> stale resolve guarded by uploadSeqRef
      const thirdFile = new File(['%PDF-1.4'], 'stale.pdf', { type: 'application/pdf' });
      fireEvent.change(fileInput, { target: { files: [thirdFile] } });
      expect(await dialogScope.findByRole('status')).toHaveTextContent(
        'Đang tải tệp lên: stale.pdf',
      );
      unmount();

      await act(async () => {
        resolveStaleUpload(jsonResponse({ url: '/api/v1/files/100', fileType: 'PDF' }));
        await Promise.resolve();
      });

      const actWarnings = consoleErrorSpy.mock.calls
        .map((args: unknown[]) => args.map(String).join(' '))
        .filter((msg: string) => /act\(/i.test(msg) || /unmounted/i.test(msg));
      expect(actWarnings).toEqual([]);
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('validates SelfSkills boundary values (0, 100, -1, 100.5, whitespace) and focuses first invalid row when row 1 is valid', async () => {
    const threeSkills: SkillProfileItem[] = [
      ...SKILLS,
      {
        skill: { id: 2, code: 'REACT', name: 'ReactJS', group: 'FRONTEND' },
        verifiedScore: null,
        selfScore: 70,
        level: 'INTERMEDIATE',
        evidences: [],
      },
      {
        skill: { id: 3, code: 'SQL', name: 'PostgreSQL', group: 'DATABASE' },
        verifiedScore: null,
        selfScore: 60,
        level: 'INTERMEDIATE',
        evidences: [],
      },
    ];
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost').pathname;
      if (url.endsWith('/api/v1/profiles/me/self-skills') && init?.method === 'PUT') {
        return Promise.resolve(jsonResponse(threeSkills));
      }
      if (url.endsWith('/api/v1/profiles/me/educations')) {
        return Promise.resolve(jsonResponse(EDUCATIONS));
      }
      if (url.endsWith('/api/v1/profiles/me/certificates')) {
        return Promise.resolve(jsonResponse(CERTIFICATES));
      }
      if (url.endsWith('/api/v1/profiles/me/skills')) {
        return Promise.resolve(jsonResponse(threeSkills));
      }
      if (url.endsWith('/api/v1/profiles/me/visibility')) {
        return Promise.resolve(
          jsonResponse({
            visibility: 'PRIVATE',
            publicProfile: false,
            visibleToRecruiters: false,
            lastRejectionReason: null,
            consentAt: null,
            consentWithdrawnAt: null,
          }),
        );
      }
      if (url.endsWith('/api/v1/profiles/me/review-history')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
        );
      }
      return Promise.resolve(jsonResponse(PROFILE));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<CandidateProfilePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cập nhật điểm tự đánh giá' }));

    const javaInput = screen.getByLabelText('Điểm tự đánh giá cho Lập trình Java');
    const reactInput = screen.getByLabelText('Điểm tự đánh giá cho ReactJS');
    const sqlInput = screen.getByLabelText('Điểm tự đánh giá cho PostgreSQL');

    fireEvent.change(javaInput, { target: { value: '0' } });
    fireEvent.change(reactInput, { target: { value: '-1' } });
    fireEvent.change(sqlInput, { target: { value: '100.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu kỹ năng tự đánh giá' }));

    expect(
      await screen.findAllByText('Điểm tự đánh giá phải nằm trong khoảng 0 đến 100.'),
    ).toHaveLength(2);
    expect(javaInput).not.toHaveAttribute('aria-invalid', 'true');
    expect(reactInput).toHaveAttribute('aria-invalid', 'true');
    expect(sqlInput).toHaveAttribute('aria-invalid', 'true');
    expect(reactInput).toHaveFocus();

    fireEvent.change(reactInput, { target: { value: '100' } });
    fireEvent.change(sqlInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu kỹ năng tự đánh giá' }));

    await waitFor(() => {
      const putCall = (fetchMock.mock.calls as readonly FetchCall[]).find(
        ([url, init]) =>
          String(url).endsWith('/api/v1/profiles/me/self-skills') && init?.method === 'PUT',
      );
      expect(putCall).toBeDefined();
      expect(JSON.parse(String(putCall?.[1]?.body))).toEqual([
        { skillId: 1, selfScore: 0 },
        { skillId: 2, selfScore: 100 },
      ]);
    });
  });

  it('clears stale educationError and certificateError when closing and reopening modal dialogs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), 'http://localhost').pathname;
        if (url.endsWith('/api/v1/profiles/me/educations') && init?.method === 'POST') {
          return Promise.resolve(
            new Response(JSON.stringify({ code: 'BAD_REQUEST', message: 'bad edu' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        if (url.endsWith('/api/v1/profiles/me/certificates') && init?.method === 'POST') {
          return Promise.resolve(
            new Response(JSON.stringify({ code: 'BAD_REQUEST', message: 'bad cert' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        if (url.endsWith('/api/v1/profiles/me/educations')) {
          return Promise.resolve(jsonResponse(EDUCATIONS));
        }
        if (url.endsWith('/api/v1/profiles/me/certificates')) {
          return Promise.resolve(jsonResponse(CERTIFICATES));
        }
        if (url.endsWith('/api/v1/profiles/me/skills')) {
          return Promise.resolve(jsonResponse(SKILLS));
        }
        if (url.endsWith('/api/v1/profiles/me/visibility')) {
          return Promise.resolve(
            jsonResponse({
              visibility: 'PRIVATE',
              publicProfile: false,
              visibleToRecruiters: false,
              lastRejectionReason: null,
              consentAt: null,
              consentWithdrawnAt: null,
            }),
          );
        }
        if (url.endsWith('/api/v1/profiles/me/review-history')) {
          return Promise.resolve(
            jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
          );
        }
        return Promise.resolve(jsonResponse(PROFILE));
      }),
    );

    const { container } = render(<CandidateProfilePage />);
    await screen.findByText('Đại học Rikkei');
    expect(container.querySelector('section[aria-labelledby="hs02-heading"]')).toBeNull();
    expect(container.querySelector('section[aria-label="Hồ sơ của tôi"]')).toBeInTheDocument();

    // Education: fail -> close via Huỷ -> no alert on page -> reopen Edit -> no stale alert inside dialog
    fireEvent.click(screen.getByRole('button', { name: 'Thêm học vấn' }));
    const eduDialog = await screen.findByRole('dialog', { name: 'Thêm học vấn' });
    fireEvent.change(within(eduDialog).getByLabelText('Trường'), { target: { value: 'ĐH Test' } });
    fireEvent.click(within(eduDialog).getByRole('button', { name: 'Lưu' }));
    expect(await within(eduDialog).findByRole('alert')).toBeInTheDocument();

    fireEvent.click(within(eduDialog).getByRole('button', { name: 'Huỷ' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: `Sửa học vấn ${EDUCATIONS[0].school}` }));
    const editEduDialog = await screen.findByRole('dialog', { name: 'Sửa học vấn' });
    expect(within(editEduDialog).queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Certificate: fail -> close via Escape -> no alert on page -> open Delete -> no stale alert inside dialog
    fireEvent.click(screen.getByRole('button', { name: 'Thêm chứng chỉ' }));
    const certDialog = await screen.findByRole('dialog', { name: 'Thêm chứng chỉ' });
    fireEvent.change(within(certDialog).getByLabelText('Tên chứng chỉ'), {
      target: { value: 'Cert Test' },
    });
    fireEvent.click(within(certDialog).getByRole('button', { name: 'Lưu' }));
    expect(await within(certDialog).findByRole('alert')).toBeInTheDocument();
    await act(async () => {});

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: `Xoá chứng chỉ ${CERTIFICATES[0].name}` }));
    const delCertDialog = await screen.findByRole('dialog', { name: 'Xác nhận xoá chứng chỉ' });
    expect(within(delCertDialog).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('uses .rj-progress-track/.rj-progress-fill with scaleX for completeness and indeterminate upload progress without percentage (F3, F4)', async () => {
    let resolveUpload!: (res: Response) => void;
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost').pathname;
      if (url.endsWith('/api/v1/files') && init?.method === 'POST') {
        return new Promise<Response>((resolve) => {
          resolveUpload = resolve;
        });
      }
      if (url.endsWith('/api/v1/profiles/me/educations')) {
        return Promise.resolve(jsonResponse(EDUCATIONS));
      }
      if (url.endsWith('/api/v1/profiles/me/certificates')) {
        return Promise.resolve(jsonResponse(CERTIFICATES));
      }
      if (url.endsWith('/api/v1/profiles/me/skills')) {
        return Promise.resolve(jsonResponse(SKILLS));
      }
      if (url.endsWith('/api/v1/profiles/me/visibility')) {
        return Promise.resolve(
          jsonResponse({
            visibility: 'PRIVATE',
            publicProfile: false,
            visibleToRecruiters: false,
            lastRejectionReason: null,
            consentAt: null,
            consentWithdrawnAt: null,
          }),
        );
      }
      if (url.endsWith('/api/v1/profiles/me/review-history')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
        );
      }
      return Promise.resolve(jsonResponse(PROFILE));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<CandidateProfilePage />);
    const completenessBar = await screen.findByRole('progressbar', {
      name: 'Mức độ hoàn thiện hồ sơ',
    });
    expect(completenessBar).toHaveClass('rj-progress-track');
    expect(completenessBar).not.toHaveClass('hs-completeness-track');
    const completenessFill = completenessBar.firstElementChild as HTMLElement | null;
    expect(completenessFill).toHaveClass('rj-progress-fill');
    expect(completenessFill?.style.transform).toBe('scaleX(1)');
    expect(completenessFill?.style.width).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Thêm chứng chỉ' }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm chứng chỉ' });
    const dialogScope = within(dialog);
    const fileInput = dialogScope.getByLabelText(/Tệp đính kèm/i);
    const pdfFile = new File(['%PDF-1.4'], 'indeterminate.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    const uploadStatus = await dialogScope.findByRole('status');
    expect(uploadStatus).toHaveTextContent('Đang tải tệp lên: indeterminate.pdf');
    expect(uploadStatus).not.toHaveTextContent(/%/);
    expect(uploadStatus).not.toHaveTextContent('65');

    const uploadBar = dialogScope.getByRole('progressbar', { name: 'Đang tải tệp chứng chỉ' });
    expect(uploadBar).toHaveClass('rj-progress-track', 'hs-upload-progress', 'is-indeterminate');
    expect(uploadBar).not.toHaveAttribute('aria-valuenow');
    expect(uploadBar).not.toHaveAttribute('aria-valuemin');
    expect(uploadBar).not.toHaveAttribute('aria-valuemax');
    expect(uploadBar.firstElementChild).toHaveClass('rj-progress-fill', 'hs-upload-progress-fill');

    await act(async () => {
      resolveUpload(jsonResponse({ url: '/api/v1/files/77', fileType: 'PDF' }));
      await Promise.resolve();
    });
    await waitFor(() => expect(dialogScope.getByText('Đã đính kèm: PDF')).toBeInTheDocument());
  });

  it('formats display dates as dd/MM/yyyy across profile summary, education, and certificates without showing Chưa cập nhật for null issuedAt (F8b)', async () => {
    const educationsWithOngoing: Education[] = [
      ...EDUCATIONS,
      {
        id: 2,
        school: 'Học viện Công nghệ',
        major: 'Khoa học dữ liệu',
        fromDate: '2025-09-01',
        toDate: null,
        gpa: null,
        note: null,
      },
    ];
    const certsWithNullIssuedAt: Certificate[] = [
      ...CERTIFICATES,
      {
        id: 2,
        name: 'Cisco Networking Certificate',
        issuer: 'Cisco',
        issuedAt: null,
        expiresAt: '2028-05-01',
        fileUrl: null,
        fileType: null,
      },
      {
        id: 3,
        name: 'Empty Meta Cert',
        issuer: null,
        issuedAt: null,
        expiresAt: null,
        fileUrl: null,
        fileType: null,
      },
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = new URL(String(input), 'http://localhost').pathname;
        if (url.endsWith('/api/v1/profiles/me/educations')) {
          return Promise.resolve(jsonResponse(educationsWithOngoing));
        }
        if (url.endsWith('/api/v1/profiles/me/certificates')) {
          return Promise.resolve(jsonResponse(certsWithNullIssuedAt));
        }
        if (url.endsWith('/api/v1/profiles/me/skills')) {
          return Promise.resolve(jsonResponse(SKILLS));
        }
        if (url.endsWith('/api/v1/profiles/me/visibility')) {
          return Promise.resolve(
            jsonResponse({
              visibility: 'PRIVATE',
              publicProfile: false,
              visibleToRecruiters: false,
              lastRejectionReason: null,
              consentAt: null,
              consentWithdrawnAt: null,
            }),
          );
        }
        if (url.endsWith('/api/v1/profiles/me/review-history')) {
          return Promise.resolve(
            jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
          );
        }
        return Promise.resolve(jsonResponse(PROFILE));
      }),
    );

    render(<CandidateProfilePage />);
    const summarySection = await screen.findByLabelText('Tóm tắt liên hệ');
    expect(within(summarySection).getByText('12/04/2003')).toBeInTheDocument();
    expect(within(summarySection).queryByText('2003-04-12')).not.toBeInTheDocument();

    // Native date input remains YYYY-MM-DD
    expect(screen.getByLabelText('Ngày sinh')).toHaveValue('2003-04-12');

    expect(screen.getByText(/01\/09\/2021 – 30\/06\/2025/)).toBeInTheDocument();
    expect(screen.getByText(/01\/09\/2025 – Hiện tại/)).toBeInTheDocument();

    expect(
      screen.getByText('Amazon Web Services · 15/03/2025 · Hết hạn: 15/03/2028'),
    ).toBeInTheDocument();
    const ciscoItem = screen.getByText('Cisco Networking Certificate').closest('li') as HTMLElement;
    expect(within(ciscoItem).getByText('Cisco · Hết hạn: 01/05/2028')).toBeInTheDocument();
    expect(within(ciscoItem).queryByText(/Chưa cập nhật/)).not.toBeInTheDocument();

    const emptyMetaItem = screen.getByText('Empty Meta Cert').closest('li') as HTMLElement;
    expect(within(emptyMetaItem).getByText('Chưa cập nhật')).toBeInTheDocument();
  });

  it('restores focus across all Education and Certificate dialog close paths (X, backdrop, Huỷ, Escape, Save) and moves focus sensibly after Delete (F1)', async () => {
    let educationsState: Education[] = [
      { ...EDUCATIONS[0], id: 1, school: 'Trường Một' },
      { ...EDUCATIONS[0], id: 2, school: 'Trường Hai' },
      { ...EDUCATIONS[0], id: 3, school: 'Trường Ba' },
    ];
    let certsState: Certificate[] = [
      { ...CERTIFICATES[0], id: 10, name: 'Chứng chỉ Một' },
      { ...CERTIFICATES[0], id: 20, name: 'Chứng chỉ Hai' },
      { ...CERTIFICATES[0], id: 30, name: 'Chứng chỉ Ba' },
    ];
    let nextEduId = 4;
    let nextCertId = 40;

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost').pathname;
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/v1/profiles/me/educations') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as Omit<Education, 'id'>;
        const created: Education = { ...body, id: nextEduId++ };
        educationsState = [...educationsState, created];
        return Promise.resolve(jsonResponse(created));
      }
      if (/\/api\/v1\/profiles\/me\/educations\/\d+$/.test(url) && method === 'PUT') {
        const id = Number(url.split('/').pop());
        const body = JSON.parse(String(init?.body)) as Omit<Education, 'id'>;
        const updated: Education = { ...body, id };
        educationsState = educationsState.map((item) => (item.id === id ? updated : item));
        return Promise.resolve(jsonResponse(updated));
      }
      if (/\/api\/v1\/profiles\/me\/educations\/\d+$/.test(url) && method === 'DELETE') {
        const id = Number(url.split('/').pop());
        educationsState = educationsState.filter((item) => item.id !== id);
        return Promise.resolve(jsonResponse({}));
      }
      if (url.endsWith('/api/v1/profiles/me/certificates') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as Omit<Certificate, 'id'>;
        const created: Certificate = { ...body, id: nextCertId++ };
        certsState = [...certsState, created];
        return Promise.resolve(jsonResponse(created));
      }
      if (/\/api\/v1\/profiles\/me\/certificates\/\d+$/.test(url) && method === 'PUT') {
        const id = Number(url.split('/').pop());
        const body = JSON.parse(String(init?.body)) as Omit<Certificate, 'id'>;
        const updated: Certificate = { ...body, id };
        certsState = certsState.map((item) => (item.id === id ? updated : item));
        return Promise.resolve(jsonResponse(updated));
      }
      if (/\/api\/v1\/profiles\/me\/certificates\/\d+$/.test(url) && method === 'DELETE') {
        const id = Number(url.split('/').pop());
        certsState = certsState.filter((item) => item.id !== id);
        return Promise.resolve(jsonResponse({}));
      }
      if (url.endsWith('/api/v1/profiles/me/educations')) {
        return Promise.resolve(jsonResponse(educationsState));
      }
      if (url.endsWith('/api/v1/profiles/me/certificates')) {
        return Promise.resolve(jsonResponse(certsState));
      }
      if (url.endsWith('/api/v1/profiles/me/skills')) {
        return Promise.resolve(jsonResponse(SKILLS));
      }
      if (url.endsWith('/api/v1/profiles/me/visibility')) {
        return Promise.resolve(
          jsonResponse({
            visibility: 'PRIVATE',
            publicProfile: false,
            visibleToRecruiters: false,
            lastRejectionReason: null,
            consentAt: null,
            consentWithdrawnAt: null,
          }),
        );
      }
      if (url.endsWith('/api/v1/profiles/me/review-history')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
        );
      }
      return Promise.resolve(jsonResponse(PROFILE));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<CandidateProfilePage />);
    await screen.findByText('Trường Một');

    // 1. EducationFormDialog (add): tabIndex=-1 + Escape, X, backdrop, Huỷ, Save
    const addEduBtn = screen.getByRole('button', { name: 'Thêm học vấn' });
    const closeActions: Array<(dialog: HTMLElement) => void> = [
      () => fireEvent.keyDown(document, { key: 'Escape' }),
      (dialog) =>
        fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng hộp thoại học vấn' })),
      (dialog) => fireEvent.click(dialog.parentElement as HTMLElement),
      (dialog) => fireEvent.click(within(dialog).getByRole('button', { name: 'Huỷ' })),
    ];

    for (const performClose of closeActions) {
      addEduBtn.focus();
      fireEvent.click(addEduBtn);
      const dlg = await screen.findByRole('dialog', { name: 'Thêm học vấn' });
      expect(dlg).toHaveAttribute('tabindex', '-1');
      performClose(dlg);
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await waitFor(() => expect(addEduBtn).toHaveFocus());
    }

    // EducationFormDialog Save (add) -> returns focus to "Thêm học vấn"
    addEduBtn.focus();
    fireEvent.click(addEduBtn);
    const addEduSaveDlg = await screen.findByRole('dialog', { name: 'Thêm học vấn' });
    fireEvent.change(within(addEduSaveDlg).getByLabelText('Trường'), {
      target: { value: 'Trường Bốn' },
    });
    fireEvent.click(within(addEduSaveDlg).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(addEduBtn).toHaveFocus());

    // Delete newly added "Trường Bốn" so subsequent mid/last/only sequence stays deterministic
    const delEdu4Btn = screen.getByRole('button', { name: 'Xoá học vấn Trường Bốn' });
    delEdu4Btn.focus();
    fireEvent.click(delEdu4Btn);
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: 'Xác nhận xoá học vấn' })).getByRole(
        'button',
        { name: 'Xác nhận xoá' },
      ),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Sửa học vấn Trường Ba' })).toHaveFocus(),
    );

    // EducationFormDialog Save (edit) -> returns focus to triggering "Sửa học vấn ..."
    const editEdu1Btn = screen.getByRole('button', { name: 'Sửa học vấn Trường Một' });
    editEdu1Btn.focus();
    fireEvent.click(editEdu1Btn);
    const editEduDlg = await screen.findByRole('dialog', { name: 'Sửa học vấn' });
    expect(editEduDlg).toHaveAttribute('tabindex', '-1');
    fireEvent.click(within(editEduDlg).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(editEdu1Btn).toHaveFocus());

    // 2. EducationDeleteDialog: cancel paths return to trigger; delete middle -> next Xoá; delete last -> prev Sửa; delete only -> Thêm học vấn
    const delEdu2Btn = screen.getByRole('button', { name: 'Xoá học vấn Trường Hai' });
    const delCloseActions: Array<(dialog: HTMLElement) => void> = [
      () => fireEvent.keyDown(document, { key: 'Escape' }),
      (dialog) =>
        fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng xác nhận xoá học vấn' })),
      (dialog) => fireEvent.click(dialog.parentElement as HTMLElement),
      (dialog) => fireEvent.click(within(dialog).getByRole('button', { name: 'Huỷ' })),
    ];
    for (const performClose of delCloseActions) {
      delEdu2Btn.focus();
      fireEvent.click(delEdu2Btn);
      const delDlg = await screen.findByRole('dialog', { name: 'Xác nhận xoá học vấn' });
      expect(delDlg).toHaveAttribute('tabindex', '-1');
      performClose(delDlg);
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await waitFor(() => expect(delEdu2Btn).toHaveFocus());
    }

    // Delete middle item ("Trường Hai") -> focus lands on next item ("Xoá học vấn Trường Ba")
    delEdu2Btn.focus();
    fireEvent.click(delEdu2Btn);
    const delEdu2Dlg = await screen.findByRole('dialog', { name: 'Xác nhận xoá học vấn' });
    fireEvent.click(within(delEdu2Dlg).getByRole('button', { name: 'Xác nhận xoá' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Xoá học vấn Trường Ba' })).toHaveFocus(),
    );

    // Delete last item ("Trường Ba") -> focus lands on previous item ("Sửa học vấn Trường Một")
    const delEdu3Btn = screen.getByRole('button', { name: 'Xoá học vấn Trường Ba' });
    delEdu3Btn.focus();
    fireEvent.click(delEdu3Btn);
    const delEdu3Dlg = await screen.findByRole('dialog', { name: 'Xác nhận xoá học vấn' });
    fireEvent.click(within(delEdu3Dlg).getByRole('button', { name: 'Xác nhận xoá' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Sửa học vấn Trường Một' })).toHaveFocus(),
    );

    // Delete only remaining item ("Trường Một") -> focus lands on "Thêm học vấn"
    const delEdu1Btn = screen.getByRole('button', { name: 'Xoá học vấn Trường Một' });
    delEdu1Btn.focus();
    fireEvent.click(delEdu1Btn);
    const delEdu1Dlg = await screen.findByRole('dialog', { name: 'Xác nhận xoá học vấn' });
    fireEvent.click(within(delEdu1Dlg).getByRole('button', { name: 'Xác nhận xoá' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(addEduBtn).toHaveFocus());

    // 3. CertificateFormDialog (add + edit): tabIndex=-1 + Escape, X, backdrop, Huỷ, Save
    const addCertBtn = screen.getByRole('button', { name: 'Thêm chứng chỉ' });
    const certCloseActions: Array<(dialog: HTMLElement) => void> = [
      () => fireEvent.keyDown(document, { key: 'Escape' }),
      (dialog) =>
        fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng hộp thoại chứng chỉ' })),
      (dialog) => fireEvent.click(dialog.parentElement as HTMLElement),
      (dialog) => fireEvent.click(within(dialog).getByRole('button', { name: 'Huỷ' })),
    ];
    for (const performClose of certCloseActions) {
      addCertBtn.focus();
      fireEvent.click(addCertBtn);
      const dlg = await screen.findByRole('dialog', { name: 'Thêm chứng chỉ' });
      expect(dlg).toHaveAttribute('tabindex', '-1');
      performClose(dlg);
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await waitFor(() => expect(addCertBtn).toHaveFocus());
    }

    // CertificateFormDialog Save (add) -> returns focus to "Thêm chứng chỉ"
    addCertBtn.focus();
    fireEvent.click(addCertBtn);
    const addCertSaveDlg = await screen.findByRole('dialog', { name: 'Thêm chứng chỉ' });
    fireEvent.change(within(addCertSaveDlg).getByLabelText('Tên chứng chỉ'), {
      target: { value: 'Chứng chỉ Bốn' },
    });
    fireEvent.click(within(addCertSaveDlg).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(addCertBtn).toHaveFocus());

    // CertificateFormDialog Save (edit) -> returns focus to triggering "Sửa chứng chỉ ..."
    const editCert1Btn = screen.getByRole('button', { name: 'Sửa chứng chỉ Chứng chỉ Một' });
    editCert1Btn.focus();
    fireEvent.click(editCert1Btn);
    const editCertSaveDlg = await screen.findByRole('dialog', { name: 'Sửa chứng chỉ' });
    expect(editCertSaveDlg).toHaveAttribute('tabindex', '-1');
    fireEvent.click(within(editCertSaveDlg).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(editCert1Btn).toHaveFocus());

    // 4. CertificateDeleteDialog: cancel paths + delete middle/last/only
    const delCert2Btn = screen.getByRole('button', { name: 'Xoá chứng chỉ Chứng chỉ Hai' });
    const certDelCloseActions: Array<(dialog: HTMLElement) => void> = [
      () => fireEvent.keyDown(document, { key: 'Escape' }),
      (dialog) =>
        fireEvent.click(
          within(dialog).getByRole('button', { name: 'Đóng xác nhận xoá chứng chỉ' }),
        ),
      (dialog) => fireEvent.click(dialog.parentElement as HTMLElement),
      (dialog) => fireEvent.click(within(dialog).getByRole('button', { name: 'Huỷ' })),
    ];
    for (const performClose of certDelCloseActions) {
      delCert2Btn.focus();
      fireEvent.click(delCert2Btn);
      const delDlg = await screen.findByRole('dialog', { name: 'Xác nhận xoá chứng chỉ' });
      expect(delDlg).toHaveAttribute('tabindex', '-1');
      performClose(delDlg);
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await waitFor(() => expect(delCert2Btn).toHaveFocus());
    }

    // Delete middle item ("Chứng chỉ Hai") -> focus lands on next item ("Xoá chứng chỉ Chứng chỉ Ba")
    delCert2Btn.focus();
    fireEvent.click(delCert2Btn);
    const delCert2Dlg = await screen.findByRole('dialog', { name: 'Xác nhận xoá chứng chỉ' });
    fireEvent.click(within(delCert2Dlg).getByRole('button', { name: 'Xác nhận xoá' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Xoá chứng chỉ Chứng chỉ Ba' })).toHaveFocus(),
    );

    // Delete last item ("Chứng chỉ Bốn") -> focus lands on previous item ("Sửa chứng chỉ Chứng chỉ Ba")
    const delCert4Btn = screen.getByRole('button', { name: 'Xoá chứng chỉ Chứng chỉ Bốn' });
    delCert4Btn.focus();
    fireEvent.click(delCert4Btn);
    const delCert4Dlg = await screen.findByRole('dialog', { name: 'Xác nhận xoá chứng chỉ' });
    fireEvent.click(within(delCert4Dlg).getByRole('button', { name: 'Xác nhận xoá' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Sửa chứng chỉ Chứng chỉ Ba' })).toHaveFocus(),
    );

    // Delete remaining two certificates until 0 left -> focus lands on "Thêm chứng chỉ"
    const delCert3Btn = screen.getByRole('button', { name: 'Xoá chứng chỉ Chứng chỉ Ba' });
    delCert3Btn.focus();
    fireEvent.click(delCert3Btn);
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: 'Xác nhận xoá chứng chỉ' })).getByRole(
        'button',
        { name: 'Xác nhận xoá' },
      ),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Sửa chứng chỉ Chứng chỉ Một' })).toHaveFocus(),
    );

    const delCert1Btn = screen.getByRole('button', { name: 'Xoá chứng chỉ Chứng chỉ Một' });
    delCert1Btn.focus();
    fireEvent.click(delCert1Btn);
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: 'Xác nhận xoá chứng chỉ' })).getByRole(
        'button',
        { name: 'Xác nhận xoá' },
      ),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(addCertBtn).toHaveFocus());
  }, 15_000);

  it('defers initial input focus via setTimeout(0) on Education and Certificate add/edit dialogs without auto-submit or auto-close (DEFECT #1)', async () => {
    const fetchMock = mockFetch();
    render(<CandidateProfilePage />);
    await screen.findByText('Đại học Rikkei');

    // 1. Education Add dialog
    const addEduBtn = screen.getByRole('button', { name: 'Thêm học vấn' });
    addEduBtn.focus();
    fireEvent.click(addEduBtn);

    const addEduDialog = screen.getByRole('dialog', { name: 'Thêm học vấn' });
    const addEduSchool = within(addEduDialog).getByLabelText('Trường');
    expect(addEduDialog).toHaveFocus();
    expect(addEduSchool).not.toHaveFocus();
    expect(
      within(addEduDialog).queryByText('Tên trường không được để trống'),
    ).not.toBeInTheDocument();

    await waitFor(() => expect(addEduSchool).toHaveFocus());
    expect(
      within(addEduDialog).queryByText('Tên trường không được để trống'),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(addEduBtn).toHaveFocus());

    // 2. Education Edit dialog stays open and does not auto-submit
    const editEduBtn = screen.getByRole('button', {
      name: `Sửa học vấn ${EDUCATIONS[0].school}`,
    });
    editEduBtn.focus();
    fireEvent.click(editEduBtn);

    const editEduDialog = screen.getByRole('dialog', { name: 'Sửa học vấn' });
    const editEduSchool = within(editEduDialog).getByLabelText('Trường');
    expect(editEduDialog).toHaveFocus();
    expect(editEduSchool).not.toHaveFocus();

    await waitFor(() => expect(editEduSchool).toHaveFocus());
    expect(screen.getByRole('dialog', { name: 'Sửa học vấn' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(editEduBtn).toHaveFocus());

    // 3. Certificate Add dialog
    const addCertBtn = screen.getByRole('button', { name: 'Thêm chứng chỉ' });
    addCertBtn.focus();
    fireEvent.click(addCertBtn);

    const addCertDialog = screen.getByRole('dialog', { name: 'Thêm chứng chỉ' });
    const addCertName = within(addCertDialog).getByLabelText('Tên chứng chỉ');
    expect(addCertDialog).toHaveFocus();
    expect(addCertName).not.toHaveFocus();
    expect(
      within(addCertDialog).queryByText('Tên chứng chỉ không được để trống'),
    ).not.toBeInTheDocument();

    await waitFor(() => expect(addCertName).toHaveFocus());
    expect(
      within(addCertDialog).queryByText('Tên chứng chỉ không được để trống'),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(addCertBtn).toHaveFocus());

    // 4. Certificate Edit dialog stays open and does not auto-submit
    const editCertBtn = screen.getByRole('button', {
      name: `Sửa chứng chỉ ${CERTIFICATES[0].name}`,
    });
    editCertBtn.focus();
    fireEvent.click(editCertBtn);

    const editCertDialog = screen.getByRole('dialog', { name: 'Sửa chứng chỉ' });
    const editCertName = within(editCertDialog).getByLabelText('Tên chứng chỉ');
    expect(editCertDialog).toHaveFocus();
    expect(editCertName).not.toHaveFocus();

    await waitFor(() => expect(editCertName).toHaveFocus());
    expect(screen.getByRole('dialog', { name: 'Sửa chứng chỉ' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(editCertBtn).toHaveFocus());

    const writeCalls = (fetchMock.mock.calls as readonly FetchCall[]).filter(
      (call) => call[1]?.method === 'POST' || call[1]?.method === 'PUT',
    );
    expect(writeCalls).toHaveLength(0);
  });

  it('clears inline validation errors immediately on onChange for Education and Certificate form fields (DEFECT #1)', async () => {
    mockFetch();
    render(<CandidateProfilePage />);
    await screen.findByText('Đại học Rikkei');

    // 1. Education field error clearing (#hs02-edu-school, #hs02-edu-gpa, #hs02-edu-from/#hs02-edu-to)
    fireEvent.click(screen.getByRole('button', { name: 'Thêm học vấn' }));
    const eduDialog = await screen.findByRole('dialog', { name: 'Thêm học vấn' });
    const eduScope = within(eduDialog);

    const schoolInput = eduScope.getByLabelText('Trường');
    const gpaInput = eduScope.getByLabelText('GPA (0-10)');
    const fromInput = eduScope.getByLabelText('Từ ngày');
    const toInput = eduScope.getByLabelText('Đến ngày');

    fireEvent.change(gpaInput, { target: { value: '15' } });
    fireEvent.change(fromInput, { target: { value: '2026-06-01' } });
    fireEvent.change(toInput, { target: { value: '2025-01-01' } });
    fireEvent.click(eduScope.getByRole('button', { name: 'Lưu' }));

    expect(await eduScope.findByText('Tên trường không được để trống')).toBeInTheDocument();
    expect(
      eduScope.getByText('Điểm trung bình phải nằm trong khoảng 0 đến 10'),
    ).toBeInTheDocument();
    expect(eduScope.getByText('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu')).toBeInTheDocument();
    expect(schoolInput).toHaveAttribute('aria-invalid', 'true');
    expect(gpaInput).toHaveAttribute('aria-invalid', 'true');
    expect(toInput).toHaveAttribute('aria-invalid', 'true');

    fireEvent.change(schoolInput, { target: { value: 'ĐH Công nghệ' } });
    expect(schoolInput).not.toHaveAttribute('aria-invalid');
    expect(eduScope.queryByText('Tên trường không được để trống')).not.toBeInTheDocument();

    fireEvent.change(gpaInput, { target: { value: '3.8' } });
    expect(gpaInput).not.toHaveAttribute('aria-invalid');
    expect(
      eduScope.queryByText('Điểm trung bình phải nằm trong khoảng 0 đến 10'),
    ).not.toBeInTheDocument();

    fireEvent.change(toInput, { target: { value: '2026-07-01' } });
    expect(toInput).not.toHaveAttribute('aria-invalid');
    expect(
      eduScope.queryByText('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu'),
    ).not.toBeInTheDocument();

    // Re-trigger toDate error and verify changing fromDate also clears it
    fireEvent.change(toInput, { target: { value: '2025-01-01' } });
    fireEvent.click(eduScope.getByRole('button', { name: 'Lưu' }));
    expect(
      await eduScope.findByText('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu'),
    ).toBeInTheDocument();
    expect(toInput).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(fromInput, { target: { value: '2024-01-01' } });
    expect(toInput).not.toHaveAttribute('aria-invalid');
    expect(
      eduScope.queryByText('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu'),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // 2. Certificate field error clearing (#hs02-cert-name, #hs02-cert-issued/#hs02-cert-expires)
    fireEvent.click(screen.getByRole('button', { name: 'Thêm chứng chỉ' }));
    const certDialog = await screen.findByRole('dialog', { name: 'Thêm chứng chỉ' });
    const certScope = within(certDialog);

    const certNameInput = certScope.getByLabelText('Tên chứng chỉ');
    const issuedInput = certScope.getByLabelText('Ngày cấp');
    const expiresInput = certScope.getByLabelText('Ngày hết hạn');

    fireEvent.change(issuedInput, { target: { value: '2026-06-01' } });
    fireEvent.change(expiresInput, { target: { value: '2025-01-01' } });
    fireEvent.click(certScope.getByRole('button', { name: 'Lưu' }));

    expect(await certScope.findByText('Tên chứng chỉ không được để trống')).toBeInTheDocument();
    expect(certScope.getByText('Ngày hết hạn phải sau hoặc bằng ngày cấp')).toBeInTheDocument();
    expect(certNameInput).toHaveAttribute('aria-invalid', 'true');
    expect(expiresInput).toHaveAttribute('aria-invalid', 'true');

    fireEvent.change(certNameInput, { target: { value: 'AWS Solutions Architect' } });
    expect(certNameInput).not.toHaveAttribute('aria-invalid');
    expect(certScope.queryByText('Tên chứng chỉ không được để trống')).not.toBeInTheDocument();

    fireEvent.change(expiresInput, { target: { value: '2027-06-01' } });
    expect(expiresInput).not.toHaveAttribute('aria-invalid');
    expect(
      certScope.queryByText('Ngày hết hạn phải sau hoặc bằng ngày cấp'),
    ).not.toBeInTheDocument();

    // Re-trigger expiresAt error and verify changing issuedAt also clears it
    fireEvent.change(expiresInput, { target: { value: '2025-01-01' } });
    fireEvent.click(certScope.getByRole('button', { name: 'Lưu' }));
    expect(
      await certScope.findByText('Ngày hết hạn phải sau hoặc bằng ngày cấp'),
    ).toBeInTheDocument();
    expect(expiresInput).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(issuedInput, { target: { value: '2024-01-01' } });
    expect(expiresInput).not.toHaveAttribute('aria-invalid');
    expect(
      certScope.queryByText('Ngày hết hạn phải sau hoặc bằng ngày cấp'),
    ).not.toBeInTheDocument();
  });

  it('syncs summary badge and HR visibility row with ProfileVisibilitySection across PENDING, REJECTED, PUBLIC, and loading states (F-FE-01)', async () => {
    const scenarios: Array<{
      visibility: 'PENDING' | 'REJECTED' | 'PUBLIC';
      visibleToRecruiters: boolean;
      expectedBadge: string;
      expectedHrRow: string;
    }> = [
      {
        visibility: 'PENDING',
        visibleToRecruiters: false,
        expectedBadge: 'Chờ duyệt',
        expectedHrRow: 'Chưa công khai (chờ duyệt)',
      },
      {
        visibility: 'REJECTED',
        visibleToRecruiters: false,
        expectedBadge: 'Bị trả lại',
        expectedHrRow: 'Chưa công khai (bị trả lại)',
      },
      {
        visibility: 'PUBLIC',
        visibleToRecruiters: true,
        expectedBadge: 'Công khai',
        expectedHrRow: 'Đang công khai',
      },
    ];

    for (const scenario of scenarios) {
      let resolveVisibility: ((res: Response) => void) | undefined;
      vi.stubGlobal(
        'fetch',
        vi.fn((input: RequestInfo | URL) => {
          const url = new URL(String(input), 'http://localhost').pathname;
          if (url.endsWith('/api/v1/profiles/me/educations')) {
            return Promise.resolve(jsonResponse(EDUCATIONS));
          }
          if (url.endsWith('/api/v1/profiles/me/certificates')) {
            return Promise.resolve(jsonResponse(CERTIFICATES));
          }
          if (url.endsWith('/api/v1/profiles/me/skills')) {
            return Promise.resolve(jsonResponse(SKILLS));
          }
          if (url.endsWith('/api/v1/profiles/me/visibility')) {
            return new Promise<Response>((resolve) => {
              resolveVisibility = resolve;
            });
          }
          if (url.endsWith('/api/v1/profiles/me/review-history')) {
            return Promise.resolve(
              jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
            );
          }
          return Promise.resolve(jsonResponse({ ...PROFILE, publicProfile: true }));
        }),
      );

      const { unmount } = render(<CandidateProfilePage />);
      const summaryCard = await screen.findByLabelText('Tóm tắt hồ sơ và mức độ hoàn thiện');
      const contactSection = screen.getByLabelText('Tóm tắt liên hệ');

      // While visibility is still loading (visibilityState === null) and profile.publicProfile === true,
      // never show "Công khai" / "Đang công khai" prematurely.
      expect(within(summaryCard).getByText('Đang kiểm tra...')).toBeInTheDocument();
      expect(within(summaryCard).queryByText('Công khai')).not.toBeInTheDocument();
      expect(within(contactSection).getByText('Đang kiểm tra...')).toBeInTheDocument();

      // Wait until ProfileVisibilitySection's mount effect dispatches /visibility before resolving.
      await waitFor(() => {
        expect(resolveVisibility).toBeTypeOf('function');
      });

      await act(async () => {
        resolveVisibility?.(
          jsonResponse({
            visibility: scenario.visibility,
            publicProfile: true,
            visibleToRecruiters: scenario.visibleToRecruiters,
            lastRejectionReason: scenario.visibility === 'REJECTED' ? 'Cần bổ sung' : null,
            consentAt: '2026-11-28T00:00:00Z',
            consentWithdrawnAt: null,
          }),
        );
        await Promise.resolve();
      });

      await waitFor(() => {
        expect(within(summaryCard).getByText(scenario.expectedBadge)).toBeInTheDocument();
        expect(within(contactSection).getByText(scenario.expectedHrRow)).toBeInTheDocument();
      });
      unmount();
    }
  });

  it('renders CandidateWorkExperienceSection from GET /api/v1/me/employment-records with formatted dates and link to /candidate/offers', async () => {
    mockFetch([
      {
        id: 1,
        userId: 1,
        companyId: 4,
        companyName: 'CMC Global',
        jobId: 4,
        applicationId: 5,
        position: 'Frontend Developer (ReactJS)',
        startDate: '2026-12-20',
        confirmedAt: '2026-12-21T08:30:00Z',
        createdAt: '2026-12-10T09:00:00Z',
      },
    ]);

    render(<CandidateProfilePage />);

    expect(
      await screen.findByText('Kinh nghiệm: Frontend Developer (ReactJS) tại CMC Global'),
    ).toBeInTheDocument();
    expect(screen.getByText('Ngày bắt đầu làm việc: 20/12/2026')).toBeInTheDocument();
    expect(screen.getByText('Đã xác nhận đi làm ngày 21/12/2026')).toBeInTheDocument();
    expect(screen.getByText('Đã xác nhận đi làm')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Quản lý Offer' })).toHaveAttribute(
      'href',
      '/candidate/offers',
    );
  });

  it('renders Thực tập IOC section on /candidate/profile with verified lms-pm badge and Đang thực tập fallback', async () => {
    mockFetch(
      [],
      [
        {
          id: 30,
          batchId: 'IOC-BE-2026-10',
          batchName: 'Thực tập Java IOC 10/2026',
          topicName: 'Hệ thống đánh giá ứng viên',
          groupName: 'Nhóm Java 03',
          mentorEmail: 'mentor.java@rikkeijobs.test',
          startDate: '2026-10-01',
          endDate: null,
          finalScore: null,
          syncedAt: '2026-10-15T00:00:00Z',
          tasks: [],
        },
      ],
    );

    render(<CandidateProfilePage />);

    expect(await screen.findByText('Thực tập Java IOC 10/2026')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Thực tập IOC' })).toBeInTheDocument();
    expect(screen.getByText('Đã xác thực từ lms-pm')).toBeInTheDocument();
    expect(screen.getByText('Đang thực tập')).toBeInTheDocument();
  });
});
