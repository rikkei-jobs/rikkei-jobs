import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { DragEndEvent } from '@dnd-kit/core';
import React from 'react';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import { ApiError } from '../../../shared/api/auth';
import * as recruitmentApi from '../api/recruitmentApi';
import { RecruitmentBoardPage } from '../pages/RecruitmentBoardPage';
import { applyOptimisticMove } from '../utils/kanbanUtils';
import type {
  ApplicationProcessDetail,
  CompanyJobOption,
  CompanySummaryOption,
  JobBoardData,
} from '../types';

let capturedOnDragEnd: ((event: DragEndEvent) => void) | undefined;

vi.mock('@dnd-kit/core', async () => {
  const actual = await vi.importActual<typeof import('@dnd-kit/core')>('@dnd-kit/core');
  return {
    ...actual,
    DndContext: ({
      children,
      onDragEnd,
    }: {
      children: React.ReactNode;
      onDragEnd?: (event: DragEndEvent) => void;
    }) => {
      capturedOnDragEnd = onDragEnd;
      return <div data-testid="mock-dnd-context">{children}</div>;
    },
  };
});

vi.mock('../api/recruitmentApi', async () => {
  const actual = await vi.importActual<typeof recruitmentApi>('../api/recruitmentApi');
  return {
    ...actual,
    getMyCompanyJobs: vi.fn(),
    getStaffCompanies: vi.fn(),
    getStaffCompanyJobs: vi.fn(),
    getJobBoard: vi.fn(),
    getApplicationDetail: vi.fn(),
    transitionApplicationStatus: vi.fn(),
  };
});

function makeUser(role: 'HR' | 'STAFF'): UserDto {
  return {
    id: role === 'HR' ? 5 : 7,
    email: role === 'HR' ? 'hr2@rikkeijobs.test' : 'staff1@rikkeijobs.test',
    fullName: role === 'HR' ? 'HR Công ty B' : 'Hoàng Thu Hà',
    role,
    companyId: role === 'HR' ? 2 : null,
    status: 'ACTIVE',
    mustChangePassword: false,
  };
}

function buildSampleBoard(readOnly: boolean): JobBoardData {
  return {
    jobId: 2,
    jobTitle: 'Fresher Java Developer',
    companyId: 2,
    companyName: 'FPT Software',
    readOnly,
    columns: [
      {
        status: 'SUBMITTED',
        count: 1,
        items: [
          {
            applicationId: 4,
            candidateUserId: 1,
            candidateName: 'Nguyễn Văn An',
            candidateEmail: 'candidate1@rikkeijobs.test',
            matchScore: 88,
            appliedAt: '2026-12-01T08:00:00Z',
            nextInterviewAt: null,
          },
        ],
      },
      { status: 'SCREENING', count: 0, items: [] },
      {
        status: 'INTERVIEW',
        count: 1,
        items: [
          {
            applicationId: 8,
            candidateUserId: 3,
            candidateName: 'Lê Minh Châu',
            candidateEmail: 'candidate3@rikkeijobs.test',
            matchScore: 79,
            appliedAt: '2026-12-02T08:00:00Z',
            nextInterviewAt: '2026-12-10T09:00:00Z',
          },
        ],
      },
      { status: 'OFFER', count: 0, items: [] },
      { status: 'HIRED', count: 0, items: [] },
      { status: 'REJECTED', count: 0, items: [] },
    ],
  };
}

describe('UT-04 Kanban Board Frontend Workflows', () => {
  const hrJobs: readonly CompanyJobOption[] = [
    {
      id: 2,
      companyId: 2,
      companyName: 'FPT Software',
      title: 'Fresher Java Developer',
      location: 'Đà Nẵng',
      salaryRange: '8 - 14 triệu',
      status: 'APPROVED',
      deadline: '2027-12-31T23:59:59Z',
    },
  ];

  const sampleDetail: ApplicationProcessDetail = {
    id: 4,
    jobId: 2,
    jobTitle: 'Fresher Java Developer',
    companyId: 2,
    companyName: 'FPT Software',
    candidateUserId: 1,
    candidateName: 'Nguyễn Văn An',
    candidateEmail: 'candidate1@rikkeijobs.test',
    cvId: 101,
    cvSnapshotUrl: 'https://storage.rikkeijobs.test/cv-an.pdf',
    coverLetter: 'Sẵn sàng phỏng vấn',
    status: 'SUBMITTED',
    matchScore: 88,
    canWithdraw: true,
    canSendOffer: false,
    allowedTransitions: ['SCREENING', 'REJECTED'],
    rounds: [],
    histories: [],
    offer: null,
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    capturedOnDragEnd = undefined;
  });

  it('renders 6 columns, filters by name/score, rolls back SUBMITTED->OFFER on 409, and opens Drawer', async () => {
    vi.mocked(recruitmentApi.getMyCompanyJobs).mockResolvedValue(hrJobs);
    vi.mocked(recruitmentApi.getJobBoard).mockResolvedValue(buildSampleBoard(false));
    vi.mocked(recruitmentApi.getApplicationDetail).mockResolvedValue(sampleDetail);
    vi.mocked(recruitmentApi.transitionApplicationStatus).mockRejectedValueOnce(
      new ApiError(
        409,
        'Không thể chuyển trực tiếp từ SUBMITTED sang OFFER.',
        'INVALID_TRANSITION',
      ),
    );

    render(
      <MemoryRouter>
        <AuthProvider initialToken="fake-token" initialUser={makeUser('HR')}>
          <RecruitmentBoardPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByTestId('kanban-count-SUBMITTED')).toHaveTextContent('1');
    expect(screen.getByTestId('kanban-count-INTERVIEW')).toHaveTextContent('1');
    expect(screen.getByTestId('kanban-col-OFFER')).toBeInTheDocument();
    expect(screen.getByTestId('kanban-col-HIRED')).toBeInTheDocument();
    expect(screen.getByTestId('kanban-col-REJECTED')).toBeInTheDocument();

    // Filter by score >= 85% hides Lê Minh Châu (79%) while keeping Nguyễn Văn An (88%)
    fireEvent.change(screen.getByLabelText(/Lọc điểm matching/i), { target: { value: '85' } });
    expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.queryByText('Lê Minh Châu')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Lọc điểm matching/i), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText(/Tìm theo tên/i), { target: { value: 'Châu' } });
    expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument();
    expect(screen.getByText('Lê Minh Châu')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Tìm theo tên/i), { target: { value: '' } });

    // Drag SUBMITTED -> OFFER triggers optimistic move, API 409 rejection, and rollback
    expect(capturedOnDragEnd).toBeDefined();
    await act(async () => {
      capturedOnDragEnd?.({
        active: {
          id: 'card-4',
          data: { current: { applicationId: 4, status: 'SUBMITTED' } },
          rect: { current: { initial: null, translated: null } },
        },
        over: {
          id: 'col-OFFER',
          data: { current: { status: 'OFFER' } },
          rect: { width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 },
          disabled: false,
        },
        delta: { x: 0, y: 0 },
        collisions: null,
        activatorEvent: new Event('pointerup'),
      });
    });

    expect(
      await screen.findByText(/Không thể chuyển trực tiếp từ SUBMITTED sang OFFER\./i),
    ).toBeInTheDocument();
    expect(screen.getByTestId('kanban-count-SUBMITTED')).toHaveTextContent('1');
    expect(screen.getByTestId('kanban-count-OFFER')).toHaveTextContent('0');

    // Click card opens right Drawer showing details, rounds & Offer sections
    const viewButtons = screen.getAllByRole('button', { name: /Chi tiết/i });
    fireEvent.click(viewButtons[0]);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(await screen.findByText(/Offer & Xác nhận nhận việc/i)).toBeInTheDocument();
  });

  it('supports STAFF company -> JD cascade and enforces read-only mode', async () => {
    const companies: readonly CompanySummaryOption[] = [
      { id: 2, name: 'FPT Software', taxCode: '0101234567', status: 'ACTIVE' },
    ];
    vi.mocked(recruitmentApi.getStaffCompanies).mockResolvedValue(companies);
    vi.mocked(recruitmentApi.getStaffCompanyJobs).mockResolvedValue(hrJobs);
    vi.mocked(recruitmentApi.getJobBoard).mockResolvedValue(buildSampleBoard(true));

    render(
      <MemoryRouter>
        <AuthProvider initialToken="fake-token" initialUser={makeUser('STAFF')}>
          <RecruitmentBoardPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByLabelText(/Chọn doanh nghiệp/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(recruitmentApi.getStaffCompanyJobs).toHaveBeenCalledWith(2, expect.any(AbortSignal));
      expect(recruitmentApi.getJobBoard).toHaveBeenCalledWith(2, expect.any(AbortSignal));
    });

    expect(await screen.findByText(/Chế độ chỉ đọc/i)).toBeInTheDocument();

    // Even if onDragEnd is invoked, STAFF readOnly prevents API transition calls
    await act(async () => {
      capturedOnDragEnd?.({
        active: {
          id: 'card-4',
          data: { current: { applicationId: 4, status: 'SUBMITTED' } },
          rect: { current: { initial: null, translated: null } },
        },
        over: {
          id: 'col-SCREENING',
          data: { current: { status: 'SCREENING' } },
          rect: { width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 },
          disabled: false,
        },
        delta: { x: 0, y: 0 },
        collisions: null,
        activatorEvent: new Event('pointerup'),
      });
    });
    expect(recruitmentApi.transitionApplicationStatus).not.toHaveBeenCalled();
  });

  it('applyOptimisticMove moves card between columns cleanly', () => {
    const moved = applyOptimisticMove(buildSampleBoard(false), 4, 'SUBMITTED', 'SCREENING');
    expect(moved.columns[0].count).toBe(0);
    expect(moved.columns[1].count).toBe(1);
    expect(moved.columns[1].items[0].applicationId).toBe(4);
  });
});
