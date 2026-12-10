import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import { CandidateProfilePage } from '../pages/CandidateProfilePage';
import type { CandidateProfile, Certificate, Education } from '../api/profileTypes';
import type { SkillProfileItem } from '../api/skillProfile';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';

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

const mockFetch = () => {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    void init;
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
      return Promise.resolve(jsonResponse(PROFILE));
    }
    return Promise.resolve(jsonResponse({}));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('CandidateProfilePage (HS-02)', () => {
  beforeEach(() => {
    setAuthToken('test-token');
    resetAuthSessionState();
  });

  afterEach(() => {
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

    await waitFor(() => expect(openMock).toHaveBeenCalledWith('blob:certificate-7', '_blank', 'noopener,noreferrer'));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const fileCall = fetchMock.mock.calls.find(([input]) => String(input).endsWith('/api/v1/files/7'));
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
        return Promise.resolve(jsonResponse(PROFILE));
      }),
    );

    render(<CandidateProfilePage />);

    fireEvent.click(await screen.findByRole('button', { name: /Xem tệp đính kèm \(PNG\)/ }));

    expect(
      await screen.findByText('Không thể mở tệp đính kèm. Vui lòng thử lại sau.'),
    ).toBeInTheDocument();
  });
});
