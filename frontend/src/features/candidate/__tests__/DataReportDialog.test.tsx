import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SkillEvidence, SkillProfileItem } from '../api/skillProfile';
import { DataReportDialog } from '../components/DataReportDialog';
import { SkillItem } from '../components/SkillItem';

const EVIDENCE: SkillEvidence = {
  id: 42,
  source: 'LMS',
  title: 'Chứng chỉ Java',
  score: 80,
  recordedAt: '2026-12-01T00:00:00Z',
  verified: true,
};

const ITEM: SkillProfileItem = {
  skill: { id: 1, code: 'JAVA', name: 'Lập trình Java', group: 'PROGRAMMING' },
  verifiedScore: 80,
  selfScore: null,
  level: 'ADVANCED',
  evidences: [EVIDENCE],
};

function okJson(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(data),
    headers: new Headers({ 'Content-Type': 'application/json' }),
  } as Response;
}

describe('NT-12 candidate data report', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('shows a report button per evidence and forwards the evidence on click', async () => {
    const onReport = vi.fn();
    render(<SkillItem item={ITEM} onReportEvidence={onReport} />);

    fireEvent.click(screen.getByRole('button', { name: /Lập trình Java/ }));
    const reportButton = await screen.findByRole('button', { name: /Báo dữ liệu sai/ });
    fireEvent.click(reportButton);

    expect(onReport).toHaveBeenCalledWith(EVIDENCE);
  });

  it('submits the report and shows the success notice', async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        okJson(
          {
            id: 5,
            userId: 1,
            evidenceId: 42,
            content: 'Điểm nhập sai',
            status: 'OPEN',
            resolution: null,
            resolvedBy: null,
            resolvedAt: null,
            createdAt: '2026-12-21T00:00:00Z',
          },
          201,
        ),
      ),
    );
    globalThis.fetch = fetchMock as typeof fetch;
    const onSubmitted = vi.fn();

    render(
      <DataReportDialog evidence={EVIDENCE} onClose={vi.fn()} onSubmitted={onSubmitted} />,
    );

    fireEvent.change(screen.getByLabelText('Nội dung báo sai'), {
      target: { value: 'Điểm nhập sai, đúng là 85' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi báo cáo/ }));

    expect(await screen.findByText(/Đã gửi báo cáo/)).toBeInTheDocument();
    expect(onSubmitted).toHaveBeenCalled();
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) =>
          String(url).includes('/me/data-reports') && init?.method === 'POST',
      ),
    ).toBe(true);
  });
});
