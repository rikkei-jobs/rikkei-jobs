import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { DragEndEvent } from '@dnd-kit/core';
import React from 'react';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import { ApiError } from '../../../shared/api/auth';
import { recruitmentApi } from '../api/recruitmentApi';
import { RecruitmentBoardPage } from '../pages/RecruitmentBoardPage';
import { applyOptimisticMove } from '../utils/kanbanUtils';
import type {
  ApplicationProcessDetailResponse,
  CompanySummaryOption,
  HrJobSummaryResponse,
  JobBoardData,
  PageResponse,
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
  const hrJobs: readonly HrJobSummaryResponse[] = [
    {
      id: 2,
      companyId: 2,
      companyName: 'FPT Software',
      title: 'Fresher Java Developer',
      status: 'APPROVED',
      expired: false,
      deadline: '2027-12-31T23:59:59Z',
      createdAt: '2026-11-01T08:00:00Z',
      updatedAt: '2026-11-01T08:00:00Z',
    },
  ];

  const hrJobsPage: PageResponse<HrJobSummaryResponse> = {
    items: hrJobs,
    page: 1,
    size: 100,
    totalItems: 1,
    totalPages: 1,
  };

  const sampleDetail: ApplicationProcessDetailResponse = {
    id: 4,
    jobId: 2,
    jobTitle: 'Fresher Java Developer',
    companyId: 2,
    companyName: 'FPT Software',
    candidateUserId: 1,
    candidateName: 'Nguyễn Văn An',
    candidateEmail: 'candidate1@rikkeijobs.test',
    cvId: 101,
    cvSnapshotUrl: '/api/v1/applications/4/cv-snapshot',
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
    vi.restoreAllMocks();
    localStorage.clear();
    capturedOnDragEnd = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders 6 columns, filters by name/score, rolls back SUBMITTED->OFFER on 409 with note payload, downloads CV via Blob, and guards nested modal Escape', async () => {
    vi.spyOn(recruitmentApi, 'listHrJobs').mockResolvedValue(hrJobsPage);
    vi.spyOn(recruitmentApi, 'getJobBoard').mockResolvedValue(buildSampleBoard(false));
    vi.spyOn(recruitmentApi, 'getApplicationProcessDetail').mockResolvedValue(sampleDetail);
    const downloadSpy = vi
      .spyOn(recruitmentApi, 'downloadApplicationProcessCvSnapshot')
      .mockResolvedValue({
        blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
        filename: 'cv-an.pdf',
        contentType: 'application/pdf',
      });
    const transitionSpy = vi
      .spyOn(recruitmentApi, 'transitionApplicationStatus')
      .mockRejectedValueOnce(
        new ApiError(
          409,
          'Không thể chuyển trực tiếp từ SUBMITTED sang OFFER.',
          'INVALID_TRANSITION',
        ),
      );

    const createObjectUrlSpy = vi.fn().mockReturnValue('blob:http://localhost/cv-4');
    const revokeObjectUrlSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectUrlSpy,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectUrlSpy,
    });
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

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
    fireEvent.click(screen.getByRole('combobox', { name: /Lọc điểm matching/i }));
    fireEvent.click(screen.getByRole('option', { name: /Từ 85% trở lên/i }));
    expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.queryByText('Lê Minh Châu')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('combobox', { name: /Lọc điểm matching/i }));
    fireEvent.click(screen.getByRole('option', { name: /Tất cả điểm/i }));
    fireEvent.change(screen.getByLabelText(/Tìm theo tên/i), { target: { value: 'Châu' } });
    expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument();
    expect(screen.getByText('Lê Minh Châu')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Tìm theo tên/i), { target: { value: '' } });

    // Drag SUBMITTED -> OFFER sends { toStatus, note }, receives 409, and rolls back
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

    expect(transitionSpy).toHaveBeenCalledWith(4, {
      toStatus: 'OFFER',
      note: 'Chuyển trạng thái từ bảng Kanban',
    });
    expect(
      await screen.findByText(/Không thể chuyển trực tiếp từ SUBMITTED sang OFFER\./i),
    ).toBeInTheDocument();
    expect(screen.getByTestId('kanban-count-SUBMITTED')).toHaveTextContent('1');
    expect(screen.getByTestId('kanban-count-OFFER')).toHaveTextContent('0');

    // Click card opens right Drawer showing details, rounds & Offer sections
    const viewButtons = screen.getAllByRole('button', { name: /Chi tiết/i });
    fireEvent.click(viewButtons[0]);

    const drawerDialog = await screen.findByRole('dialog');
    expect(drawerDialog).toBeInTheDocument();
    expect(await screen.findByText(/Offer & Xác nhận nhận việc/i)).toBeInTheDocument();

    // Authenticated CV PDF download uses Blob endpoint
    fireEvent.click(within(drawerDialog).getByRole('button', { name: /Xem CV PDF/i }));
    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledWith(4);
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:http://localhost/cv-4');
    });

    // Opening child StatusTransitionModal and pressing Escape closes ONLY child modal, not Drawer
    fireEvent.click(within(drawerDialog).getByRole('button', { name: /Chuyển trạng thái/i }));
    await waitFor(() => {
      expect(screen.getAllByRole('dialog')).toHaveLength(2);
    });

    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    await waitFor(() => {
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
    });

    // Second Escape closes the Drawer itself
    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('opens on a JD that still receives applications instead of a newer expired one', async () => {
    vi.spyOn(recruitmentApi, 'listHrJobs').mockResolvedValue({
      ...hrJobsPage,
      items: [{ ...hrJobs[0], id: 12, expired: true }, hrJobs[0]],
      totalItems: 2,
    });
    const boardSpy = vi
      .spyOn(recruitmentApi, 'getJobBoard')
      .mockResolvedValue(buildSampleBoard(false));

    render(
      <MemoryRouter>
        <AuthProvider initialToken="fake-token" initialUser={makeUser('HR')}>
          <RecruitmentBoardPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => expect(boardSpy).toHaveBeenCalled());
    expect(boardSpy.mock.calls[0][0]).toBe(2);
  });

  it('prevents concurrent duplicate drag transitions while an API call is in flight', async () => {
    let resolveTransition: ((val: ApplicationProcessDetailResponse) => void) | undefined;
    vi.spyOn(recruitmentApi, 'listHrJobs').mockResolvedValue(hrJobsPage);
    vi.spyOn(recruitmentApi, 'getJobBoard').mockResolvedValue(buildSampleBoard(false));
    const transitionSpy = vi
      .spyOn(recruitmentApi, 'transitionApplicationStatus')
      .mockImplementation(
        () =>
          new Promise<ApplicationProcessDetailResponse>((resolve) => {
            resolveTransition = resolve;
          }),
      );

    render(
      <MemoryRouter>
        <AuthProvider initialToken="fake-token" initialUser={makeUser('HR')}>
          <RecruitmentBoardPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();

    const dragEvent: DragEndEvent = {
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
    };

    act(() => {
      capturedOnDragEnd?.(dragEvent);
      capturedOnDragEnd?.(dragEvent);
    });

    expect(transitionSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveTransition?.({ ...sampleDetail, status: 'SCREENING' });
    });
  });

  it('supports STAFF company -> JD cascade and enforces read-only mode', async () => {
    const companies: readonly CompanySummaryOption[] = [
      { id: 2, name: 'FPT Software', taxCode: '0101234567', status: 'ACTIVE' },
    ];
    const getStaffCompaniesSpy = vi
      .spyOn(recruitmentApi, 'getStaffCompanies')
      .mockResolvedValue(companies);
    const getStaffCompanyJobsSpy = vi
      .spyOn(recruitmentApi, 'getStaffCompanyJobs')
      .mockResolvedValue(hrJobs);
    const getJobBoardSpy = vi
      .spyOn(recruitmentApi, 'getJobBoard')
      .mockResolvedValue(buildSampleBoard(true));
    const transitionSpy = vi.spyOn(recruitmentApi, 'transitionApplicationStatus');

    render(
      <MemoryRouter>
        <AuthProvider initialToken="fake-token" initialUser={makeUser('STAFF')}>
          <RecruitmentBoardPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByLabelText(/Chọn doanh nghiệp/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(getStaffCompaniesSpy).toHaveBeenCalledTimes(1);
      expect(getStaffCompanyJobsSpy).toHaveBeenCalledWith(2, expect.any(AbortSignal));
      expect(getJobBoardSpy).toHaveBeenCalledWith(2, expect.any(AbortSignal));
    });

    expect(
      await screen.findByText(/Chế độ chỉ đọc \(STAFF không thể kéo thả/i),
    ).toBeInTheDocument();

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
    expect(transitionSpy).not.toHaveBeenCalled();
  });

  it('restores focus inside BoardApplicationDrawer when ProposeSlotsModal closes (never leaves focus on document.body)', async () => {
    const interviewDetail: ApplicationProcessDetailResponse = {
      ...sampleDetail,
      status: 'INTERVIEW',
      allowedTransitions: ['OFFER', 'REJECTED'],
      rounds: [
        {
          id: 55,
          applicationId: 4,
          roundNo: 1,
          name: 'Phỏng vấn kỹ thuật',
          scheduledAt: null,
          interviewerEmail: 'tech@rikkeijobs.test',
          result: 'PENDING',
          score: null,
          note: null,
          version: 1,
          createdAt: '2026-12-03T08:00:00Z',
          updatedAt: '2026-12-03T08:00:00Z',
          slots: [],
          activeSchedule: null,
        },
      ],
    };

    vi.spyOn(recruitmentApi, 'listHrJobs').mockResolvedValue(hrJobsPage);
    vi.spyOn(recruitmentApi, 'getJobBoard').mockResolvedValue(buildSampleBoard(false));
    vi.spyOn(recruitmentApi, 'getApplicationProcessDetail').mockResolvedValue(interviewDetail);

    render(
      <MemoryRouter>
        <AuthProvider initialToken="fake-token" initialUser={makeUser('HR')}>
          <RecruitmentBoardPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /Chi tiết/i })[0]);

    const drawerDialog = await screen.findByRole('dialog');
    const proposeBtn = await within(drawerDialog).findByRole('button', { name: /Đề xuất lịch/i });
    proposeBtn.focus();
    fireEvent.click(proposeBtn);

    await waitFor(() => {
      expect(screen.getAllByRole('dialog')).toHaveLength(2);
    });

    // Closing child ProposeSlotsModal via Escape restores focus inside drawer (not document.body)
    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    await waitFor(() => {
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
    });
    expect(document.activeElement).not.toBe(document.body);
    expect(drawerDialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(proposeBtn);

    // Re-open ProposeSlotsModal and close via cancel button -> focus still stays inside drawer
    proposeBtn.focus();
    fireEvent.click(proposeBtn);
    await waitFor(() => {
      expect(screen.getAllByRole('dialog')).toHaveLength(2);
    });

    const childDialog = screen.getAllByRole('dialog').find((dialogEl) => dialogEl !== drawerDialog);
    expect(childDialog).toBeDefined();
    fireEvent.click(within(childDialog!).getByRole('button', { name: /Hủy/i }));

    await waitFor(() => {
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
    });
    expect(document.activeElement).not.toBe(document.body);
    expect(drawerDialog.contains(document.activeElement)).toBe(true);
  });

  it('ignores stale getJobBoard response when HR switches JD quickly while board request is pending', async () => {
    const twoJobs: readonly HrJobSummaryResponse[] = [
      hrJobs[0],
      {
        id: 9,
        companyId: 2,
        companyName: 'FPT Software',
        title: 'Senior Go Engineer',
        status: 'APPROVED',
        expired: false,
        deadline: '2027-12-31T23:59:59Z',
        createdAt: '2026-11-05T08:00:00Z',
        updatedAt: '2026-11-05T08:00:00Z',
      },
    ];
    let resolveStaleBoard: ((val: JobBoardData) => void) | undefined;

    vi.spyOn(recruitmentApi, 'listHrJobs').mockResolvedValue({
      ...hrJobsPage,
      items: twoJobs,
      totalItems: 2,
    });
    vi.spyOn(recruitmentApi, 'getJobBoard').mockImplementation((jobId) => {
      if (jobId === 2) {
        return new Promise<JobBoardData>((resolve) => {
          resolveStaleBoard = resolve;
        });
      }
      return Promise.resolve({
        jobId: 9,
        jobTitle: 'Senior Go Engineer',
        companyId: 2,
        companyName: 'FPT Software',
        readOnly: false,
        columns: [
          {
            status: 'SUBMITTED',
            count: 1,
            items: [
              {
                applicationId: 99,
                candidateUserId: 20,
                candidateName: 'Trần Bảo Long',
                candidateEmail: 'long.tran@rikkeijobs.test',
                matchScore: 95,
                appliedAt: '2026-12-04T08:00:00Z',
                nextInterviewAt: null,
              },
            ],
          },
          { status: 'SCREENING', count: 0, items: [] },
          { status: 'INTERVIEW', count: 0, items: [] },
          { status: 'OFFER', count: 0, items: [] },
          { status: 'HIRED', count: 0, items: [] },
          { status: 'REJECTED', count: 0, items: [] },
        ],
      });
    });

    render(
      <MemoryRouter>
        <AuthProvider initialToken="fake-token" initialUser={makeUser('HR')}>
          <RecruitmentBoardPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    const jobSelect = await screen.findByRole('combobox', { name: /Chọn tin tuyển dụng/i });
    await waitFor(() => {
      expect(resolveStaleBoard).toBeDefined();
    });

    // Switch quickly to JD #9 while JD #2 getJobBoard is still pending
    fireEvent.click(jobSelect);
    fireEvent.click(screen.getByRole('option', { name: /Senior Go Engineer/i }));
    expect(await screen.findByText('Trần Bảo Long')).toBeInTheDocument();

    // Late resolution for stale JD #2 must not overwrite JD #9 board
    await act(async () => {
      resolveStaleBoard?.(buildSampleBoard(false));
    });
    expect(screen.getByText('Trần Bảo Long')).toBeInTheDocument();
    expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument();
  });

  it('applyOptimisticMove moves card between columns cleanly', () => {
    const moved = applyOptimisticMove(buildSampleBoard(false), 4, 'SUBMITTED', 'SCREENING');
    expect(moved.columns[0].count).toBe(0);
    expect(moved.columns[1].count).toBe(1);
    expect(moved.columns[1].items[0].applicationId).toBe(4);
  });
});
