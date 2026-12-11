import { createRef } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { CandidateSkillComparison } from '../components/CandidateSkillComparison';
import type { SkillComparisonItem } from '../types/skillComparison';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';

const okResponse = (body: unknown): Response =>
  ({ ok: true, status: 200, json: () => Promise.resolve(body) }) as unknown as Response;

const errorResponse = (status: number, message: string, code = 'ERROR'): Response =>
  ({
    ok: false,
    status,
    statusText: message,
    json: () => Promise.resolve({ code, message }),
  }) as unknown as Response;

const SAMPLE_COMPARISON: SkillComparisonItem[] = [
  {
    skillId: 1,
    skillCode: 'JAVA',
    skill: 'Lập trình Java',
    measured: 65,
    self: 85,
    gap: 20,
    flag: 'OVER',
  },
  {
    skillId: 2,
    skillCode: 'TEAMWORK',
    skill: 'Làm việc nhóm',
    measured: 80,
    self: 55,
    gap: -25,
    flag: 'UNDER',
  },
  {
    skillId: 3,
    skillCode: 'GIT',
    skill: 'Quản lý mã nguồn Git',
    measured: 80,
    self: 95,
    gap: 15,
    flag: 'MATCH',
  },
  {
    skillId: 4,
    skillCode: 'SPRING_BOOT',
    skill: 'Spring Boot',
    measured: null,
    self: 70,
    gap: null,
    flag: null,
  },
  {
    skillId: 5,
    skillCode: 'HTML_CSS',
    skill: 'HTML & CSS',
    measured: 90,
    self: null,
    gap: null,
    flag: null,
  },
] as SkillComparisonItem[];

describe('CandidateSkillComparison', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('keeps headingRef mounted across loading, error, empty, and ready states', async () => {
    let resolvePending!: (res: Response) => void;
    globalThis.fetch = vi.fn().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolvePending = resolve;
        }),
    );

    const headingRef = createRef<HTMLHeadingElement>();
    render(
      <CandidateSkillComparison
        refreshKey={0}
        onGoToSelfAssessment={vi.fn()}
        headingRef={headingRef}
        headingLevel={3}
      />,
    );

    expect(headingRef.current).toBeInstanceOf(HTMLHeadingElement);
    expect(headingRef.current).toHaveAttribute('tabindex', '-1');
    expect(headingRef.current).toHaveTextContent('So sánh kết quả đo và tự đánh giá');
    expect(screen.getByRole('status', { name: /Đang tải dữ liệu so sánh/i })).toHaveAttribute(
      'aria-busy',
      'true',
    );

    await act(async () => {
      resolvePending(okResponse([]));
    });

    expect(headingRef.current).toBeInstanceOf(HTMLHeadingElement);
    expect(screen.getByText('Chưa có dữ liệu so sánh')).toBeInTheDocument();
  });

  it('maps 403 and network errors and supports retry', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(403, 'Forbidden', 'FORBIDDEN'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(okResponse(SAMPLE_COMPARISON));

    render(
      <CandidateSkillComparison refreshKey={0} onGoToSelfAssessment={vi.fn()} headingLevel={3} />,
    );

    const alert1 = await screen.findByRole('alert');
    expect(alert1).toHaveTextContent('Bạn không có quyền truy cập tính năng này.');

    fireEvent.click(within(alert1).getByRole('button', { name: /Thử lại/i }));
    const alert2 = await screen.findByRole('alert');
    expect(alert2).toHaveTextContent('Không thể kết nối đến máy chủ. Vui lòng thử lại.');

    fireEvent.click(within(alert2).getByRole('button', { name: /Thử lại/i }));
    expect(await screen.findByText('Lập trình Java')).toBeInTheDocument();
  });

  it('renders EmptyState with CTA to switch to self-assessment tab', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(okResponse([]));
    const onGoToSelfAssessment = vi.fn();

    render(
      <CandidateSkillComparison
        refreshKey={0}
        onGoToSelfAssessment={onGoToSelfAssessment}
        headingLevel={3}
      />,
    );

    expect(await screen.findByText('Chưa có dữ liệu so sánh')).toBeInTheDocument();
    const ctaBtn = screen.getByRole('button', { name: 'Tự đánh giá' });
    fireEvent.click(ctaBtn);
    expect(onGoToSelfAssessment).toHaveBeenCalledTimes(1);
  });

  it('renders OVER, UNDER, MATCH, measured-null, and self-null with exact single labels and no duplicate text', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(okResponse(SAMPLE_COMPARISON));

    const { container } = render(
      <CandidateSkillComparison refreshKey={0} onGoToSelfAssessment={vi.fn()} headingLevel={3} />,
    );

    expect(await screen.findByText('Lập trình Java')).toBeInTheDocument();

    // Non-color-only legend
    expect(screen.getByText('Kết quả đo')).toBeInTheDocument();
    expect(screen.getByText('Tự đánh giá')).toBeInTheDocument();

    const cards = container.querySelectorAll('.sp-cmp-card');
    expect(cards).toHaveLength(5);

    // Card 0: OVER - exact single label, no duplicate "Cao hơn thực tế" badge
    expect(cards[0]).toHaveTextContent('Lập trình Java');
    expect(cards[0]).toHaveTextContent('JAVA');
    expect(cards[0]).toHaveTextContent('Tự đánh giá cao hơn thực tế');
    expect(cards[0]?.textContent?.match(/cao hơn thực tế/gi)).toHaveLength(1);
    expect(cards[0]).toHaveTextContent('Kết quả đo 65/100');
    expect(cards[0]).toHaveTextContent('Tự đánh giá 85/100');
    expect(cards[0]).toHaveTextContent('Chênh lệch +20');

    // Card 1: UNDER
    expect(cards[1]).toHaveTextContent('Tự đánh giá thấp hơn thực tế');
    expect(cards[1]?.textContent?.match(/thấp hơn thực tế/gi)).toHaveLength(1);
    expect(cards[1]).toHaveTextContent('Chênh lệch -25');

    // Card 2: MATCH
    expect(cards[2]).toHaveTextContent('Tương đối khớp');
    expect(cards[2]?.textContent?.match(/Tương đối khớp/g)).toHaveLength(1);

    // Card 3: measured === null -> NO track/bar/marker, shows "Chưa có dữ liệu đo" + self text
    expect(cards[3]).toHaveTextContent('Chưa có dữ liệu đo');
    expect(cards[3]).toHaveTextContent('Tự đánh giá 70/100');
    expect(cards[3]?.querySelector('.sp-cmp-track')).not.toBeInTheDocument();
    expect(cards[3]?.querySelector('.sp-cmp-marker')).not.toBeInTheDocument();

    // Card 4: self === null -> bar drawn, no marker, shows "Chưa có điểm tự đánh giá"
    expect(cards[4]).toHaveTextContent('Chưa có điểm tự đánh giá');
    expect(cards[4]?.querySelector('.sp-cmp-track')).toBeInTheDocument();
    expect(cards[4]?.querySelector('.sp-cmp-marker')).not.toBeInTheDocument();
  });

  it('positions marker outside overflow-hidden track inside marker-rail with exact 0%, 50%, 100% left', async () => {
    const boundaryItems: SkillComparisonItem[] = [
      {
        skillId: 10,
        skillCode: 'S0',
        skill: 'Kỹ năng 0',
        measured: 50,
        self: 0,
        gap: -50,
        flag: 'UNDER',
      },
      {
        skillId: 11,
        skillCode: 'S50',
        skill: 'Kỹ năng 50',
        measured: 50,
        self: 50,
        gap: 0,
        flag: 'MATCH',
      },
      {
        skillId: 12,
        skillCode: 'S100',
        skill: 'Kỹ năng 100',
        measured: 50,
        self: 100,
        gap: 50,
        flag: 'OVER',
      },
    ];
    globalThis.fetch = vi.fn().mockResolvedValue(okResponse(boundaryItems));

    const { container } = render(
      <CandidateSkillComparison refreshKey={0} onGoToSelfAssessment={vi.fn()} headingLevel={3} />,
    );

    expect(await screen.findByText('Kỹ năng 0')).toBeInTheDocument();
    const markers = container.querySelectorAll<HTMLElement>('.sp-cmp-marker');
    expect(markers).toHaveLength(3);
    expect(markers[0].style.left).toBe('0%');
    expect(markers[1].style.left).toBe('50%');
    expect(markers[2].style.left).toBe('100%');

    // Marker must be inside .sp-cmp-marker-rail and NOT inside .sp-cmp-track
    markers.forEach((marker) => {
      expect(marker.parentElement).toHaveClass('sp-cmp-marker-rail');
      expect(marker.closest('.sp-cmp-track')).toBeNull();
    });
  });

  it('aborts stale requests and ignores out-of-order slower responses when refreshKey changes', async () => {
    let resolveFirst!: (value: Response) => void;
    let resolveSecond!: (value: Response) => void;

    const firstData: SkillComparisonItem[] = [
      {
        skillId: 1,
        skillCode: 'OLD',
        skill: 'Dữ liệu cũ',
        measured: 40,
        self: 40,
        gap: 0,
        flag: 'MATCH',
      },
    ];
    const secondData: SkillComparisonItem[] = [
      {
        skillId: 2,
        skillCode: 'NEW',
        skill: 'Dữ liệu mới nhất',
        measured: 90,
        self: 90,
        gap: 0,
        flag: 'MATCH',
      },
    ];

    const fetchMock = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveSecond = resolve;
          }),
      );
    globalThis.fetch = fetchMock;

    const { rerender } = render(
      <CandidateSkillComparison refreshKey={0} onGoToSelfAssessment={vi.fn()} headingLevel={3} />,
    );

    rerender(
      <CandidateSkillComparison refreshKey={1} onGoToSelfAssessment={vi.fn()} headingLevel={3} />,
    );

    const firstInit = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(firstInit?.signal?.aborted).toBe(true);

    await act(async () => {
      resolveSecond(okResponse(secondData));
    });
    expect(screen.getByText('Dữ liệu mới nhất')).toBeInTheDocument();

    await act(async () => {
      resolveFirst(okResponse(firstData));
    });
    expect(screen.getByText('Dữ liệu mới nhất')).toBeInTheDocument();
    expect(screen.queryByText('Dữ liệu cũ')).not.toBeInTheDocument();
  });
});
