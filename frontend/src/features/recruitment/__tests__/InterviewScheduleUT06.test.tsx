import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../identity/context/AuthContext';
import { ApiError } from '../../../shared/api/auth';
import * as recruitmentApi from '../api/recruitmentApi';
import { InterviewRoundsSection } from '../components/InterviewRoundsSection';
import { ProposeSlotsModal } from '../components/ProposeSlotsModal';
import { CandidateInterviewsPage } from '../pages/CandidateInterviewsPage';
import { HrInterviewCalendarPage } from '../pages/HrInterviewCalendarPage';
import type {
  CandidateInterviewInvitation,
  HrInterviewCalendarItem,
  InterviewRound,
} from '../types';

vi.mock('../api/recruitmentApi', async () => {
  const actual = await vi.importActual<typeof recruitmentApi>('../api/recruitmentApi');
  return {
    ...actual,
    proposeInterviewSlots: vi.fn(),
    rescheduleInterviewRound: vi.fn(),
    getHrCompanyInterviews: vi.fn(),
    getMyInterviews: vi.fn(),
    pickInterviewSlot: vi.fn(),
  };
});

function seedUser(role: 'HR' | 'CANDIDATE') {
  localStorage.setItem('rikkei_jobs_access_token', 'fake-token');
  localStorage.setItem(
    'rikkei_jobs_auth_user',
    JSON.stringify({
      id: role === 'HR' ? 6 : 1,
      email: role === 'HR' ? 'hr2@rikkeijobs.test' : 'candidate1@rikkeijobs.test',
      fullName: role === 'HR' ? 'HR Đông Dương' : 'Nguyễn Văn An',
      role,
      companyId: role === 'HR' ? 2 : null,
      status: 'ACTIVE',
      mustChangePassword: false,
    }),
  );
}

describe('UT-06 Interview Scheduling Frontend Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('validates slot timing (>=30m and future) and calls propose/reschedule APIs', async () => {
    const baseRound: InterviewRound = {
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
      createdAt: '2026-12-03T08:00:00Z',
      updatedAt: '2026-12-03T08:00:00Z',
    };

    const onSuccess = vi.fn();
    render(
      <ProposeSlotsModal
        round={baseRound}
        mode="propose"
        onClose={vi.fn()}
        onSuccess={onSuccess}
      />,
    );

    const startInput = screen.getByLabelText(/Thời gian bắt đầu/i) as HTMLInputElement;
    const endInput = screen.getByLabelText(/Thời gian kết thúc/i) as HTMLInputElement;

    // Duration < 30 minutes should be rejected client-side without API call
    fireEvent.change(startInput, { target: { value: '2099-05-01T09:00' } });
    fireEvent.change(endInput, { target: { value: '2099-05-01T09:15' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi lời mời phỏng vấn/i }));

    expect(
      await screen.findByText(/Thời lượng phỏng vấn tối thiểu phải từ 30 phút/i),
    ).toBeInTheDocument();
    expect(recruitmentApi.proposeInterviewSlots).not.toHaveBeenCalled();

    // Valid future >= 30m slot triggers proposeInterviewSlots
    vi.mocked(recruitmentApi.proposeInterviewSlots).mockResolvedValue([]);
    fireEvent.change(startInput, { target: { value: '2099-05-01T09:00' } });
    fireEvent.change(endInput, { target: { value: '2099-05-01T10:00' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi lời mời phỏng vấn/i }));

    await waitFor(() => {
      expect(recruitmentApi.proposeInterviewSlots).toHaveBeenCalledTimes(1);
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it('shows slots, invited candidate info, and Đổi lịch phỏng vấn button when schedule is active', () => {
    const scheduledRound: InterviewRound = {
      id: 9,
      applicationId: 8,
      roundNo: 2,
      name: 'Vòng 2: PM',
      interviewerEmail: 'pm@indochina.test',
      scheduledAt: '2099-05-02T09:00:00Z',
      result: 'PENDING',
      score: null,
      note: null,
      slots: [
        {
          id: 1,
          roundId: 9,
          startAt: '2099-05-02T09:00:00Z',
          endAt: '2099-05-02T10:00:00Z',
          status: 'PICKED',
        },
        {
          id: 2,
          roundId: 9,
          startAt: '2099-05-03T09:00:00Z',
          endAt: '2099-05-03T10:00:00Z',
          status: 'CANCELLED',
        },
      ],
      activeSchedule: {
        id: 20,
        roundId: 9,
        slotId: 1,
        meetUrl: 'https://meet.rikkei.edu.vn/room-9',
        startAt: '2099-05-02T09:00:00Z',
        endAt: '2099-05-02T10:00:00Z',
        reminded24hAt: null,
        reminded1hAt: null,
        status: 'SCHEDULED',
        createdAt: '2026-12-03T10:00:00Z',
      },
      schedules: [],
      createdAt: '2026-12-03T08:00:00Z',
      updatedAt: '2026-12-03T10:00:00Z',
    };

    const onReschedule = vi.fn();
    render(
      <InterviewRoundsSection
        rounds={[scheduledRound]}
        applicationStatus="INTERVIEW"
        canManage
        candidateName="Lê Minh Châu"
        candidateEmail="candidate3@rikkeijobs.test"
        onAddRound={vi.fn()}
        onUpdateRound={vi.fn()}
        onProposeSlots={vi.fn()}
        onRescheduleRound={onReschedule}
      />,
    );

    expect(screen.getByText(/Lê Minh Châu/)).toBeInTheDocument();
    expect(screen.getByText(/Đã chọn \(PICKED\)/)).toBeInTheDocument();
    expect(screen.getByText(/Đã hủy \(CANCELLED\)/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Vào phòng họp/i })).toHaveAttribute(
      'href',
      'https://meet.rikkei.edu.vn/room-9',
    );

    fireEvent.click(screen.getByRole('button', { name: /Đổi lịch phỏng vấn/i }));
    expect(onReschedule).toHaveBeenCalledWith(scheduledRound);
  });

  it('renders HR weekly calendar, switches weeks, and opens interview detail modal', async () => {
    seedUser('HR');
    const now = new Date();
    const item: HrInterviewCalendarItem = {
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
      startAt: now.toISOString(),
      endAt: new Date(now.getTime() + 3600000).toISOString(),
      meetUrl: 'https://meet.rikkei.edu.vn/room-qa-9',
      status: 'SCHEDULED',
      reminded24hAt: null,
      reminded1hAt: null,
    };

    vi.mocked(recruitmentApi.getHrCompanyInterviews).mockResolvedValue([item]);

    render(
      <MemoryRouter>
        <AuthProvider>
          <HrInterviewCalendarPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Lê Minh Châu')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Lê Minh Châu'));

    expect(await screen.findByText(/Chi tiết buổi phỏng vấn/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Vào phòng họp/i })).toHaveAttribute(
      'href',
      'https://meet.rikkei.edu.vn/room-qa-9',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    fireEvent.click(screen.getByRole('button', { name: /Tuần sau/i }));

    await waitFor(() => {
      expect(recruitmentApi.getHrCompanyInterviews).toHaveBeenCalledTimes(2);
    });
  });

  it('allows candidate to pick open slot with confirmation and handles 409 conflict reload', async () => {
    seedUser('CANDIDATE');

    const invitationOpen: CandidateInterviewInvitation = {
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
          startAt: '2099-05-05T09:00:00Z',
          endAt: '2099-05-05T10:00:00Z',
          status: 'OPEN',
        },
      ],
      activeSchedule: null,
      scheduleHistory: [],
    };

    const invitationCancelled: CandidateInterviewInvitation = {
      ...invitationOpen,
      slots: [
        {
          id: 101,
          roundId: 8,
          startAt: '2099-05-05T09:00:00Z',
          endAt: '2099-05-05T10:00:00Z',
          status: 'CANCELLED',
        },
      ],
    };

    vi.mocked(recruitmentApi.getMyInterviews)
      .mockResolvedValueOnce([invitationOpen])
      .mockResolvedValueOnce([invitationCancelled]);
    vi.mocked(recruitmentApi.pickInterviewSlot).mockRejectedValueOnce(
      new ApiError(409, 'Khung giờ này đã bị hủy.', 'SLOT_NOT_AVAILABLE'),
    );

    render(
      <MemoryRouter>
        <AuthProvider>
          <CandidateInterviewsPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    const pickButton = await screen.findByRole('button', { name: /Chọn khung giờ/i });
    fireEvent.click(pickButton);

    expect(await screen.findByText(/Xác nhận chọn khung giờ phỏng vấn/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận chốt lịch/i }));

    expect(await screen.findByText(/Khung giờ này đã bị hủy\./i)).toBeInTheDocument();
    await waitFor(() => {
      expect(recruitmentApi.getMyInterviews).toHaveBeenCalledTimes(2);
    });
  });
});
