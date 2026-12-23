import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { JobDetailPanel } from './JobDetailPanel';
import { ApiError } from '../../../shared/api/auth';
import { jobMatchApi, type JobMatchResponse } from '../../../shared/api/jobMatch';
import * as api from '../api/gapAnalysis';
import { recruitmentApi } from '../../recruitment';
import type { GapAnalysisResponse, JobDetail } from '../types';

const JOB: JobDetail = {
  id: 7,
  title: 'Kỹ sư Java Backend',
  companyName: 'Rikkeisoft',
  location: 'Hà Nội',
  salaryRange: '15 - 25 triệu',
  deadline: '2027-12-31T23:59:59+07:00',
  description: 'Phát triển hệ thống Enterprise bằng Java và Spring Boot.',
  requiredSkills: [
    {
      skillCode: 'JAVA',
      skillName: 'Lập trình Java',
      requiredLevel: 75,
      mandatory: true,
    },
    {
      skillCode: 'DOCKER',
      skillName: 'Đóng gói ứng dụng Docker',
      requiredLevel: 60,
      mandatory: false,
    },
  ],
};

const ANALYSIS: GapAnalysisResponse = {
  target: {
    type: 'JOB',
    id: 7,
    code: null,
    name: 'Kỹ sư Java Backend',
    description: 'Phát triển hệ thống Enterprise bằng Java và Spring Boot.',
  },
  readiness: 80,
  items: [
    {
      skillId: 9,
      skillCode: 'DOCKER',
      skillName: 'Đóng gói ứng dụng Docker',
      required: 60,
      current: 0,
      gap: 60,
      priority: 'MEDIUM',
    },
  ],
};

const renderPanel = () =>
  render(
    <MemoryRouter>
      <JobDetailPanel jobId={7} />
    </MemoryRouter>,
  );

const MATCH_RESPONSE: JobMatchResponse = {
  jobId: 7,
  userId: 1,
  score: 85,
  belowMinimum: false,
  met: [
    {
      skill: 'Lập trình Java',
      skillCode: 'JAVA',
      required: true,
      minScore: 75,
      candidateScore: 80,
      gap: 0,
    },
  ],
  missing: [
    {
      skill: 'Đóng gói ứng dụng Docker',
      skillCode: 'DOCKER',
      required: false,
      minScore: 60,
      candidateScore: 0,
      gap: 60,
    },
  ],
};

describe('JobDetailPanel (DT-01)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(jobMatchApi, 'getMyJobMatch').mockResolvedValue(MATCH_RESPONSE);
  });

  it('renders the JD and runs the gap analysis when clicking the action', async () => {
    vi.spyOn(api, 'fetchJobDetail').mockResolvedValue(JOB);
    const setTargetSpy = vi.spyOn(api, 'setMyTarget').mockResolvedValue(ANALYSIS.target);
    const gapSpy = vi.spyOn(api, 'fetchGapAnalysis').mockResolvedValue(ANALYSIS);

    renderPanel();

    expect(await screen.findByRole('heading', { name: 'Kỹ sư Java Backend' })).toBeInTheDocument();
    expect(screen.getByText('Rikkeisoft')).toBeInTheDocument();
    expect(screen.getByText(/Phát triển hệ thống Enterprise/i)).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'Kỹ năng yêu cầu của JD' })).getByText('Bắt buộc'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Quay lại trang ứng viên/i })).toHaveAttribute(
      'href',
      '/candidate',
    );

    fireEvent.click(screen.getByRole('button', { name: /Phân tích so với JD này/i }));

    await waitFor(() => {
      expect(setTargetSpy).toHaveBeenCalledWith({ jobId: 7 });
    });
    expect(gapSpy).toHaveBeenCalled();
    expect(await screen.findByTestId('gap-DOCKER')).toBeInTheDocument();
    const readinessEl = screen.getByTestId('jd-gap-readiness');
    expect(readinessEl).toHaveTextContent('Sẵn sàng 80%');
    expect(readinessEl).toHaveClass('rj-badge', 'rj-badge-success', 'gap-readiness');
    expect(screen.getByText('Trung bình', { selector: '.gap-priority' })).toBeInTheDocument();
  });

  it('shows a not-found error for a draft, expired or unknown JD', async () => {
    vi.spyOn(api, 'fetchJobDetail').mockRejectedValue(
      new ApiError(404, 'Không tìm thấy JD đang tuyển dụng', 'NOT_FOUND'),
    );

    renderPanel();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Không tìm thấy JD đang tuyển dụng/i,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Không thể tải chi tiết JD' }),
    ).toBeInTheDocument();
  });

  it('shows an analysis error without dropping the JD', async () => {
    vi.spyOn(api, 'fetchJobDetail').mockResolvedValue(JOB);
    vi.spyOn(api, 'setMyTarget').mockRejectedValue(
      new ApiError(404, 'Không tìm thấy JD đang tuyển dụng', 'NOT_FOUND'),
    );

    renderPanel();

    await screen.findByRole('heading', { name: 'Kỹ sư Java Backend' });
    fireEvent.click(screen.getByRole('button', { name: /Phân tích so với JD này/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Không tìm thấy JD đang tuyển dụng/i,
    );
    expect(screen.getByRole('heading', { name: 'Kỹ sư Java Backend' })).toBeInTheDocument();
  });

  it('renders an enabled "Ứng tuyển" button in .jd-actions and opens ApplyDialog on click', async () => {
    vi.spyOn(api, 'fetchJobDetail').mockResolvedValue(JOB);
    vi.spyOn(recruitmentApi, 'fetchCandidateCvs').mockResolvedValueOnce({
      availability: 'ready',
      items: [{ id: 11, title: 'CV Java Backend', isDefault: true }],
    });

    renderPanel();

    await screen.findByRole('heading', { name: 'Kỹ sư Java Backend' });
    const applyButton = screen.getByRole('button', { name: /^Ứng tuyển$/i });
    expect(applyButton).toBeEnabled();
    expect(applyButton.closest('.jd-header-card')).not.toBeNull();

    fireEvent.click(applyButton);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Nộp hồ sơ ứng tuyển');
    expect(dialog).toHaveTextContent('Kỹ sư Java Backend — Rikkeisoft');
    expect(await screen.findByText('CV Java Backend')).toBeInTheDocument();
  });

  it('disables the action as "Đã ứng tuyển" when an open application exists', async () => {
    vi.spyOn(api, 'fetchJobDetail').mockResolvedValue(JOB);
    vi.spyOn(recruitmentApi, 'listMyApplications').mockResolvedValue({
      items: [{ jobId: 7, status: 'SCREENING' }],
    } as unknown as Awaited<ReturnType<typeof recruitmentApi.listMyApplications>>);

    renderPanel();

    expect(await screen.findByRole('button', { name: 'Đã ứng tuyển' })).toBeDisabled();
  });

  it('allows applying again after the previous application was closed', async () => {
    vi.spyOn(api, 'fetchJobDetail').mockResolvedValue(JOB);
    const listSpy = vi.spyOn(recruitmentApi, 'listMyApplications').mockResolvedValue({
      items: [{ jobId: 7, status: 'WITHDRAWN' }],
    } as unknown as Awaited<ReturnType<typeof recruitmentApi.listMyApplications>>);

    renderPanel();

    await screen.findByRole('heading', { name: 'Kỹ sư Java Backend' });
    await waitFor(() => expect(listSpy).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Ứng tuyển' })).toBeEnabled();
  });

  it('renders MatchScoreCard in main column and retries cleanly without dropping JD on error', async () => {
    vi.spyOn(api, 'fetchJobDetail').mockResolvedValue(JOB);
    vi.spyOn(jobMatchApi, 'getMyJobMatch')
      .mockRejectedValueOnce(new ApiError(500, 'Tạm thời gián đoạn', 'INTERNAL_ERROR'))
      .mockResolvedValueOnce(MATCH_RESPONSE);

    renderPanel();

    expect(await screen.findByRole('heading', { name: 'Kỹ sư Java Backend' })).toBeInTheDocument();
    expect(await screen.findByText(/Tạm thời gián đoạn/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByTestId('match-score-card')).toHaveTextContent('85%');
    expect(screen.getByTestId('match-score-card').closest('.jd-aside-rail')).toBeNull();
  });
});
