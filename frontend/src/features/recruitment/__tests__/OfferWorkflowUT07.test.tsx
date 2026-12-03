import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import { ApplicationDetailPage } from '../pages/ApplicationDetailPage';
import { CandidateOffersPage } from '../pages/CandidateOffersPage';
import { CandidateWorkExperienceSection } from '../components/CandidateWorkExperienceSection';

const makeUser = (role: UserDto['role']): UserDto => ({
  id: role === 'CANDIDATE' ? 1 : 4,
  email: `${role.toLowerCase()}@rikkeijobs.test`,
  fullName: role === 'CANDIDATE' ? 'Nguyễn Văn An' : 'Đại diện HR',
  role,
  companyId: role === 'HR' ? 1 : null,
  status: 'ACTIVE',
  mustChangePassword: false,
});

const okJson = (data: unknown, status = 200): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    statusText: 'OK',
    json: () => Promise.resolve(data),
  }) as unknown as Response;

describe('UT-07 Offer Workflow UI & Integration Tests', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('HR sees Gửi Offer enabled when INTERVIEW and last round PASS, validates and submits POST /offer', async () => {
    const detailEligible = {
      id: 1,
      jobId: 1,
      jobTitle: 'Backend Java Developer',
      companyId: 1,
      companyName: 'Rikkeisoft',
      candidateUserId: 1,
      candidateName: 'Nguyễn Văn An',
      candidateEmail: 'candidate1@rikkeijobs.test',
      cvId: 101,
      cvSnapshotUrl: 'https://storage.test/cv.pdf',
      coverLetter: 'Cover letter',
      status: 'INTERVIEW',
      matchScore: 88,
      canWithdraw: true,
      canSendOffer: true,
      allowedTransitions: ['REJECTED'],
      rounds: [
        {
          id: 1,
          applicationId: 1,
          roundNo: 1,
          name: 'Vòng 1 Kỹ thuật',
          interviewerEmail: 'lead@company.vn',
          scheduledAt: null,
          result: 'PASS',
          score: 90,
          note: 'Good',
          createdAt: '2026-12-01T10:00:00Z',
          updatedAt: '2026-12-01T10:00:00Z',
        },
      ],
      histories: [],
      offer: null,
      createdAt: '2026-12-01T09:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    };

    const createdOffer = {
      id: 10,
      applicationId: 1,
      jobId: 1,
      jobTitle: 'Backend Java Developer',
      companyId: 1,
      companyName: 'Rikkeisoft',
      candidateUserId: 1,
      candidateName: 'Nguyễn Văn An',
      candidateEmail: 'candidate1@rikkeijobs.test',
      position: 'Backend Developer',
      salary: '25.000.000 VND',
      startDate: '2026-12-20',
      workLocation: 'Hà Nội',
      note: 'Chào mừng',
      responseDeadline: '2026-12-15T17:00:00Z',
      status: 'SENT',
      respondedAt: null,
      declineReason: null,
      confirmedAt: null,
      createdAt: '2026-12-03T10:00:00Z',
      updatedAt: '2026-12-03T10:00:00Z',
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okJson(detailEligible))
      .mockResolvedValueOnce(okJson(createdOffer, 201))
      .mockResolvedValueOnce(
        okJson({ ...detailEligible, status: 'OFFER', canSendOffer: false, offer: createdOffer }),
      );
    globalThis.fetch = fetchMock;

    render(
      <AuthProvider initialToken="tok" initialUser={makeUser('HR')}>
        <MemoryRouter initialEntries={['/hr/applications/1']}>
          <Routes>
            <Route path="/hr/applications/:applicationId" element={<ApplicationDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    const sendBtn = await screen.findByRole('button', { name: /Gửi Offer cho ứng viên/i });
    expect(sendBtn).toBeEnabled();
    fireEvent.click(sendBtn);

    // Validation prevents empty salary submission
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận gửi Offer/i }));
    expect(await screen.findByText(/Mức lương đề nghị không được để trống/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Mức lương/i), {
      target: { value: '25.000.000 VND' },
    });
    fireEvent.change(screen.getByLabelText(/Địa điểm làm việc/i), {
      target: { value: 'Hà Nội' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận gửi Offer/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/applications/1/offer',
        expect.objectContaining({ method: 'POST' }),
      );
    });
    expect(await screen.findByText(/Chờ phản hồi \(SENT\)/i)).toBeInTheDocument();
  });

  it('STAFF sees application and offer read-only with zero mutation buttons', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      okJson({
        id: 7,
        jobId: 2,
        jobTitle: 'Fresher Java',
        companyId: 2,
        companyName: 'FPT Software',
        candidateUserId: 3,
        candidateName: 'Lê Minh Châu',
        candidateEmail: 'candidate3@rikkeijobs.test',
        cvId: 103,
        cvSnapshotUrl: 'https://storage.test/cv3.pdf',
        coverLetter: null,
        status: 'HIRED',
        matchScore: 86,
        canWithdraw: false,
        canSendOffer: false,
        allowedTransitions: [],
        rounds: [],
        histories: [],
        offer: {
          id: 3,
          applicationId: 7,
          jobId: 2,
          jobTitle: 'Fresher Java',
          companyId: 2,
          companyName: 'FPT Software',
          candidateUserId: 3,
          candidateName: 'Lê Minh Châu',
          candidateEmail: 'candidate3@rikkeijobs.test',
          position: 'Fresher Java Developer',
          salary: '13.500.000 VND',
          startDate: '2026-12-10',
          workLocation: 'Đà Nẵng',
          note: null,
          responseDeadline: '2026-12-08T17:00:00Z',
          status: 'ACCEPTED',
          respondedAt: '2026-12-02T10:00:00Z',
          declineReason: null,
          confirmedAt: null,
          createdAt: '2026-12-01T10:00:00Z',
          updatedAt: '2026-12-02T10:00:00Z',
        },
        createdAt: '2026-11-20T09:00:00Z',
        updatedAt: '2026-12-02T10:00:00Z',
      }),
    );

    render(
      <AuthProvider initialToken="tok" initialUser={makeUser('STAFF')}>
        <MemoryRouter initialEntries={['/staff/applications/7']}>
          <Routes>
            <Route path="/staff/applications/:applicationId" element={<ApplicationDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText(/Chế độ chỉ xem \(Staff\)/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gửi Offer/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xác nhận đã đi làm/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thêm vòng phỏng vấn/i })).not.toBeInTheDocument();
  });

  it('CandidateOffersPage disables EXPIRED offer buttons, validates Decline reason, and accepts valid offer', async () => {
    const activeOffer = {
      id: 1,
      applicationId: 5,
      jobId: 6,
      jobTitle: 'Backend Specialist',
      companyId: 1,
      companyName: 'ABC Company',
      candidateUserId: 1,
      candidateName: 'Nguyễn Văn An',
      candidateEmail: 'candidate1@rikkeijobs.test',
      position: 'Backend Developer',
      salary: '22.000.000 VND',
      startDate: '2026-12-20',
      workLocation: 'Hà Nội',
      note: 'Full lương thử việc',
      responseDeadline: new Date(Date.now() + 86400000).toISOString(),
      status: 'SENT',
      respondedAt: null,
      declineReason: null,
      confirmedAt: null,
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    };

    const expiredOffer = {
      ...activeOffer,
      id: 2,
      applicationId: 6,
      position: 'Expired Role',
      responseDeadline: new Date(Date.now() - 3600000).toISOString(),
      status: 'EXPIRED',
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okJson([activeOffer, expiredOffer]))
      .mockResolvedValueOnce(okJson({ ...activeOffer, status: 'ACCEPTED' }))
      .mockResolvedValueOnce(okJson([{ ...activeOffer, status: 'ACCEPTED' }, expiredOffer]));
    globalThis.fetch = fetchMock;

    render(
      <AuthProvider initialToken="tok" initialUser={makeUser('CANDIDATE')}>
        <MemoryRouter>
          <CandidateOffersPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText(/Backend Developer — ABC Company/i)).toBeInTheDocument();
    const acceptButtons = screen.getAllByRole('button', { name: /Nhận Offer/i });
    expect(acceptButtons[0]).toBeEnabled();
    expect(acceptButtons[1]).toBeDisabled();

    // Test Decline Modal validation
    const declineButtons = screen.getAllByRole('button', { name: /Từ chối Offer/i });
    fireEvent.click(declineButtons[0]);
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận từ chối Offer/i }));
    expect(await screen.findByText(/Lý do từ chối Offer là bắt buộc/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Quay lại/i }));

    // Accept Offer
    fireEvent.click(acceptButtons[0]);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/me/offers/1/accept',
        expect.objectContaining({ method: 'POST' }),
      );
    });
    expect(await screen.findByText(/Chúc mừng! Bạn đã nhận Offer/i)).toBeInTheDocument();
  });

  it('CandidateWorkExperienceSection renders employment record in expected format', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      okJson([
        {
          id: 1,
          userId: 1,
          companyId: 1,
          companyName: 'ABC Company',
          jobId: 6,
          applicationId: 5,
          position: 'Backend Developer',
          startDate: '2026-12-20',
          confirmedAt: null,
          createdAt: '2026-12-03T10:00:00Z',
        },
      ]),
    );

    render(
      <MemoryRouter>
        <CandidateWorkExperienceSection />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('Kinh nghiệm: Backend Developer tại ABC Company'),
    ).toBeInTheDocument();
  });
});
