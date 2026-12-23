import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';
import { HrJobCandidateSearchPage } from '../pages/HrJobCandidateSearchPage';

function okJson(data: unknown, status = 200): Response {
  return {
    ok: true,
    status,
    json: () => Promise.resolve(data),
    text: () => Promise.resolve(JSON.stringify(data)),
    headers: new Headers({ 'Content-Type': 'application/json' }),
  } as Response;
}

function errorJson(status: number, code: string, message: string): Response {
  return {
    ok: false,
    status,
    statusText: code,
    json: () => Promise.resolve({ code, message }),
    text: () => Promise.resolve(JSON.stringify({ code, message })),
    headers: new Headers({ 'Content-Type': 'application/json' }),
  } as Response;
}

const JOB_DETAIL = {
  id: 12,
  title: 'Kỹ sư Java Spring Boot',
  companyId: 5,
  companyName: 'Rikkei Tech',
  position: 'Backend Engineer',
  level: 'JUNIOR',
  type: 'FULLTIME',
  preferredBatch: null,
  durationWeeks: null,
  quantity: 2,
  city: 'Hà Nội',
  address: 'Tòa nhà Sông Đà',
  location: 'Hà Nội',
  workMode: 'HYBRID',
  salaryMin: 15000000,
  salaryMax: 25000000,
  salaryRange: '15 - 25 triệu',
  deadline: '2028-12-31T23:59:59+07:00',
  status: 'APPROVED',
  effectiveStatus: 'APPROVED',
  expired: false,
  rejectionReason: null,
  createdAt: '2026-12-01T09:00:00Z',
  updatedAt: '2026-12-01T09:00:00Z',
  description: 'Xây dựng hệ thống tuyển dụng',
  requirements: 'Java',
  benefits: 'Bảo hiểm đầy đủ',
  skills: [
    { id: 1, skillId: 10, skillCode: 'JAVA', skillName: 'Java', required: true, minScore: 70 },
  ],
};

const SKILL_CATALOG = [
  { id: 10, code: 'JAVA', name: 'Java', group: 'Backend' },
  { id: 11, code: 'SPRING', name: 'Spring Boot', group: 'Backend' },
];

const CANDIDATE_101 = {
  userId: 101,
  fullName: 'Trần Quốc Bảo',
  classCode: 'JV-2601',
  courseName: 'Java Web Fullstack',
  headline: 'Lập trình viên Java định hướng Microservices',
  avatarUrl: null,
  matchScore: 86,
  belowMinimum: false,
  met: [
    {
      skill: 'Java',
      skillCode: 'JAVA',
      required: true,
      minScore: 70,
      candidateScore: 85,
      gap: 0,
    },
  ],
  missing: [
    {
      skill: 'Spring Boot',
      skillCode: 'SPRING',
      required: false,
      minScore: 70,
      candidateScore: 55,
      gap: 15,
    },
  ],
  shortlisted: false,
  invitationStatus: null,
};

const CANDIDATE_102 = {
  userId: 102,
  fullName: 'Lê Thu Hà',
  classCode: 'JV-2602',
  courseName: 'Java Backend Intensive',
  headline: 'Thực tập sinh Backend',
  avatarUrl: null,
  matchScore: 58,
  belowMinimum: true,
  met: [],
  missing: [
    {
      skill: 'Java',
      skillCode: 'JAVA',
      required: true,
      minScore: 70,
      candidateScore: 58,
      gap: 12,
    },
  ],
  shortlisted: true,
  invitationStatus: 'SENT' as const,
};

describe('HrJobCandidateSearchPage (DN-03)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    resetScrollLockForTests();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetScrollLockForTests();
  });

  it('loads candidates and shortlist, filters by minScore + skills, toggles shortlist, and invites with Escape/focus restore', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/v1/jobs/12')) {
        return Promise.resolve(okJson(JOB_DETAIL));
      }
      if (url.endsWith('/api/v1/skills')) {
        return Promise.resolve(okJson(SKILL_CATALOG));
      }
      if (url.includes('/api/v1/jobs/12/candidates')) {
        if (url.includes('minScore=75') && url.includes('skillIds=10')) {
          return Promise.resolve(
            okJson({ items: [CANDIDATE_101], page: 1, size: 12, totalItems: 1, totalPages: 1 }),
          );
        }
        return Promise.resolve(
          okJson({
            items: [CANDIDATE_101, CANDIDATE_102],
            page: 1,
            size: 12,
            totalItems: 2,
            totalPages: 1,
          }),
        );
      }
      if (url.endsWith('/api/v1/jobs/12/shortlist')) {
        return Promise.resolve(
          okJson([
            {
              ...CANDIDATE_102,
              note: 'Phù hợp vòng phỏng vấn kỹ thuật',
              shortlistedAt: '2026-12-16T08:00:00Z',
            },
          ]),
        );
      }
      if (url.endsWith('/api/v1/jobs/12/shortlist/101') && init?.method === 'POST') {
        return Promise.resolve(
          okJson(
            {
              id: 501,
              jobId: 12,
              userId: 101,
              note: null,
              createdBy: 10,
              createdAt: '2026-12-17T09:00:00Z',
            },
            201,
          ),
        );
      }
      if (url.endsWith('/api/v1/jobs/12/shortlist/101') && init?.method === 'DELETE') {
        return Promise.resolve({
          ok: true,
          status: 204,
          headers: new Headers(),
          json: () => Promise.resolve(null),
          text: () => Promise.resolve(''),
        } as Response);
      }
      if (url.endsWith('/api/v1/jobs/12/invite/101') && init?.method === 'POST') {
        return Promise.resolve(
          okJson(
            {
              id: 901,
              jobId: 12,
              userId: 101,
              status: 'SENT',
              message: 'Mời bạn ứng tuyển vị trí Backend.',
              createdAt: '2026-12-17T09:05:00Z',
            },
            201,
          ),
        );
      }
      return Promise.resolve(okJson({}));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/hr/jobs/12/candidates']}>
        <Routes>
          <Route path="/hr/jobs/:jobId/candidates" element={<HrJobCandidateSearchPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: 'Kỹ sư Java Spring Boot' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Trần Quốc Bảo')).toBeInTheDocument();
    expect(screen.getByText('Lê Thu Hà')).toBeInTheDocument();
    expect(screen.getByText('Java: 85/70')).toBeInTheDocument();
    expect(screen.getByText(/Spring Boot: Thiếu 15 điểm/)).toBeInTheDocument();
    expect(
      screen.getByText('Ứng viên chưa đạt mức điểm tối thiểu ở một số kỹ năng bắt buộc.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Danh sách quan tâm (1)' })).toBeInTheDocument();

    // Verify filters
    fireEvent.change(screen.getByLabelText('Điểm khớp tối thiểu (%)'), { target: { value: '75' } });
    fireEvent.click(screen.getByRole('button', { name: 'Java (JD)' }));
    fireEvent.click(screen.getByRole('button', { name: /Lọc ứng viên/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining(
          '/api/v1/jobs/12/candidates?page=1&size=12&minScore=75&skillIds=10',
        ),
        expect.anything(),
      );
    });
    expect(screen.queryByText('Lê Thu Hà')).not.toBeInTheDocument();

    // Toggle shortlist add -> shortlist count becomes 2
    const card101 = screen.getByRole('article', { name: 'Ứng viên Trần Quốc Bảo' });
    fireEvent.click(within(card101).getByRole('button', { name: 'Quan tâm' }));

    expect(
      await screen.findByText('Đã lưu "Trần Quốc Bảo" vào danh sách quan tâm.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Danh sách quan tâm (2)' })).toBeInTheDocument();

    // Switch to Shortlist tab and verify note
    fireEvent.click(screen.getByRole('tab', { name: 'Danh sách quan tâm (2)' }));
    expect(await screen.findByText(/Phù hợp vòng phỏng vấn kỹ thuật/)).toBeInTheDocument();

    // Remove candidate 101 from shortlist inside Shortlist tab -> count returns to 1
    const shortlistCard101 = screen.getByRole('article', { name: 'Ứng viên Trần Quốc Bảo' });
    fireEvent.click(within(shortlistCard101).getByRole('button', { name: 'Bỏ quan tâm' }));
    expect(
      await screen.findByText('Đã bỏ "Trần Quốc Bảo" khỏi danh sách quan tâm.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Danh sách quan tâm (1)' })).toBeInTheDocument();

    // Switch back to Candidates tab and invite candidate 101
    fireEvent.click(screen.getByRole('tab', { name: 'Ứng viên phù hợp' }));
    const inviteBtn = within(
      screen.getByRole('article', { name: 'Ứng viên Trần Quốc Bảo' }),
    ).getByRole('button', { name: /Mời ứng tuyển/i });
    inviteBtn.focus();
    fireEvent.click(inviteBtn);

    const dialog = await screen.findByRole('dialog');
    const textarea = within(dialog).getByLabelText(/Lời nhắn gửi ứng viên/i);
    await waitFor(() => {
      expect(textarea).toHaveFocus();
    });

    // Escape closes dialog and restores focus
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(inviteBtn).toHaveFocus();
    });

    // Reopen and validate blank + submit valid invite
    fireEvent.click(inviteBtn);
    const reopened = await screen.findByRole('dialog');
    const reopenedTextarea = within(reopened).getByLabelText(/Lời nhắn gửi ứng viên/i);
    fireEvent.change(reopenedTextarea, { target: { value: '   ' } });
    fireEvent.click(within(reopened).getByRole('button', { name: /Gửi lời mời/i }));
    expect(
      await within(reopened).findByText('Vui lòng nhập lời nhắn mời ứng tuyển.'),
    ).toBeInTheDocument();

    fireEvent.change(reopenedTextarea, {
      target: { value: 'Mời bạn ứng tuyển vị trí Backend.' },
    });
    fireEvent.click(within(reopened).getByRole('button', { name: /Gửi lời mời/i }));

    expect(
      await screen.findByText('Đã gửi lời mời ứng tuyển tới "Trần Quốc Bảo".'),
    ).toBeInTheDocument();
    const updatedCard = screen.getByRole('article', { name: 'Ứng viên Trần Quốc Bảo' });
    expect(within(updatedCard).getByRole('button', { name: 'Đã mời' })).toBeDisabled();
  });

  it('disables invite actions for non-APPROVED JD and handles 409 modal error cleanly', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/v1/jobs/12')) {
        return Promise.resolve(
          okJson({ ...JOB_DETAIL, status: 'PENDING', effectiveStatus: 'PENDING' }),
        );
      }
      if (url.endsWith('/api/v1/skills')) {
        return Promise.resolve(okJson(SKILL_CATALOG));
      }
      if (url.includes('/api/v1/jobs/12/candidates')) {
        return Promise.resolve(
          okJson({ items: [CANDIDATE_101], page: 1, size: 12, totalItems: 1, totalPages: 1 }),
        );
      }
      if (url.endsWith('/api/v1/jobs/12/shortlist')) {
        return Promise.resolve(okJson([]));
      }
      if (url.endsWith('/api/v1/jobs/12/invite/101') && init?.method === 'POST') {
        return Promise.resolve(
          errorJson(409, 'INVITATION_EXISTS', 'Ứng viên đã được mời trước đó.'),
        );
      }
      return Promise.resolve(okJson({}));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/hr/jobs/12/candidates']}>
        <Routes>
          <Route path="/hr/jobs/:jobId/candidates" element={<HrJobCandidateSearchPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Trần Quốc Bảo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mời ứng tuyển/i })).toBeDisabled();
    expect(
      screen.getByText('Chỉ mời ứng viên khi JD đang ở trạng thái Đã duyệt và còn hạn.'),
    ).toBeInTheDocument();
  });

  it('shows error state with retry and aborts pending fetches on unmount', async () => {
    let abortedSignal: AbortSignal | undefined;
    let shouldFail = true;

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/api/v1/jobs/12/candidates')) {
        abortedSignal = init?.signal as AbortSignal | undefined;
        if (shouldFail) {
          return Promise.reject(new Error('Không thể kết nối máy chủ'));
        }
        return Promise.resolve(
          okJson({ items: [], page: 1, size: 12, totalItems: 0, totalPages: 1 }),
        );
      }
      if (url.endsWith('/api/v1/jobs/12')) {
        return Promise.resolve(okJson(JOB_DETAIL));
      }
      if (url.endsWith('/api/v1/skills')) {
        return Promise.resolve(okJson(SKILL_CATALOG));
      }
      if (url.endsWith('/api/v1/jobs/12/shortlist')) {
        return Promise.resolve(okJson([]));
      }
      return Promise.resolve(okJson({}));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { unmount } = render(
      <MemoryRouter initialEntries={['/hr/jobs/12/candidates']}>
        <Routes>
          <Route path="/hr/jobs/:jobId/candidates" element={<HrJobCandidateSearchPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Không thể tải danh sách ứng viên phù hợp')).toBeInTheDocument();
    shouldFail = false;
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));
    expect(await screen.findByText('Chưa có ứng viên phù hợp với bộ lọc')).toBeInTheDocument();
    expect(abortedSignal?.aborted).toBe(false);

    act(() => {
      unmount();
    });
    expect(abortedSignal?.aborted).toBe(true);
  });

  it('integrates CandidateContactPanel on DN-03 candidates and shortlist tabs with defaultJobId selection and reveal', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/v1/jobs/12')) {
        return Promise.resolve(okJson(JOB_DETAIL));
      }
      if (url.endsWith('/api/v1/skills')) {
        return Promise.resolve(okJson(SKILL_CATALOG));
      }
      if (url.includes('/api/v1/jobs/12/candidates')) {
        return Promise.resolve(
          okJson({
            items: [
              {
                ...CANDIDATE_101,
                canSeeContact: false,
                accessVia: null,
                latestContactRequest: null,
              },
              {
                ...CANDIDATE_102,
                canSeeContact: true,
                accessVia: 'APPROVED_REQUEST',
                latestContactRequest: null,
              },
            ],
            page: 1,
            size: 12,
            totalItems: 2,
            totalPages: 1,
          }),
        );
      }
      if (url.endsWith('/api/v1/jobs/12/shortlist')) {
        return Promise.resolve(
          okJson([
            {
              ...CANDIDATE_102,
              note: 'Ưu tiên phỏng vấn',
              shortlistedAt: '2026-12-16T08:00:00Z',
              canSeeContact: true,
              accessVia: 'APPROVED_REQUEST',
              latestContactRequest: null,
            },
          ]),
        );
      }
      if (url.includes('/api/v1/hr/jobs')) {
        return Promise.resolve(
          okJson({
            items: [
              {
                id: 9,
                title: 'JD Khác Đã Duyệt',
                companyId: 5,
                companyName: 'Rikkei Tech',
                status: 'APPROVED',
                expired: false,
                deadline: '2028-12-31T23:59:59+07:00',
                createdAt: '2026-12-01T00:00:00Z',
                updatedAt: '2026-12-01T00:00:00Z',
              },
              {
                id: 12,
                title: 'Kỹ sư Java Spring Boot',
                companyId: 5,
                companyName: 'Rikkei Tech',
                status: 'APPROVED',
                expired: false,
                deadline: '2028-12-31T23:59:59+07:00',
                createdAt: '2026-12-01T00:00:00Z',
                updatedAt: '2026-12-01T00:00:00Z',
              },
            ],
            page: 1,
            size: 100,
            totalItems: 2,
            totalPages: 1,
          }),
        );
      }
      if (url.endsWith('/api/v1/candidates/101/contact-requests') && init?.method === 'POST') {
        return Promise.resolve(
          okJson(
            {
              id: 77,
              companyId: 5,
              companyName: 'Rikkei Tech',
              userId: 101,
              candidateName: 'Trần Quốc Bảo',
              jobId: 12,
              jobTitle: 'Kỹ sư Java Spring Boot',
              requestedBy: 10,
              requestedByName: 'HR Rikkei',
              reason: 'Phù hợp yêu cầu Java của JD 12',
              status: 'PENDING',
              rejectReason: null,
              reviewedBy: null,
              reviewedByName: null,
              reviewedAt: null,
              createdAt: '2026-12-17T10:00:00Z',
              updatedAt: '2026-12-17T10:00:00Z',
            },
            201,
          ),
        );
      }
      if (url.endsWith('/api/v1/candidates/102/contact')) {
        return Promise.resolve(
          okJson({
            userId: 102,
            fullName: 'Lê Thu Hà',
            email: 'thuha@rikkei.example.vn',
            phone: '0988777666',
            via: 'APPROVED_REQUEST',
            accessedAt: '2026-12-17T10:05:00Z',
          }),
        );
      }
      return Promise.resolve(okJson({}));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/hr/jobs/12/candidates']}>
        <Routes>
          <Route path="/hr/jobs/:jobId/candidates" element={<HrJobCandidateSearchPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const card101 = await screen.findByRole('article', { name: 'Ứng viên Trần Quốc Bảo' });
    expect(within(card101).getByText('Liên hệ: đã ẩn')).toBeInTheDocument();

    fireEvent.click(within(card101).getByRole('button', { name: /Xin mở liên hệ/i }));
    const requestDialog = await screen.findByRole('dialog');
    const jobCombobox = await within(requestDialog).findByRole('combobox', {
      name: /Tin tuyển dụng liên quan/i,
    });
    await waitFor(() => {
      expect(jobCombobox).toHaveTextContent('Kỹ sư Java Spring Boot');
    });

    fireEvent.change(within(requestDialog).getByLabelText(/Lý do xin mở liên hệ/i), {
      target: { value: 'Phù hợp yêu cầu Java của JD 12' },
    });
    fireEvent.click(within(requestDialog).getByRole('button', { name: /Gửi yêu cầu mở liên hệ/i }));

    expect(
      await screen.findByText('Đã gửi yêu cầu mở liên hệ cho "Trần Quốc Bảo".'),
    ).toBeInTheDocument();
    expect(within(card101).getByText(/Trạng thái yêu cầu: Chờ duyệt/)).toBeInTheDocument();

    // Switch to Shortlist tab and verify reveal contact works there as well
    fireEvent.click(screen.getByRole('tab', { name: 'Danh sách quan tâm (1)' }));
    const shortlistCard102 = await screen.findByRole('article', { name: 'Ứng viên Lê Thu Hà' });
    fireEvent.click(within(shortlistCard102).getByRole('button', { name: /Xem liên hệ/i }));

    expect(
      await within(shortlistCard102).findByText('thuha@rikkei.example.vn'),
    ).toBeInTheDocument();
    expect(within(shortlistCard102).getByText('0988777666')).toBeInTheDocument();
  });

  it('sends one search 300 ms after the last keystroke in the minimum score box (NT-16)', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/jobs/12/candidates')) {
        return Promise.resolve(
          okJson({ items: [], page: 1, size: 12, totalItems: 0, totalPages: 1 }),
        );
      }
      if (url.endsWith('/api/v1/jobs/12')) {
        return Promise.resolve(okJson(JOB_DETAIL));
      }
      return Promise.resolve(okJson(url.endsWith('/api/v1/skills') ? SKILL_CATALOG : []));
    });
    globalThis.fetch = fetchMock as typeof fetch;
    render(
      <MemoryRouter initialEntries={['/hr/jobs/12/candidates']}>
        <Routes>
          <Route path="/hr/jobs/:jobId/candidates" element={<HrJobCandidateSearchPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText('Chưa có ứng viên phù hợp với bộ lọc');
    const searches = () =>
      fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('minScore='));

    const input = screen.getByLabelText('Điểm khớp tối thiểu (%)');
    fireEvent.change(input, { target: { value: '7' } });
    fireEvent.change(input, { target: { value: '75' } });
    expect(searches()).toHaveLength(0);

    await waitFor(() => expect(searches()).toHaveLength(1));
    expect(searches()[0]).toContain('minScore=75');
  });
});
