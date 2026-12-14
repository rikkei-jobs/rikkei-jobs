import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../shared/api/auth';
import { resetMotionRegistry } from '../../../shared/utils/motion';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import { recruitmentApi } from '../api/recruitmentApi';
import { InterviewRoundsSection } from '../components/InterviewRoundsSection';
import { ProposeSlotsModal } from '../components/ProposeSlotsModal';
import { CandidateInterviewsPage } from '../pages/CandidateInterviewsPage';
import { HrInterviewCalendarPage } from '../pages/HrInterviewCalendarPage';
import type {
  ApplicationProcessDetailResponse,
  CandidateInterviewInvitationResponse,
  HrInterviewCalendarItemResponse,
  InterviewRoundResponse,
  InterviewScheduleResponse,
} from '../types';

const makeUser = (role: 'HR' | 'CANDIDATE'): UserDto => ({
  id: role === 'HR' ? 6 : 1,
  email: role === 'HR' ? 'hr2@rikkeijobs.test' : 'candidate1@rikkeijobs.test',
  fullName: role === 'HR' ? 'HR Đông Dương' : 'Nguyễn Văn An',
  role,
  companyId: role === 'HR' ? 2 : null,
  status: 'ACTIVE',
  mustChangePassword: false,
});

const makeRound = (overrides: Partial<InterviewRoundResponse> = {}): InterviewRoundResponse => ({
  id: 8,
  applicationId: 9,
  roundNo: 1,
  name: 'Vòng 1 Kỹ thuật',
  interviewerEmail: 'tech@indochina.test',
  scheduledAt: null,
  result: 'PENDING',
  score: null,
  note: null,
  slots: [],
  activeSchedule: null,
  schedules: [],
  version: 0,
  createdAt: '2026-12-03T08:00:00Z',
  updatedAt: '2026-12-03T08:00:00Z',
  ...overrides,
});

const makeProcessDetail = (
  rounds: readonly InterviewRoundResponse[],
  status: ApplicationProcessDetailResponse['status'] = 'INTERVIEW',
): ApplicationProcessDetailResponse => ({
  id: 9,
  jobId: 2,
  jobTitle: 'Fresher Java Developer',
  companyId: 2,
  companyName: 'Đông Dương JSC',
  candidateUserId: 1,
  candidateName: 'Nguyễn Văn An',
  candidateEmail: 'candidate1@rikkeijobs.test',
  cvId: 10,
  cvSnapshotUrl: '/api/v1/applications/9/cv-snapshot',
  coverLetter: null,
  status,
  matchScore: 86,
  canWithdraw: true,
  canSendOffer: false,
  allowedTransitions: ['REJECTED'],
  rounds,
  histories: [],
  createdAt: '2026-12-03T08:00:00Z',
  updatedAt: '2026-12-03T08:00:00Z',
});

describe('UT-06 Interview Scheduling Frontend Workflows (Direction A & Accessibility)', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.restoreAllMocks();
    resetMotionRegistry();
    resetScrollLockForTests();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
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
  });

  it('ProposeSlotsModal portals to body, locks scroll, traps focus, validates duration/past/overlap, and recovers from 409', async () => {
    const baseRound = makeRound();
    const proposeSpy = vi
      .spyOn(recruitmentApi, 'proposeInterviewSlots')
      .mockRejectedValueOnce(new ApiError(409, 'Conflict', 'CONFLICT'))
      .mockResolvedValueOnce([]);
    const onRefreshDetail = vi
      .fn<() => Promise<ApplicationProcessDetailResponse>>()
      .mockResolvedValueOnce(makeProcessDetail([baseRound]));
    const onSuccess = vi.fn();

    render(
      <main id="main-content">
        <button type="button">Mở</button>
        <ProposeSlotsModal
          isOpen
          round={baseRound}
          mode="propose"
          onClose={vi.fn()}
          onSuccess={onSuccess}
          onRefreshDetail={onRefreshDetail}
        />
      </main>,
    );

    const dialog = await screen.findByRole('dialog', {
      name: /Đề xuất lịch phỏng vấn — Vòng #1/i,
    });
    expect(dialog.closest('.rj-dialog-backdrop')?.parentElement).toBe(document.body);
    expect(document.getElementById('main-content')?.contains(dialog)).toBe(false);
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

    const scope = within(dialog);
    const closeBtn = scope.getByRole('button', { name: /Đóng hộp thoại đề xuất lịch phỏng vấn/i });
    const submitBtn = scope.getByRole('button', { name: /Gửi lời mời phỏng vấn/i });

    // Tab trap
    closeBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(submitBtn).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(closeBtn).toHaveFocus();

    const startInput1 = scope.getByLabelText(/Thời gian bắt đầu #1/i);
    const endInput1 = scope.getByLabelText(/Thời gian kết thúc #1/i);

    // Past time rejected client-side
    fireEvent.change(startInput1, { target: { value: '2020-01-01T09:00' } });
    fireEvent.change(endInput1, { target: { value: '2020-01-01T10:00' } });
    fireEvent.click(submitBtn);
    expect(
      await scope.findByText(/Thời gian bắt đầu phải nằm trong tương lai/i),
    ).toBeInTheDocument();
    expect(proposeSpy).not.toHaveBeenCalled();

    // < 30 minutes rejected client-side
    fireEvent.change(startInput1, { target: { value: '2099-05-01T09:00' } });
    fireEvent.change(endInput1, { target: { value: '2099-05-01T09:15' } });
    fireEvent.click(submitBtn);
    expect(
      await scope.findByText(/Thời lượng phỏng vấn tối thiểu phải từ 30 phút/i),
    ).toBeInTheDocument();
    expect(proposeSpy).not.toHaveBeenCalled();

    // Overlapping slot rejected client-side
    fireEvent.change(endInput1, { target: { value: '2099-05-01T10:30' } });
    fireEvent.click(scope.getByRole('button', { name: /Thêm khung giờ/i }));
    fireEvent.change(scope.getByLabelText(/Thời gian bắt đầu #2/i), {
      target: { value: '2099-05-01T10:00' },
    });
    fireEvent.change(scope.getByLabelText(/Thời gian kết thúc #2/i), {
      target: { value: '2099-05-01T11:00' },
    });
    fireEvent.click(submitBtn);
    expect(
      await scope.findByText(/Các khung giờ đề xuất không được trùng hoặc giao nhau/i),
    ).toBeInTheDocument();
    expect(proposeSpy).not.toHaveBeenCalled();

    // Remove 2nd row -> valid submit hits 409 -> reload -> retry succeeds
    fireEvent.click(scope.getByRole('button', { name: /Xóa khung giờ 2/i }));
    fireEvent.click(submitBtn);

    const reloadBtn = await scope.findByRole('button', { name: 'Tải lại dữ liệu mới nhất' });
    fireEvent.click(reloadBtn);
    await waitFor(() => {
      expect(onRefreshDetail).toHaveBeenCalledTimes(1);
      expect(
        scope.queryByRole('button', { name: 'Tải lại dữ liệu mới nhất' }),
      ).not.toBeInTheDocument();
    });

    fireEvent.click(scope.getByRole('button', { name: /Gửi lời mời phỏng vấn/i }));
    await waitFor(() => {
      expect(proposeSpy).toHaveBeenCalledTimes(2);
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it('ProposeSlotsModal handles reschedule, Escape focus restore, and busy Escape blocking', async () => {
    const round = makeRound({ id: 12, roundNo: 2 });
    let resolveReschedule!: (value: readonly []) => void;
    vi.spyOn(recruitmentApi, 'rescheduleInterviewRound').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveReschedule = resolve;
        }),
    );

    const onClose = vi.fn();
    const onSuccess = vi.fn();

    render(
      <div>
        <button type="button" data-testid="trigger">
          Trigger
        </button>
        <ProposeSlotsModal
          isOpen
          round={round}
          mode="reschedule"
          onClose={onClose}
          onSuccess={onSuccess}
        />
      </div>,
    );

    const dialog = await screen.findByRole('dialog', { name: /Đổi lịch phỏng vấn — Vòng #2/i });
    const scope = within(dialog);
    fireEvent.change(scope.getByLabelText(/Thời gian bắt đầu #1/i), {
      target: { value: '2099-06-10T09:00' },
    });
    fireEvent.change(scope.getByLabelText(/Thời gian kết thúc #1/i), {
      target: { value: '2099-06-10T10:00' },
    });

    fireEvent.click(scope.getByRole('button', { name: /Hủy lịch cũ & gửi khung mới/i }));
    // Busy: Escape must NOT close
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => {
      resolveReschedule([]);
      await Promise.resolve();
    });
    expect(onSuccess).toHaveBeenCalledWith([], 'reschedule');
  });

  it('InterviewRoundsSection shows candidate info, Direction A badges without raw enum codes, Meet link, and Đổi lịch button', () => {
    const scheduledRound = makeRound({
      id: 9,
      applicationId: 8,
      roundNo: 2,
      name: 'Vòng 2: PM',
      interviewerEmail: 'pm@indochina.test',
      scheduledAt: '2099-05-02T02:00:00Z',
      slots: [
        {
          id: 1,
          roundId: 9,
          startAt: '2099-05-02T02:00:00Z',
          endAt: '2099-05-02T03:00:00Z',
          status: 'PICKED',
        },
        {
          id: 2,
          roundId: 9,
          startAt: '2099-05-03T02:00:00Z',
          endAt: '2099-05-03T03:00:00Z',
          status: 'CANCELLED',
        },
      ],
      activeSchedule: {
        id: 20,
        roundId: 9,
        slotId: 1,
        meetUrl: 'https://meet.rikkei.edu.vn/room-9',
        startAt: '2099-05-02T02:00:00Z',
        endAt: '2099-05-02T03:00:00Z',
        reminded24hAt: null,
        reminded1hAt: null,
        status: 'SCHEDULED',
        createdAt: '2026-12-03T10:00:00Z',
      },
    });

    const onReschedule = vi.fn();
    const { container } = render(
      <InterviewRoundsSection
        rounds={[scheduledRound]}
        applicationStatus="INTERVIEW"
        canManage
        canSendOffer={false}
        candidateName="Lê Minh Châu"
        candidateEmail="candidate3@rikkeijobs.test"
        onAddRound={vi.fn()}
        onUpdateRound={vi.fn()}
        onProposeSlots={vi.fn()}
        onRescheduleRound={onReschedule}
      />,
    );

    expect(screen.getByText(/Lê Minh Châu/)).toBeInTheDocument();
    expect(screen.getByText('Đã chọn')).toBeInTheDocument();
    expect(screen.getByText('Đã hủy')).toBeInTheDocument();
    expect(screen.getByText('Đã lên lịch')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\b(OPEN|PICKED|CANCELLED|SCHEDULED|DONE)\b/);

    const meetLink = screen.getByRole('link', { name: /Vào phòng họp/i });
    expect(meetLink).toHaveAttribute('href', 'https://meet.rikkei.edu.vn/room-9');
    expect(meetLink).toHaveAttribute('rel', 'noopener noreferrer');

    fireEvent.click(screen.getByRole('button', { name: /Đổi lịch/i }));
    expect(onReschedule).toHaveBeenCalledWith(scheduledRound);
  });

  it('HrInterviewCalendarPage computes 7-day week in Asia/Ho_Chi_Minh, switches weeks, and opens portaled detail dialog with Escape focus restore', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // 2026-12-14T18:30:00Z = 2026-12-15 01:30 GMT+7 (Tuesday in Asia/Ho_Chi_Minh)
    vi.setSystemTime(new Date('2026-12-14T18:30:00Z'));

    const item: HrInterviewCalendarItemResponse = {
      scheduleId: 1,
      roundId: 9,
      applicationId: 8,
      roundNo: 2,
      roundName: 'Quản lý dự án',
      interviewerEmail: 'pm@indochina.test',
      candidateUserId: 3,
      candidateName: 'Lê Minh Châu',
      candidateEmail: 'candidate3@rikkeijobs.test',
      jobId: 8,
      jobTitle: 'QA Engineer',
      startAt: '2026-12-14T18:30:00Z',
      endAt: '2026-12-14T19:30:00Z',
      meetUrl: 'https://meet.rikkei.edu.vn/room-qa-9',
      status: 'SCHEDULED',
      reminded24hAt: null,
      reminded1hAt: null,
    };

    const getSpy = vi.spyOn(recruitmentApi, 'getHrCompanyInterviews').mockResolvedValue([item]);

    render(
      <AuthProvider initialToken="hr-jwt" initialUser={makeUser('HR')}>
        <MemoryRouter>
          <HrInterviewCalendarPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const candidateBtn = await screen.findByRole('button', { name: /Lê Minh Châu/i });
    const tuesdayCard = screen.getByRole('region', { name: 'Lưới lịch tuần 7 ngày' });
    const tuesdaySection = tuesdayCard.querySelector(
      'section[aria-label="Thứ 3 15/12/2026"]',
    ) as HTMLElement;
    expect(tuesdaySection).toBeInTheDocument();
    expect(tuesdaySection).toHaveClass('rj-card-accent-top');
    expect(within(tuesdaySection).getByText('Lê Minh Châu')).toBeInTheDocument();

    // Open detail modal
    candidateBtn.focus();
    fireEvent.click(candidateBtn);

    const dialog = await screen.findByRole('dialog', {
      name: /Chi tiết buổi phỏng vấn — Vòng #2/i,
    });
    expect(dialog.closest('.rj-dialog-backdrop')?.parentElement).toBe(document.body);
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');
    expect(within(dialog).getByRole('link', { name: /Vào phòng họp/i })).toHaveAttribute(
      'href',
      'https://meet.rikkei.edu.vn/room-qa-9',
    );
    expect(within(dialog).getByRole('link', { name: /Xem đơn & đổi lịch/i })).toHaveAttribute(
      'href',
      '/hr/applications/8',
    );

    // Escape closes dialog and restores focus
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
      expect(candidateBtn).toHaveFocus();
    });

    fireEvent.click(screen.getByRole('button', { name: /Tuần sau/i }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledTimes(2);
    });
  });

  it('CandidateInterviewsPage handles 409 inside portaled confirm modal, reloads latest, and succeeds when picking valid slot', async () => {
    const invitationOpen: CandidateInterviewInvitationResponse = {
      roundId: 8,
      applicationId: 9,
      roundNo: 1,
      roundName: 'Vòng 1 Kỹ thuật',
      roundNote: 'Chuẩn bị laptop',
      interviewerEmail: 'tech@indochina.test',
      jobId: 2,
      jobTitle: 'Fresher Java Developer',
      companyId: 2,
      companyName: 'Đông Dương JSC',
      applicationStatus: 'INTERVIEW',
      slots: [
        {
          id: 101,
          roundId: 8,
          startAt: '2099-05-05T02:00:00Z',
          endAt: '2099-05-05T03:00:00Z',
          status: 'OPEN',
        },
        {
          id: 102,
          roundId: 8,
          startAt: '2099-05-06T02:00:00Z',
          endAt: '2099-05-06T03:00:00Z',
          status: 'OPEN',
        },
      ],
      activeSchedule: null,
      scheduleHistory: [],
    };

    const invitationAfterConflict: CandidateInterviewInvitationResponse = {
      ...invitationOpen,
      slots: [
        { ...invitationOpen.slots[0], status: 'CANCELLED' },
        { ...invitationOpen.slots[1], status: 'OPEN' },
      ],
    };

    const pickedSchedule: InterviewScheduleResponse = {
      id: 77,
      roundId: 8,
      slotId: 102,
      meetUrl: 'https://meet.rikkei.edu.vn/room-102',
      startAt: '2099-05-06T02:00:00Z',
      endAt: '2099-05-06T03:00:00Z',
      reminded24hAt: null,
      reminded1hAt: null,
      status: 'SCHEDULED',
      createdAt: '2026-12-04T08:00:00Z',
    };

    const invitationConfirmed: CandidateInterviewInvitationResponse = {
      ...invitationOpen,
      slots: [
        { ...invitationOpen.slots[0], status: 'CANCELLED' },
        { ...invitationOpen.slots[1], status: 'PICKED' },
      ],
      activeSchedule: pickedSchedule,
      scheduleHistory: [pickedSchedule],
    };

    const getSpy = vi
      .spyOn(recruitmentApi, 'getMyInterviews')
      .mockResolvedValueOnce([invitationOpen])
      .mockResolvedValueOnce([invitationAfterConflict])
      .mockResolvedValueOnce([invitationConfirmed]);
    const pickSpy = vi
      .spyOn(recruitmentApi, 'pickInterviewSlot')
      .mockRejectedValueOnce(new ApiError(409, 'Slot cancelled', 'SLOT_NOT_AVAILABLE'))
      .mockResolvedValueOnce(pickedSchedule);

    const { container } = render(
      <AuthProvider initialToken="cand-jwt" initialUser={makeUser('CANDIDATE')}>
        <MemoryRouter>
          <CandidateInterviewsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const pickButtons = await screen.findAllByRole('button', { name: /Chọn khung giờ/i });
    expect(pickButtons).toHaveLength(2);
    fireEvent.click(pickButtons[0]);

    const dialog = await screen.findByRole('dialog', {
      name: /Xác nhận chọn khung giờ phỏng vấn/i,
    });
    expect(dialog.closest('.rj-dialog-backdrop')?.parentElement).toBe(document.body);
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

    // Hit 409 inside modal
    fireEvent.click(within(dialog).getByRole('button', { name: /Xác nhận chốt lịch/i }));
    expect(
      await within(dialog).findByText(
        /Khung giờ phỏng vấn này đã được chọn hoặc không còn khả dụng/i,
      ),
    ).toBeInTheDocument();

    // Reload inside modal -> closes modal with notice because slot 101 is CANCELLED
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tải lại dữ liệu mới nhất' }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
    });
    expect(
      screen.getByText(/Khung giờ hoặc lời mời phỏng vấn này đã thay đổi ở phiên khác/i),
    ).toBeInTheDocument();

    // Pick remaining OPEN slot 102 -> succeeds & shows Meet link
    const remainingPickBtn = screen.getByRole('button', { name: /Chọn khung giờ/i });
    fireEvent.click(remainingPickBtn);
    const confirmDialog2 = await screen.findByRole('dialog', {
      name: /Xác nhận chọn khung giờ phỏng vấn/i,
    });
    fireEvent.click(within(confirmDialog2).getByRole('button', { name: /Xác nhận chốt lịch/i }));

    await waitFor(() => {
      expect(pickSpy).toHaveBeenNthCalledWith(2, 8, { slotId: 102 }, expect.any(AbortSignal));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const meetLink = await screen.findByRole('link', { name: /Vào phòng họp/i });
    expect(meetLink).toHaveAttribute('href', 'https://meet.rikkei.edu.vn/room-102');
    expect(container.textContent).not.toMatch(/\b(OPEN|PICKED|CANCELLED|SCHEDULED|DONE)\b/);
  });

  it('CandidateInterviewsPage shows ErrorState with retry and EmptyState cleanly', async () => {
    const getSpy = vi
      .spyOn(recruitmentApi, 'getMyInterviews')
      .mockRejectedValueOnce(new ApiError(500, 'Server error', 'INTERNAL_ERROR'))
      .mockResolvedValueOnce([]);

    render(
      <AuthProvider initialToken="cand-jwt" initialUser={makeUser('CANDIDATE')}>
        <MemoryRouter>
          <CandidateInterviewsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Không thể tải danh sách lịch phỏng vấn')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    expect(await screen.findByText('Bạn chưa có lời mời phỏng vấn nào')).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledTimes(2);
  });

  it('CandidateInterviewsPage disables slot picking outside SCREENING/INTERVIEW and closes 409 modal when application transitioned to REJECTED', async () => {
    const offerInv: CandidateInterviewInvitationResponse = {
      applicationId: 12,
      roundId: 18,
      roundNo: 1,
      roundName: 'Vòng 1 Kỹ thuật',
      roundNote: null,
      interviewerEmail: 'tech@indochina.test',
      jobId: 2,
      jobTitle: 'Backend Java Intern',
      companyId: 2,
      companyName: 'Đông Dương JSC',
      applicationStatus: 'OFFER',
      slots: [
        {
          id: 201,
          roundId: 18,
          startAt: '2099-05-05T02:00:00Z',
          endAt: '2099-05-05T03:00:00Z',
          status: 'OPEN',
        },
      ],
      activeSchedule: null,
      scheduleHistory: [],
    };

    const screeningInv: CandidateInterviewInvitationResponse = {
      ...offerInv,
      applicationId: 13,
      roundId: 19,
      applicationStatus: 'INTERVIEW',
      jobTitle: 'Frontend React Intern',
      slots: [
        {
          id: 202,
          roundId: 19,
          startAt: '2099-05-06T02:00:00Z',
          endAt: '2099-05-06T03:00:00Z',
          status: 'OPEN',
        },
      ],
    };

    const rejectedAfterConflict: CandidateInterviewInvitationResponse = {
      ...screeningInv,
      applicationStatus: 'REJECTED',
    };

    const getSpy = vi
      .spyOn(recruitmentApi, 'getMyInterviews')
      .mockResolvedValueOnce([offerInv, screeningInv])
      .mockResolvedValueOnce([offerInv, rejectedAfterConflict]);
    vi.spyOn(recruitmentApi, 'pickInterviewSlot').mockRejectedValueOnce(
      new ApiError(409, 'Application closed', 'APPLICATION_NOT_ELIGIBLE'),
    );

    render(
      <AuthProvider initialToken="cand-jwt" initialUser={makeUser('CANDIDATE')}>
        <MemoryRouter>
          <CandidateInterviewsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    // Only the INTERVIEW card renders "Chọn khung giờ"; OFFER card must not expose it
    const pickButtons = await screen.findAllByRole('button', { name: /Chọn khung giờ/i });
    expect(pickButtons).toHaveLength(1);
    const offerCard = screen.getByRole('article', { name: /Backend Java Intern/i });
    expect(within(offerCard).queryByRole('button', { name: /Chọn khung giờ/i })).toBeNull();

    fireEvent.click(pickButtons[0]);
    const dialog = await screen.findByRole('dialog', {
      name: /Xác nhận chọn khung giờ phỏng vấn/i,
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Xác nhận chốt lịch/i }));

    expect(
      await within(dialog).findByRole('button', { name: 'Tải lại dữ liệu mới nhất' }),
    ).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Tải lại dữ liệu mới nhất' }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const unavailableAlert = await screen.findByRole('alert');
    expect(unavailableAlert).toHaveTextContent(
      /Khung giờ hoặc lời mời phỏng vấn này đã thay đổi ở phiên khác và không còn khả dụng/i,
    );
    expect(document.activeElement).toBe(unavailableAlert);
    expect(screen.queryByRole('button', { name: /Chọn khung giờ/i })).not.toBeInTheDocument();
  });

  it('ProposeSlotsModal skips restore-focus on unmount when onSuccess handles focus handoff', async () => {
    vi.spyOn(recruitmentApi, 'proposeInterviewSlots').mockResolvedValueOnce([
      {
        id: 301,
        roundId: 8,
        startAt: '2099-05-05T02:00:00Z',
        endAt: '2099-05-05T03:00:00Z',
        status: 'OPEN',
      },
    ]);

    function Harness() {
      const [open, setOpen] = useState(false);
      const [saved, setSaved] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Mở đề xuất
          </button>
          {saved && (
            <div role="status" tabIndex={-1} ref={(el) => el?.focus()}>
              Đã lưu lịch
            </div>
          )}
          <ProposeSlotsModal
            isOpen={open}
            mode="propose"
            round={makeRound()}
            onClose={() => setOpen(false)}
            onSuccess={() => {
              setOpen(false);
              setSaved(true);
            }}
          />
        </div>
      );
    }

    render(<Harness />);
    const triggerBtn = screen.getByRole('button', { name: 'Mở đề xuất' });
    triggerBtn.focus();
    fireEvent.click(triggerBtn);

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /Gửi lời mời phỏng vấn/i }));

    const statusBanner = await screen.findByRole('status');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(statusBanner);
    expect(document.activeElement).not.toBe(triggerBtn);
  });
});
