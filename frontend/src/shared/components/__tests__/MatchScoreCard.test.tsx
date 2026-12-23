import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { JobMatchResponse } from '../../api/jobMatch';
import { MatchScoreCard } from '../MatchScoreCard';

const SAMPLE_MATCH: JobMatchResponse = {
  jobId: 1,
  userId: 1,
  score: 69,
  belowMinimum: true,
  met: [
    {
      skill: 'Git',
      skillCode: 'GIT',
      required: false,
      minScore: 50,
      candidateScore: 50,
      gap: 0,
    },
  ],
  missing: [
    {
      skill: 'Lập trình Java',
      skillCode: 'JAVA',
      required: true,
      minScore: 80,
      candidateScore: 30,
      gap: 50,
    },
    {
      skill: 'Spring Boot',
      skillCode: 'SPRING_BOOT',
      required: true,
      minScore: 80,
      candidateScore: 60,
    },
  ],
};

describe('MatchScoreCard (DN-06)', () => {
  it('renders loading skeleton state', () => {
    render(<MatchScoreCard match={null} loading />);
    expect(screen.getByRole('status', { name: 'Đang tính điểm phù hợp...' })).toBeInTheDocument();
  });

  it('renders error state with retry callback', () => {
    const onRetry = vi.fn();
    render(<MatchScoreCard match={null} error="Không thể tải điểm phù hợp" onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Không thể tải điểm phù hợp');
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders circular % ring, belowMinimum warning banner, green met skills, and red missing deficit chips', () => {
    render(<MatchScoreCard match={SAMPLE_MATCH} headingLevel={2} />);

    expect(
      screen.getByRole('heading', { level: 2, name: 'Phân tích khớp kỹ năng JD (70/30)' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Điểm phù hợp 69%' })).toBeInTheDocument();
    expect(screen.getByText('69%')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Có kỹ năng bắt buộc dưới 50% mức tối thiểu của JD.',
    );

    expect(screen.getByText('Kỹ năng đạt yêu cầu (1)')).toBeInTheDocument();
    expect(screen.getByText('Git')).toBeInTheDocument();
    expect(screen.getByText('Ưu tiên')).toBeInTheDocument();
    expect(screen.getByText('50/50 điểm')).toBeInTheDocument();

    expect(screen.getByText('Kỹ năng còn thiếu (2)')).toBeInTheDocument();
    expect(screen.getByText('Lập trình Java')).toBeInTheDocument();
    expect(screen.getByText('Thiếu 50 điểm (30/80)')).toBeInTheDocument();
    expect(screen.getByText('Thiếu 20 điểm (60/80)')).toBeInTheDocument();
  });

  it('renders empty-skills notice when JD has no required or preferred skills', () => {
    render(
      <MatchScoreCard
        match={{
          score: 0,
          belowMinimum: false,
          met: [],
          missing: [],
        }}
        headingLevel={3}
      />,
    );

    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('JD này chưa cấu hình kỹ năng yêu cầu.');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
