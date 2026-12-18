import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { jobMatchApi, type JobMatchResponse } from '../../../shared/api/jobMatch';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';
import { resetMotionRegistry } from '../../../shared/utils/motion';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import { portfolioApi } from '../../candidate/api/portfolioApi';
import { fetchCandidateInternships } from '../../internship/api/candidateInternships';
import { recruitmentApi } from '../api/recruitmentApi';

vi.mock('../../internship/api/candidateInternships', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../internship/api/candidateInternships')>();
  return {
    ...actual,
    fetchCandidateInternships: vi.fn(),
  };
});
import { CandidateWorkExperienceSection } from '../components/CandidateWorkExperienceSection';
import { OfferCountdown } from '../components/OfferCountdown';
import { ApplicationDetailPage } from '../pages/ApplicationDetailPage';
import { CandidateOffersPage } from '../pages/CandidateOffersPage';
import type { ApplicationProcessDetailResponse, OfferResponse } from '../types';

const makeUser = (role: UserDto['role']): UserDto => ({
  id: role === 'CANDIDATE' ? 1 : 4,
  email: `${role.toLowerCase()}@rikkeijobs.test`,
  fullName: role === 'CANDIDATE' ? 'Nguyễn Văn An' : 'Đại diện HR',
  role,
  companyId: role === 'HR' ? 1 : null,
  status: 'ACTIVE',
  mustChangePassword: false,
});

const makeOffer = (overrides: Partial<OfferResponse> = {}): OfferResponse => ({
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
  salary: '22.000.000 VND / tháng',
  startDate: '2026-12-20',
  workLocation: 'Hà Nội',
  note: 'Full lương thử việc',
  responseDeadline: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
  status: 'SENT',
  respondedAt: null,
  declineReason: null,
  confirmedAt: null,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  ...overrides,
});

const makeDetail = (
  overrides: Partial<ApplicationProcessDetailResponse> = {},
): ApplicationProcessDetailResponse => ({
  id: 1,
  jobId: 1,
  jobTitle: 'Backend Java Developer',
  companyId: 1,
  companyName: 'Rikkeisoft',
  candidateUserId: 1,
  candidateName: 'Nguyễn Văn An',
  candidateEmail: 'candidate1@rikkeijobs.test',
  cvId: 101,
  cvSnapshotUrl: '/api/v1/applications/1/cv-snapshot',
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
      note: 'Tốt',
      version: 0,
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    },
  ],
  histories: [],
  offer: null,
  createdAt: '2026-12-01T09:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  ...overrides,
});

describe('UT-07 Offer Workflow, Direction A & Accessibility Tests', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.restoreAllMocks();
    resetMotionRegistry();
    resetScrollLockForTests();
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken('test-jwt');
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(portfolioApi, 'getCandidatePortfolio').mockResolvedValue([]);
    vi.mocked(fetchCandidateInternships).mockResolvedValue([]);
    vi.spyOn(jobMatchApi, 'getCandidateJobMatch').mockImplementation(
      (_jobId, _userId, signal) =>
        new Promise<JobMatchResponse>((resolve, reject) => {
          if (signal?.aborted) {
            reject(new DOMException('Aborted', 'AbortError'));
            return;
          }
          resolve({
            jobId: 1,
            userId: 1,
            score: 88,
            belowMinimum: false,
            met: [],
            missing: [],
          });
        }),
    );
  });

  afterEach(() => {
    const actWarnings = consoleErrorSpy.mock.calls
      .map((args: unknown[]) => args.map(String).join(' '))
      .filter((msg: string) => /act\(/i.test(msg) || /not wrapped in act/i.test(msg));
    expect(actWarnings).toEqual([]);
    consoleErrorSpy.mockRestore();
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetScrollLockForTests();
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken(null);
  });

  it('OfferCountdown ticks live while SENT, stops on unmount, and fires onExpire once on >0 to <=0 transition', () => {
    vi.useFakeTimers();
    const baseNow = new Date('2026-12-10T10:00:00Z').getTime();
    vi.setSystemTime(baseNow);
    const onExpire = vi.fn();

    const { unmount } = render(
      <OfferCountdown
        deadlineIso={new Date(baseNow + 2500).toISOString()}
        status="SENT"
        onExpire={onExpire}
      />,
    );

    const timerEl = screen.getByRole('timer');
    expect(timerEl).toHaveTextContent('Còn 00:00:02');

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole('timer')).toHaveTextContent('Còn 00:00:01');
    expect(onExpire).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('Đã hết hạn phản hồi');

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(onExpire).toHaveBeenCalledTimes(1);
    unmount();
  });

  it('OfferCountdown fires onExpire once via useEffect when mounted with SENT and already-past deadline', () => {
    vi.useFakeTimers();
    const baseNow = new Date('2026-12-10T10:00:00Z').getTime();
    vi.setSystemTime(baseNow);
    const onExpire = vi.fn();

    render(
      <OfferCountdown
        deadlineIso={new Date(baseNow - 1000).toISOString()}
        status="SENT"
        onExpire={onExpire}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Đã hết hạn phản hồi');
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('HR SendOfferModal uses portal, traps Tab/Shift+Tab, blocks Escape while busy, restores focus on Escape, and handles 409/400 cleanly', async () => {
    const detailEligible = makeDetail();
    const createdOffer = makeOffer({
      id: 10,
      applicationId: 1,
      jobId: 1,
      position: 'Backend Java Developer',
      salary: '25.000.000 VND',
      workLocation: 'Hà Nội',
    });

    vi.spyOn(recruitmentApi, 'getApplicationProcessDetail')
      .mockResolvedValueOnce(detailEligible)
      .mockResolvedValueOnce(detailEligible)
      .mockResolvedValueOnce({
        ...detailEligible,
        status: 'OFFER',
        canSendOffer: false,
        offer: createdOffer,
      });

    let rejectSend!: (err: unknown) => void;
    const sendSpy = vi
      .spyOn(recruitmentApi, 'sendOffer')
      .mockImplementationOnce(
        () =>
          new Promise<OfferResponse>((_resolve, reject) => {
            rejectSend = reject;
          }),
      )
      .mockResolvedValueOnce(createdOffer);

    render(
      <AuthProvider initialToken="tok" initialUser={makeUser('HR')}>
        <MemoryRouter initialEntries={['/hr/applications/1']}>
          <Routes>
            <Route path="/hr/applications/:id" element={<ApplicationDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    const sendBtn = await screen.findByRole('button', { name: /Gửi Offer cho ứng viên/i });
    expect(sendBtn).toBeEnabled();
    sendBtn.focus();
    fireEvent.click(sendBtn);

    const dialog = await screen.findByRole('dialog', { name: 'Gửi Offer tuyển dụng' });
    expect(dialog.closest('.rj-dialog-backdrop')?.parentElement).toBe(document.body);
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

    // Escape closes and restores focus to trigger
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(sendBtn).toHaveFocus();
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
    });

    // Re-open, test Tab trap & validation
    fireEvent.click(sendBtn);
    const reopened = await screen.findByRole('dialog', { name: 'Gửi Offer tuyển dụng' });
    const scope = within(reopened);

    const closeBtn = scope.getByRole('button', { name: 'Đóng hộp thoại gửi Offer' });
    const submitBtn = scope.getByRole('button', { name: /Xác nhận gửi Offer/i });
    closeBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(submitBtn).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(closeBtn).toHaveFocus();

    fireEvent.click(submitBtn);
    expect(await scope.findByText('Mức lương đề nghị không được để trống.')).toBeInTheDocument();

    fireEvent.change(scope.getByLabelText(/Mức lương đề nghị/i), {
      target: { value: '25.000.000 VND' },
    });
    fireEvent.change(scope.getByLabelText(/Địa điểm làm việc/i), {
      target: { value: 'Hà Nội' },
    });

    // While submitting, Escape is blocked
    fireEvent.click(submitBtn);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await act(async () => {
      rejectSend(new ApiError(409, 'Conflict', 'OFFER_NOT_ELIGIBLE'));
      await Promise.resolve();
    });

    expect(await scope.findByRole('alert')).toHaveTextContent(
      /Hồ sơ hiện chưa đủ điều kiện gửi Offer/i,
    );
    fireEvent.click(scope.getByRole('button', { name: 'Tải lại dữ liệu mới nhất' }));
    await waitFor(() => {
      expect(
        scope.queryByRole('button', { name: 'Tải lại dữ liệu mới nhất' }),
      ).not.toBeInTheDocument();
    });

    fireEvent.click(scope.getByRole('button', { name: /Xác nhận gửi Offer/i }));
    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Đang chờ phản hồi')).toBeInTheDocument();
  });

  it('HrOfferSection displays declineReason in alert for DECLINED offer and hides HR mutations for STAFF', async () => {
    vi.spyOn(recruitmentApi, 'getApplicationProcessDetail').mockResolvedValueOnce(
      makeDetail({
        status: 'REJECTED',
        canSendOffer: false,
        allowedTransitions: [],
        offer: makeOffer({
          status: 'DECLINED',
          respondedAt: '2026-12-03T11:00:00Z',
          declineReason: 'Tôi chọn công ty gần nhà hơn.',
        }),
      }),
    );

    render(
      <AuthProvider initialToken="tok" initialUser={makeUser('STAFF')}>
        <MemoryRouter initialEntries={['/staff/applications/1']}>
          <Routes>
            <Route path="/staff/applications/:id" element={<ApplicationDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Chế độ theo dõi chỉ đọc')).toBeInTheDocument();
    expect(screen.getByText('Tôi chọn công ty gần nhà hơn.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gửi Offer/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xác nhận đã đi làm/i })).not.toBeInTheDocument();
  });

  it('CandidateOffersPage disables EXPIRED offer actions, traps focus & validates DeclineOfferModal (409/400), and accepts valid offer with status link to /candidate/profile', async () => {
    const activeOffer = makeOffer({
      id: 1,
      position: 'Backend Developer',
      companyName: 'ABC Company',
      status: 'SENT',
    });
    const expiredOffer = makeOffer({
      id: 2,
      applicationId: 6,
      position: 'Expired Role',
      responseDeadline: new Date(Date.now() - 3600 * 1000).toISOString(),
      status: 'EXPIRED',
    });
    const acceptedOffer = makeOffer({
      id: 1,
      status: 'ACCEPTED',
      respondedAt: '2026-12-04T09:00:00Z',
    });

    vi.spyOn(recruitmentApi, 'getMyOffers')
      .mockResolvedValueOnce([activeOffer, expiredOffer])
      .mockResolvedValueOnce([activeOffer, expiredOffer])
      .mockResolvedValueOnce([acceptedOffer, expiredOffer]);
    vi.spyOn(recruitmentApi, 'declineMyOffer').mockRejectedValueOnce(
      new ApiError(409, 'Expired', 'OFFER_EXPIRED'),
    );
    const acceptSpy = vi
      .spyOn(recruitmentApi, 'acceptMyOffer')
      .mockResolvedValueOnce(acceptedOffer);

    render(
      <AuthProvider initialToken="tok" initialUser={makeUser('CANDIDATE')}>
        <MemoryRouter>
          <CandidateOffersPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Offer tuyển dụng của tôi' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Backend Developer — ABC Company')).toBeInTheDocument();
    expect(screen.getAllByText('20/12/2026')).toHaveLength(2);

    const acceptButtons = screen.getAllByRole('button', { name: /Nhận Offer/i });
    expect(acceptButtons[0]).toBeEnabled();
    expect(acceptButtons[1]).toBeDisabled();

    // Open DeclineOfferModal -> test portal, validation, 409 recovery, Escape focus restore
    const declineButtons = screen.getAllByRole('button', { name: /Từ chối Offer/i });
    declineButtons[0].focus();
    fireEvent.click(declineButtons[0]);

    const declineDialog = await screen.findByRole('dialog', {
      name: /Từ chối Offer — Backend Developer/i,
    });
    expect(declineDialog.closest('.rj-dialog-backdrop')?.parentElement).toBe(document.body);
    const declineScope = within(declineDialog);

    fireEvent.click(declineScope.getByRole('button', { name: /Xác nhận từ chối Offer/i }));
    expect(
      await declineScope.findByText(/Lý do từ chối Offer là bắt buộc, không được để trống/i),
    ).toBeInTheDocument();
    expect(declineScope.getByLabelText(/Lý do từ chối Offer/i)).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    fireEvent.change(declineScope.getByLabelText(/Lý do từ chối Offer/i), {
      target: { value: 'Định hướng khác' },
    });
    fireEvent.click(declineScope.getByRole('button', { name: /Xác nhận từ chối Offer/i }));
    expect(
      await declineScope.findByText(
        /Offer đã quá hạn phản hồi nên không thể thực hiện thao tác này/i,
      ),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(declineButtons[0]).toHaveFocus();
    });

    // Accept Offer -> focused role="status" banner with link to /candidate/profile
    fireEvent.click(acceptButtons[0]);
    await waitFor(() => {
      expect(acceptSpy).toHaveBeenCalledWith(1);
    });
    const successText = await screen.findByText(/Chúc mừng! Bạn đã nhận Offer/i);
    const statusBanner = successText.closest('[role="status"]');
    expect(statusBanner).not.toBeNull();
    expect(statusBanner).toHaveFocus();
    expect(
      screen.getByRole('link', { name: /Xem mục Kinh nghiệm làm việc trong Hồ sơ/i }),
    ).toHaveAttribute('href', '/candidate/profile');
  });

  it('DeclineOfferModal 409 refresh moves focus off disabled trigger when offer expired and syncs expanded detail on valid decline', async () => {
    const activeOffer = makeOffer({
      id: 1,
      position: 'Backend Developer',
      companyName: 'ABC Company',
      status: 'SENT',
    });
    const expiredOnServer = makeOffer({
      id: 1,
      position: 'Backend Developer',
      companyName: 'ABC Company',
      status: 'EXPIRED',
      responseDeadline: new Date(Date.now() - 1000).toISOString(),
    });
    const activeOffer2 = makeOffer({
      id: 2,
      applicationId: 9,
      position: 'Frontend Developer',
      companyName: 'Rikkei Digital',
      status: 'SENT',
    });
    const declinedOffer = makeOffer({
      id: 2,
      applicationId: 9,
      position: 'Frontend Developer',
      companyName: 'Rikkei Digital',
      status: 'DECLINED',
      declineReason: 'Không phù hợp lịch làm việc',
      respondedAt: '2026-12-05T10:00:00Z',
      updatedAt: '2026-12-05T10:00:00Z',
    });

    vi.spyOn(recruitmentApi, 'getMyOffers')
      .mockResolvedValueOnce([activeOffer, activeOffer2])
      .mockResolvedValueOnce([expiredOnServer, activeOffer2])
      .mockResolvedValueOnce([expiredOnServer, declinedOffer]);
    vi.spyOn(recruitmentApi, 'getMyOfferDetail').mockResolvedValueOnce(activeOffer2);
    vi.spyOn(recruitmentApi, 'declineMyOffer')
      .mockRejectedValueOnce(new ApiError(409, 'Expired', 'OFFER_EXPIRED'))
      .mockResolvedValueOnce(declinedOffer);

    render(
      <AuthProvider initialToken="tok" initialUser={makeUser('CANDIDATE')}>
        <MemoryRouter>
          <CandidateOffersPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const declineButtons = await screen.findAllByRole('button', { name: /Từ chối Offer/i });
    declineButtons[0].focus();
    fireEvent.click(declineButtons[0]);

    const dialog = await screen.findByRole('dialog', {
      name: /Từ chối Offer — Backend Developer/i,
    });
    fireEvent.change(within(dialog).getByLabelText(/Lý do từ chối Offer/i), {
      target: { value: 'Lý do' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Xác nhận từ chối Offer/i }));

    const reloadBtn = await within(dialog).findByRole('button', {
      name: 'Tải lại dữ liệu mới nhất',
    });
    fireEvent.click(reloadBtn);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const noticeAlert = await screen.findByRole('alert');
    expect(noticeAlert).toHaveTextContent(/đã hết hạn phản hồi/i);
    expect(document.activeElement).not.toBe(document.body);
    expect(noticeAlert).toHaveFocus();
    expect(screen.getAllByRole('button', { name: /Từ chối Offer/i })[0]).toBeDisabled();

    // Expand second offer detail, then decline -> expanded detail & status stay synced
    const viewButtons = screen.getAllByRole('button', { name: /Xem chi tiết/i });
    fireEvent.click(viewButtons[1]);
    expect(await screen.findByText('Thông tin bổ sung của Offer #2')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Từ chối Offer/i })[1]);
    const dialog2 = await screen.findByRole('dialog', {
      name: /Từ chối Offer — Frontend Developer/i,
    });
    fireEvent.change(within(dialog2).getByLabelText(/Lý do từ chối Offer/i), {
      target: { value: 'Không phù hợp lịch làm việc' },
    });
    fireEvent.click(within(dialog2).getByRole('button', { name: /Xác nhận từ chối Offer/i }));

    expect(
      await screen.findByText('Bạn đã từ chối Offer vị trí Frontend Developer.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Thông tin bổ sung của Offer #2')).toBeInTheDocument();
  });

  it('CandidateWorkExperienceSection formats startDate and confirmedAt via formatDisplayDate, keeps compact badges, and links to /candidate/offers', async () => {
    vi.spyOn(recruitmentApi, 'getMyEmploymentRecords').mockResolvedValueOnce([
      {
        id: 1,
        userId: 1,
        companyId: 4,
        companyName: 'CMC Global',
        jobId: 4,
        applicationId: 5,
        position: 'Frontend Developer (ReactJS)',
        startDate: '2026-12-20',
        confirmedAt: '2026-12-21T09:00:00Z',
        createdAt: '2026-12-10T10:00:00Z',
      },
      {
        id: 2,
        userId: 1,
        companyId: 1,
        companyName: 'ABC Company',
        jobId: 6,
        applicationId: 7,
        position: 'Backend Developer',
        startDate: '2026-12-28',
        confirmedAt: null,
        createdAt: '2026-12-11T10:00:00Z',
      },
    ]);

    render(
      <MemoryRouter>
        <CandidateWorkExperienceSection />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('Kinh nghiệm: Frontend Developer (ReactJS) tại CMC Global'),
    ).toBeInTheDocument();
    expect(screen.getByText('Ngày bắt đầu làm việc: 20/12/2026')).toBeInTheDocument();
    expect(screen.getByText('Đã xác nhận đi làm ngày 21/12/2026')).toBeInTheDocument();
    const confirmedBadge = screen.getByText('Đã xác nhận đi làm');
    expect(confirmedBadge.textContent?.length).toBeLessThanOrEqual(20);

    expect(screen.getByText('Kinh nghiệm: Backend Developer tại ABC Company')).toBeInTheDocument();
    expect(screen.getByText('Đã nhận Offer · Chờ HR xác nhận đi làm')).toBeInTheDocument();
    const pendingBadge = screen.getByText('Chờ xác nhận đi làm');
    expect(pendingBadge.textContent?.length).toBeLessThanOrEqual(20);

    expect(screen.getByRole('link', { name: 'Quản lý Offer' })).toHaveAttribute(
      'href',
      '/candidate/offers',
    );
  });
});
