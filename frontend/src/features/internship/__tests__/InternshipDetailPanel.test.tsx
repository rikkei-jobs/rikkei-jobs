import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { resetAuthSessionState, setAuthToken } from '../../../shared/api/httpClient';
import { InternshipDetailPanel } from '../components/InternshipDetailPanel';
import type { InternshipDetail } from '../types';

const jsonOk = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

const jsonError = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const SAMPLE_DETAIL: InternshipDetail = {
  id: 10,
  userId: 5,
  batchId: 'IOC-JB-2026-09',
  batchName: 'Thực tập Java Backend Tháng 09/2026',
  topicName: 'Cổng tuyển dụng nội bộ',
  groupName: 'Nhóm Java 01',
  mentorEmail: 'mentor@rikkeijobs.test',
  startDate: '2026-09-01',
  endDate: '2026-11-30',
  finalScore: null,
  averageAcceptedScore: 8.75,
  acceptedTaskCount: 2,
  inProgress: true,
  syncedAt: '2026-10-15T09:00:00Z',
  weeklyAcceptedTasks: [{ weekStart: '2026-10-05', weekLabel: '05/10', acceptedCount: 2 }],
  tasks: [
    {
      id: 101,
      title: 'Thiết kế REST API',
      acceptedScore: 9.0,
      acceptedAt: '2026-10-06T10:00:00Z',
    },
    {
      id: 102,
      title: 'Viết Unit Test Controller',
      acceptedScore: 8.5,
      acceptedAt: '2026-10-08T14:00:00Z',
    },
  ],
  mentorComments: [
    {
      evaluationId: 77,
      mentorId: 3,
      mentorName: 'Nguyễn Mentor',
      batchId: 'IOC-JB-2026-09',
      overallComment: 'Nắm vững Spring Boot, code rõ ràng.',
      submittedAt: '2026-10-12T11:00:00Z',
    },
  ],
};

describe('InternshipDetailPanel (TT-03)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetAuthSessionState();
    setAuthToken('jwt-token');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('shows loading skeleton, recovers via retry on error, and renders full TT-03 detail', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonError(503, { code: 'SERVICE_UNAVAILABLE', message: 'Syncing' }))
      .mockResolvedValueOnce(jsonOk(SAMPLE_DETAIL));
    globalThis.fetch = fetchMock;

    const onClose = vi.fn();
    render(<InternshipDetailPanel userId={5} internshipId={10} onClose={onClose} />);

    expect(screen.getByLabelText('Đang tải chi tiết đợt thực tập...')).toBeInTheDocument();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Lỗi:/);

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    expect(
      await screen.findByRole('heading', { level: 3, name: 'Thực tập Java Backend Tháng 09/2026' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Đã xác thực từ lms-pm')).toBeInTheDocument();
    expect(screen.getAllByText('Đang thực tập').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('8.75/10')).toBeInTheDocument();

    const table = screen.getByRole('table');
    const headers = within(table).getAllByRole('columnheader');
    expect(headers).toHaveLength(3);
    headers.forEach((header) => expect(header).toHaveAttribute('scope', 'col'));

    expect(screen.getByText('Thiết kế REST API')).toBeInTheDocument();
    expect(screen.getByText('9.0/10')).toBeInTheDocument();
    expect(screen.getByText('Viết Unit Test Controller')).toBeInTheDocument();
    expect(screen.getByText('Nắm vững Spring Boot, code rõ ràng.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Số task nghiệm thu theo tuần/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đóng chi tiết đợt thực tập' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders numeric finalScore and calm empty fallbacks when tasks and mentorComments are empty', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      jsonOk({
        ...SAMPLE_DETAIL,
        finalScore: 9.25,
        averageAcceptedScore: null,
        acceptedTaskCount: 0,
        inProgress: false,
        weeklyAcceptedTasks: [],
        tasks: [],
        mentorComments: [],
      }),
    );

    render(<InternshipDetailPanel userId={5} internshipId={10} onClose={vi.fn()} />);

    expect(await screen.findByText('9.25/10')).toBeInTheDocument();
    expect(screen.getByText('Chưa có task được nghiệm thu')).toBeInTheDocument();
    expect(screen.getByText('Chưa có nhận xét mentor được gửi.')).toBeInTheDocument();
  });

  it('aborts pending detail fetch on unmount', async () => {
    let capturedSignal: AbortSignal | undefined;
    globalThis.fetch = vi.fn((_url, init?: RequestInit) => {
      capturedSignal = init?.signal as AbortSignal | undefined;
      return new Promise<Response>(() => {});
    });

    const { unmount } = render(
      <InternshipDetailPanel userId={5} internshipId={10} onClose={vi.fn()} />,
    );

    await waitFor(() => expect(capturedSignal).toBeDefined());
    expect(capturedSignal?.aborted).toBe(false);
    unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });
});
