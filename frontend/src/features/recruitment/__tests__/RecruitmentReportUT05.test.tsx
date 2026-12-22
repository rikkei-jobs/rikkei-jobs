/* cspell:words openxmlformats officedocument spreadsheetml */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import { recruitmentApi } from '../api/recruitmentApi';
import { RecruitmentReportPage } from '../pages/RecruitmentReportPage';
import type { RecruitmentReportData } from '../types';

const makeUser = (role: UserDto['role']): UserDto => ({
  id: role === 'HR' ? 4 : 7,
  email: `${role.toLowerCase()}@rikkeijobs.test`,
  fullName: `User ${role}`,
  role,
  companyId: role === 'HR' ? 1 : null,
  status: 'ACTIVE',
  mustChangePassword: false,
});

function buildSampleReport(overrides: Partial<RecruitmentReportData> = {}): RecruitmentReportData {
  return {
    from: '2026-11-18',
    to: '2026-12-17',
    totals: {
      views: 10,
      applied: 5,
      interview: 3,
      offer: 1,
      hired: 1,
      viewToApplyRate: 50,
      applyToInterviewRate: 60,
      interviewToOfferRate: 33.33,
      offerToHiredRate: 100,
      overallConversionRate: 10,
    },
    funnel: [
      { step: 'VIEWS', label: 'Lượt xem JD', count: 10, rate: 100 },
      { step: 'APPLIED', label: 'Ứng tuyển', count: 5, rate: 50 },
      { step: 'INTERVIEW', label: 'Phỏng vấn', count: 3, rate: 60 },
      { step: 'OFFER', label: 'Offer', count: 1, rate: 33.33 },
      { step: 'HIRED', label: 'Nhận việc', count: 1, rate: 100 },
    ],
    byJob: [
      {
        jobId: 1,
        jobTitle: 'Backend Java Engineer',
        companyId: 1,
        companyName: 'Công ty Cổ phần Công nghệ Nam Phương',
        status: 'APPROVED',
        views: 10,
        applied: 5,
        interview: 3,
        offer: 1,
        hired: 1,
        viewToApplyRate: 50,
        conversionRate: 20,
      },
    ],
    byCompany: [
      {
        companyId: 1,
        companyName: 'Công ty Cổ phần Công nghệ Nam Phương',
        views: 10,
        applied: 5,
        interview: 3,
        offer: 1,
        hired: 1,
        viewToApplyRate: 50,
        conversionRate: 20,
      },
    ],
    byDay: [
      { day: '2026-12-15', views: 0, applied: 0, interview: 0, offer: 0, hired: 0 },
      { day: '2026-12-16', views: 6, applied: 3, interview: 2, offer: 0, hired: 0 },
      { day: '2026-12-17', views: 4, applied: 2, interview: 1, offer: 1, hired: 1 },
    ],
    availableJobs: [
      {
        id: 1,
        title: 'Backend Java Engineer',
        companyId: 1,
        companyName: 'Công ty Cổ phần Công nghệ Nam Phương',
      },
    ],
    availableCompanies: [
      { id: 1, name: 'Công ty Cổ phần Công nghệ Nam Phương' },
      { id: 2, name: 'Công ty Cổ phần Giải pháp Số Đông Dương' },
    ],
    availableCourses: ['K25', 'K26'],
    ...overrides,
  };
}

function renderReportPage(role: 'HR' | 'STAFF') {
  return render(
    <AuthProvider initialToken="jwt" initialUser={makeUser(role)}>
      <MemoryRouter>
        <RecruitmentReportPage />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('UT-05 RecruitmentReportPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    if (!URL.createObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', {
        writable: true,
        value: vi.fn(() => 'blob:mock-report'),
      });
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-report');
    }
    if (!URL.revokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', {
        writable: true,
        value: vi.fn(),
      });
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    }
  });

  it('renders KPI totals, funnel, daily chart, JD table, company table and exports .xlsx for STAFF', async () => {
    const getReportSpy = vi
      .spyOn(recruitmentApi, 'getRecruitmentReport')
      .mockResolvedValue(buildSampleReport());
    const exportSpy = vi.spyOn(recruitmentApi, 'exportRecruitmentReport').mockResolvedValue({
      blob: new Blob(['xlsx-bytes'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      filename: 'bao-cao-tuyen-dung-2026-11-18-den-2026-12-17.xlsx',
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    renderReportPage('STAFF');

    expect(await screen.findByText('Báo cáo tuyển dụng')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-views')).toHaveTextContent('10');
    expect(screen.getByTestId('kpi-applied')).toHaveTextContent('5');
    expect(screen.getByTestId('kpi-interview')).toHaveTextContent('3');
    expect(screen.getByTestId('kpi-offer')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-hired')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-hired')).not.toHaveTextContent('HIRED');

    const kpiRibbon = screen.getByRole('region', { name: 'Chỉ số tổng quan tuyển dụng' });
    expect(kpiRibbon).toHaveClass('rj-kpi-ribbon');
    expect(kpiRibbon.querySelectorAll('.rj-kpi-cell')).toHaveLength(5);

    const dailyChart = screen.getByTestId('recruitment-daily-chart');
    const funnelChart = screen.getByTestId('recruitment-funnel-chart');
    expect(dailyChart).toBeInTheDocument();
    expect(funnelChart).toBeInTheDocument();
    expect(dailyChart.closest('.rj-grid-8-4')).not.toBeNull();
    // Daily chart sits in the 8fr column before funnel chart in 4fr column
    expect(
      Boolean(dailyChart.compareDocumentPosition(funnelChart) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
    expect(dailyChart.innerHTML).toContain('var(--rj-color-role-mentor-text)');
    expect(dailyChart.innerHTML).not.toContain('--rj-color-info-fg');
    expect(dailyChart.innerHTML).not.toContain('--rj-color-accent-primary');

    expect(screen.getByText('Báo cáo theo tin tuyển dụng (1)')).toBeInTheDocument();
    expect(screen.getByText('Báo cáo theo doanh nghiệp (1)')).toBeInTheDocument();

    expect(screen.getByLabelText('Doanh nghiệp')).toBeInTheDocument();
    expect(screen.getByLabelText('Khóa học ứng viên')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xuất Excel' }));
    await waitFor(() => {
      expect(exportSpy).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByText('Đã tải xuống bao-cao-tuyen-dung-2026-11-18-den-2026-12-17.xlsx'),
    ).toBeInTheDocument();
    expect(getReportSpy).toHaveBeenCalledTimes(1);
  });

  it('hides company/course filters and company comparison table for HR while supporting filter validation & reset', async () => {
    const getReportSpy = vi.spyOn(recruitmentApi, 'getRecruitmentReport').mockResolvedValue(
      buildSampleReport({
        availableCourses: [],
        byJob: [],
        byCompany: [],
        totals: {
          views: 0,
          applied: 0,
          interview: 0,
          offer: 0,
          hired: 0,
          viewToApplyRate: 0,
          applyToInterviewRate: 0,
          interviewToOfferRate: 0,
          offerToHiredRate: 0,
          overallConversionRate: 0,
        },
      }),
    );

    renderReportPage('HR');

    expect(await screen.findByText('Chưa có dữ liệu theo JD trong kỳ lọc')).toBeInTheDocument();
    expect(screen.queryByLabelText('Doanh nghiệp')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Khóa học ứng viên')).not.toBeInTheDocument();
    expect(screen.queryByText(/Báo cáo theo doanh nghiệp/)).not.toBeInTheDocument();

    const fromInput = screen.getByLabelText('Từ ngày') as HTMLInputElement;
    const toInput = screen.getByLabelText('Đến ngày') as HTMLInputElement;
    fireEvent.change(fromInput, { target: { value: '2026-12-20' } });
    fireEvent.change(toInput, { target: { value: '2026-12-10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng bộ lọc' }));

    expect(
      await screen.findByText('Ngày bắt đầu không được lớn hơn ngày kết thúc.'),
    ).toBeInTheDocument();
    expect(getReportSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại bộ lọc' }));
    await waitFor(() => {
      expect(getReportSpy).toHaveBeenCalledTimes(2);
    });
  });

  it('renders error state with retry and aborts pending report fetch on unmount', async () => {
    let capturedSignal: AbortSignal | undefined;
    let shouldFail = true;

    vi.spyOn(recruitmentApi, 'getRecruitmentReport').mockImplementation((_params, signal) => {
      capturedSignal = signal;
      if (shouldFail) {
        return Promise.reject(new Error('Không thể kết nối máy chủ'));
      }
      return Promise.resolve(buildSampleReport());
    });

    const { unmount } = renderReportPage('HR');

    expect(await screen.findByText('Không thể tải báo cáo tuyển dụng')).toBeInTheDocument();
    shouldFail = false;
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    expect(await screen.findByTestId('kpi-views')).toHaveTextContent('10');
    expect(capturedSignal?.aborted).toBe(false);

    unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('deduplicates Y-axis ticks without duplicate-key warnings when maxValue <= 1 and skips penultimate X label when count = 32', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const allZeroByDay = [
      { day: '2026-12-15', views: 0, applied: 0, interview: 0, offer: 0, hired: 0 },
      { day: '2026-12-16', views: 0, applied: 0, interview: 0, offer: 0, hired: 0 },
    ];
    const maxOneByDay = [
      { day: '2026-12-15', views: 1, applied: 0, interview: 0, offer: 0, hired: 0 },
      { day: '2026-12-16', views: 0, applied: 1, interview: 0, offer: 0, hired: 0 },
    ];

    const reportSpy = vi
      .spyOn(recruitmentApi, 'getRecruitmentReport')
      .mockResolvedValueOnce(buildSampleReport({ byDay: allZeroByDay }))
      .mockResolvedValueOnce(buildSampleReport({ byDay: maxOneByDay }));

    renderReportPage('HR');

    const chartAllZero = await screen.findByTestId('recruitment-daily-chart');
    const yLabelsZero = Array.from(chartAllZero.querySelectorAll('svg text[x="4"]')).map(
      (node) => node.textContent,
    );
    expect(yLabelsZero).toEqual(['0', '1']);

    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng bộ lọc' }));
    await waitFor(() => {
      expect(reportSpy).toHaveBeenCalledTimes(2);
    });

    const chartMaxOne = screen.getByTestId('recruitment-daily-chart');
    const yLabelsOne = Array.from(chartMaxOne.querySelectorAll('svg text[x="4"]')).map(
      (node) => node.textContent,
    );
    expect(yLabelsOne).toEqual(['0', '1']);

    const thirtyTwoDays = Array.from({ length: 32 }, (_, idx) => {
      const date = new Date(Date.UTC(2026, 10, 1 + idx));
      const iso = date.toISOString().slice(0, 10);
      return { day: iso, views: idx === 0 ? 5 : 1, applied: 0, interview: 0, offer: 0, hired: 0 };
    });
    reportSpy.mockResolvedValueOnce(buildSampleReport({ byDay: thirtyTwoDays }));

    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng bộ lọc' }));
    await waitFor(() => {
      expect(reportSpy).toHaveBeenCalledTimes(3);
    });

    const chart32 = screen.getByTestId('recruitment-daily-chart');
    const xLabels = Array.from(chart32.querySelectorAll('svg text[y="232"]')).map(
      (node) => node.textContent,
    );
    expect(xLabels[0]).toBe('01/11');
    expect(xLabels[xLabels.length - 1]).toBe('02/12');
    expect(xLabels).not.toContain('01/12');

    const keyWarnings = consoleErrorSpy.mock.calls.filter((args) =>
      args.some((arg) => typeof arg === 'string' && /same key|unique "key"/i.test(arg)),
    );
    expect(keyWarnings).toHaveLength(0);
  });

  it('validates client-side date range > 366 days without calling API or clearing existing table/export button', async () => {
    const getReportSpy = vi
      .spyOn(recruitmentApi, 'getRecruitmentReport')
      .mockResolvedValue(buildSampleReport());

    renderReportPage('HR');

    expect(await screen.findByRole('cell', { name: 'Backend Java Engineer' })).toBeInTheDocument();
    const exportBtn = screen.getByRole('button', { name: 'Xuất Excel' });
    expect(exportBtn).toBeEnabled();

    const fromInput = screen.getByLabelText('Từ ngày') as HTMLInputElement;
    const toInput = screen.getByLabelText('Đến ngày') as HTMLInputElement;
    fireEvent.change(fromInput, { target: { value: '2025-01-01' } });
    fireEvent.change(toInput, { target: { value: '2026-01-02' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng bộ lọc' }));

    expect(
      await screen.findByText('Khoảng thời gian báo cáo tối đa 366 ngày.'),
    ).toBeInTheDocument();
    expect(getReportSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('cell', { name: 'Backend Java Engineer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xuất Excel' })).toBeEnabled();

    fireEvent.change(toInput, { target: { value: '2026-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng bộ lọc' }));
    await waitFor(() => {
      expect(getReportSpy).toHaveBeenCalledTimes(2);
    });
  });
});
