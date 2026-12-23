import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HrJobWizardPage } from '../pages/HrJobWizardPage';
import type { HrJobDetail, SkillCatalogItem } from '../types/hrJob.types';

const SKILLS_CATALOG: readonly SkillCatalogItem[] = [
  { id: 1, code: 'JAVA', name: 'Java Core', group: 'Backend' },
  { id: 2, code: 'REACT', name: 'ReactJS', group: 'Frontend' },
  { id: 3, code: 'SQL', name: 'PostgreSQL', group: 'Database' },
];

function makeJobDetail(overrides: Partial<HrJobDetail> = {}): HrJobDetail {
  return {
    id: 21,
    title: 'Kỹ sư Backend Java',
    companyId: 5,
    companyName: 'Rikkei Tech',
    position: 'Backend Developer',
    level: 'JUNIOR',
    type: 'FULLTIME',
    preferredBatch: null,
    durationWeeks: null,
    quantity: 2,
    city: 'Hà Nội',
    address: 'Nam Từ Liêm',
    location: 'Hà Nội',
    workMode: 'ONSITE',
    salaryMin: 15,
    salaryMax: 25,
    salaryRange: '15 - 25 triệu',
    deadline: '2028-12-31T23:59:59+07:00',
    description: 'Phát triển hệ thống Spring Boot.',
    requirements: '1 năm kinh nghiệm Java.',
    benefits: 'Thưởng tháng 13.',
    status: 'DRAFT',
    effectiveStatus: 'DRAFT',
    expired: false,
    rejectionReason: null,
    createdBy: 10,
    createdAt: '2026-12-01T09:00:00Z',
    updatedAt: '2026-12-01T09:00:00Z',
    skills: [
      {
        id: 100,
        skillId: 1,
        skillCode: 'JAVA',
        skillName: 'Java Core',
        required: true,
        mandatory: true,
        minScore: 70,
        requiredLevel: 70,
      },
    ],
    ...overrides,
  };
}

function okJson(data: unknown, status = 200): Response {
  return {
    ok: true,
    status,
    json: () => Promise.resolve(data),
    text: () => Promise.resolve(JSON.stringify(data)),
    headers: new Headers({ 'Content-Type': 'application/json' }),
  } as Response;
}

describe('HrJobWizardPage (DN-02)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('completes 2-step INTERNSHIP creation, adjusts skill slider + required toggle, and submits', async () => {
    const createdDetail = makeJobDetail({
      id: 99,
      type: 'INTERNSHIP',
      preferredBatch: 'Batch 2026-Q3',
      durationWeeks: 12,
    });
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/v1/skills')) {
        return Promise.resolve(okJson(SKILLS_CATALOG));
      }
      if (url.endsWith('/api/v1/jobs') && init?.method === 'POST') {
        return Promise.resolve(okJson(createdDetail, 201));
      }
      if (url.endsWith('/api/v1/jobs/99/skills') && init?.method === 'PUT') {
        return Promise.resolve(okJson(createdDetail));
      }
      if (url.endsWith('/api/v1/jobs/99/submit') && init?.method === 'POST') {
        return Promise.resolve(
          okJson({ ...createdDetail, status: 'PENDING', effectiveStatus: 'PENDING' }),
        );
      }
      return Promise.resolve(okJson({}));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/hr/jobs/new']}>
        <Routes>
          <Route path="/hr/jobs/new" element={<HrJobWizardPage />} />
          <Route path="/hr/jobs" element={<div>Đích: danh sách tin</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Tạo tin tuyển dụng mới')).toBeInTheDocument();

    expect(screen.queryByLabelText(/Đợt thực tập dự kiến/)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Tiêu đề tin tuyển dụng/), {
      target: { value: 'Thực tập sinh Java' },
    });
    fireEvent.change(screen.getByLabelText(/Vị trí tuyển dụng/), {
      target: { value: 'Java Intern' },
    });
    fireEvent.change(screen.getByLabelText(/Loại hình công việc/), {
      target: { value: 'INTERNSHIP' },
    });

    const batchInput = await screen.findByLabelText(/Đợt thực tập dự kiến/);
    const weeksInput = screen.getByLabelText(/Số tuần thực tập/);
    fireEvent.change(batchInput, { target: { value: 'Batch 2026-Q3' } });
    fireEvent.change(weeksInput, { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText(/Thành phố/), { target: { value: 'Hà Nội' } });
    fireEvent.change(screen.getByLabelText(/Hạn nộp hồ sơ/), { target: { value: '2028-12-31' } });
    fireEvent.change(screen.getByLabelText(/Mô tả công việc/), {
      target: { value: 'Tham gia dự án đào tạo thực chiến cùng mentor.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Tiếp theo: Kỹ năng yêu cầu/i }));

    expect(await screen.findByLabelText('Chọn kỹ năng từ danh mục')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thêm kỹ năng/i }));

    const slider = await screen.findByRole('slider', { name: /Mức tối thiểu cho Java Core/i });
    fireEvent.change(slider, { target: { value: '80' } });
    expect(screen.getByText('80/100')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Chọn kỹ năng từ danh mục'), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Thêm kỹ năng/i }));

    const reactCheckbox = screen
      .getByText('ReactJS')
      .closest('.rj-surface-card')!
      .querySelector('input[type="checkbox"]') as HTMLInputElement;
    fireEvent.click(reactCheckbox);
    expect(reactCheckbox.checked).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Gửi duyệt/i }));

    expect(await screen.findByText('Đích: danh sách tin')).toBeInTheDocument();

    const createCall = fetchMock.mock.calls.find(
      ([u, opts]) => String(u).endsWith('/api/v1/jobs') && (opts as RequestInit)?.method === 'POST',
    );
    expect(createCall).toBeDefined();
    const sentJob = JSON.parse(String((createCall![1] as RequestInit).body));
    expect(sentJob).toMatchObject({
      title: 'Thực tập sinh Java',
      type: 'INTERNSHIP',
      preferredBatch: 'Batch 2026-Q3',
      durationWeeks: 12,
      deadline: '2028-12-31T23:59:59+07:00',
    });

    const skillsCall = fetchMock.mock.calls.find(
      ([u, opts]) =>
        String(u).endsWith('/api/v1/jobs/99/skills') && (opts as RequestInit)?.method === 'PUT',
    );
    expect(skillsCall).toBeDefined();
    const sentSkills = JSON.parse(String((skillsCall![1] as RequestInit).body));
    expect(sentSkills).toEqual([
      { skillId: 1, required: true, minScore: 80 },
      { skillId: 2, required: false, minScore: 60 },
    ]);
  });

  it('validates 0 required skills, past deadline, and salaryMin > salaryMax before calling APIs', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/api/v1/skills')) {
        return Promise.resolve(okJson(SKILLS_CATALOG));
      }
      return Promise.resolve(okJson({}));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/hr/jobs/new']}>
        <Routes>
          <Route path="/hr/jobs/new" element={<HrJobWizardPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Tạo tin tuyển dụng mới')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Tiêu đề tin tuyển dụng/), {
      target: { value: 'Backend Developer' },
    });
    fireEvent.change(screen.getByLabelText(/Vị trí tuyển dụng/), {
      target: { value: 'Backend' },
    });
    fireEvent.change(screen.getByLabelText(/Thành phố/), { target: { value: 'Đà Nẵng' } });
    fireEvent.change(screen.getByLabelText(/Lương tối thiểu/), { target: { value: '30' } });
    fireEvent.change(screen.getByLabelText(/Lương tối đa/), { target: { value: '20' } });
    fireEvent.change(screen.getByLabelText(/Hạn nộp hồ sơ/), { target: { value: '2020-01-01' } });
    fireEvent.change(screen.getByLabelText(/Mô tả công việc/), {
      target: { value: 'Mô tả hợp lệ.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Gửi duyệt/i }));

    expect(
      await screen.findByText('Mức lương tối thiểu không được lớn hơn mức lương tối đa.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Hạn nộp hồ sơ phải từ hôm nay trở đi.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Fix salary & deadline, then test 0 required skills error
    fireEvent.change(screen.getByLabelText(/Lương tối thiểu/), { target: { value: '15' } });
    fireEvent.change(screen.getByLabelText(/Hạn nộp hồ sơ/), { target: { value: '2028-12-31' } });

    fireEvent.click(screen.getByRole('button', { name: /Gửi duyệt/i }));
    const alerts = await screen.findAllByText(
      'Cần ít nhất 1 kỹ năng bắt buộc trước khi gửi duyệt.',
    );
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('displays REJECTED reason and locks PENDING JD in read-only mode', async () => {
    const rejectedDetail = makeJobDetail({
      id: 21,
      status: 'REJECTED',
      effectiveStatus: 'REJECTED',
      rejectionReason: 'Thiếu yêu cầu kinh nghiệm thực tế',
    });

    const pendingDetail = makeJobDetail({
      id: 22,
      status: 'PENDING',
      effectiveStatus: 'PENDING',
    });

    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/api/v1/skills')) {
        return Promise.resolve(okJson(SKILLS_CATALOG));
      }
      if (url.endsWith('/api/v1/jobs/21')) {
        return Promise.resolve(okJson(rejectedDetail));
      }
      if (url.endsWith('/api/v1/jobs/22')) {
        return Promise.resolve(okJson(pendingDetail));
      }
      return Promise.resolve(okJson({}));
    }) as typeof fetch;

    const first = render(
      <MemoryRouter initialEntries={['/hr/jobs/21/edit']}>
        <Routes>
          <Route path="/hr/jobs/:jobId/edit" element={<HrJobWizardPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('JD bị trả lại: Thiếu yêu cầu kinh nghiệm thực tế'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Tiêu đề tin tuyển dụng/)).not.toBeDisabled();
    first.unmount();

    render(
      <MemoryRouter initialEntries={['/hr/jobs/22/edit']}>
        <Routes>
          <Route path="/hr/jobs/:jobId/edit" element={<HrJobWizardPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/JD đang ở trạng thái Chờ duyệt và tạm khóa chỉnh sửa/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Tiêu đề tin tuyển dụng/)).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Lưu nháp/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gửi duyệt/i })).not.toBeInTheDocument();
  });

  it('shows re-approval notice on APPROVED edit and sends a single atomic PUT /jobs/:id with skills for both Lưu nháp and Gửi duyệt', async () => {
    const approvedDetail = makeJobDetail({
      id: 30,
      status: 'APPROVED',
      effectiveStatus: 'APPROVED',
    });

    const callOrder: string[] = [];
    const putJobPayloads: Array<Record<string, unknown>> = [];
    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/v1/skills')) {
        return Promise.resolve(okJson(SKILLS_CATALOG));
      }
      if (url.endsWith('/api/v1/jobs/30') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(okJson(approvedDetail));
      }
      if (url.endsWith('/api/v1/jobs/30/skills') && init?.method === 'PUT') {
        callOrder.push('PUT_SKILLS');
        return Promise.resolve(okJson(approvedDetail));
      }
      if (url.endsWith('/api/v1/jobs/30') && init?.method === 'PUT') {
        callOrder.push('PUT_JOB');
        putJobPayloads.push(JSON.parse(String(init.body)));
        return Promise.resolve(
          okJson({ ...approvedDetail, status: 'PENDING', effectiveStatus: 'PENDING' }),
        );
      }
      if (url.endsWith('/submit')) {
        callOrder.push('POST_SUBMIT');
        return Promise.resolve(okJson(approvedDetail));
      }
      return Promise.resolve(okJson({}));
    }) as typeof fetch;

    const first = render(
      <MemoryRouter initialEntries={['/hr/jobs/30/edit']}>
        <Routes>
          <Route path="/hr/jobs/:jobId/edit" element={<HrJobWizardPage />} />
          <Route path="/hr/jobs" element={<div>Đích: danh sách tin</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(
        'Chỉnh sửa JD đã duyệt sẽ chuyển trạng thái về Chờ duyệt sau khi lưu.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/i }));

    expect(
      await screen.findByText('Đã cập nhật JD và chuyển trạng thái về Chờ duyệt.'),
    ).toBeInTheDocument();
    expect(callOrder).toEqual(['PUT_JOB']);
    expect(putJobPayloads[0].skills).toEqual([{ skillId: 1, required: true, minScore: 70 }]);
    expect(screen.getByLabelText(/Tiêu đề tin tuyển dụng/)).toBeDisabled();
    first.unmount();

    callOrder.length = 0;
    putJobPayloads.length = 0;

    render(
      <MemoryRouter initialEntries={['/hr/jobs/30/edit']}>
        <Routes>
          <Route path="/hr/jobs/:jobId/edit" element={<HrJobWizardPage />} />
          <Route path="/hr/jobs" element={<div>Đích: danh sách tin</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(
        'Chỉnh sửa JD đã duyệt sẽ chuyển trạng thái về Chờ duyệt sau khi lưu.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Lưu & gửi duyệt lại/i }));

    expect(await screen.findByText('Đích: danh sách tin')).toBeInTheDocument();
    await waitFor(() => {
      expect(callOrder).toEqual(['PUT_JOB']);
    });
    expect(putJobPayloads[0].skills).toEqual([{ skillId: 1, required: true, minScore: 70 }]);
  });

  it('treats EXPIRED JD (raw status APPROVED) as atomic APPROVED edit with re-approval banner and 1 PUT /jobs/:id call', async () => {
    const expiredDetail = makeJobDetail({
      id: 12,
      status: 'APPROVED',
      effectiveStatus: 'EXPIRED',
      expired: true,
      deadline: '2025-01-01T23:59:59+07:00',
    });

    const callOrder: string[] = [];
    const putPayloads: Array<Record<string, unknown>> = [];
    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/v1/skills')) {
        return Promise.resolve(okJson(SKILLS_CATALOG));
      }
      if (url.endsWith('/api/v1/jobs/12') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(okJson(expiredDetail));
      }
      if (url.endsWith('/api/v1/jobs/12/skills') && init?.method === 'PUT') {
        callOrder.push('PUT_SKILLS');
        return Promise.resolve(okJson(expiredDetail));
      }
      if (url.endsWith('/api/v1/jobs/12') && init?.method === 'PUT') {
        callOrder.push('PUT_JOB');
        putPayloads.push(JSON.parse(String(init.body)));
        return Promise.resolve(
          okJson({
            ...expiredDetail,
            status: 'PENDING',
            effectiveStatus: 'PENDING',
            expired: false,
          }),
        );
      }
      return Promise.resolve(okJson({}));
    }) as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/hr/jobs/12/edit']}>
        <Routes>
          <Route path="/hr/jobs/:jobId/edit" element={<HrJobWizardPage />} />
          <Route path="/hr/jobs" element={<div>Đích: danh sách tin</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(
        'Chỉnh sửa JD đã duyệt sẽ chuyển trạng thái về Chờ duyệt sau khi lưu.',
      ),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Hạn nộp hồ sơ/), { target: { value: '2028-12-31' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu & gửi duyệt lại/i }));

    expect(await screen.findByText('Đích: danh sách tin')).toBeInTheDocument();
    expect(callOrder).toEqual(['PUT_JOB']);
    expect(putPayloads[0].skills).toEqual([{ skillId: 1, required: true, minScore: 70 }]);
  });

  it('uses VNĐ unit labels/placeholders and recomputes salaryRange when salaryMin/salaryMax change on existing JD edit', async () => {
    const existingDetail = makeJobDetail({
      id: 40,
      status: 'DRAFT',
      effectiveStatus: 'DRAFT',
      salaryMin: 8000000,
      salaryMax: 14000000,
      salaryRange: '8 - 14 triệu',
    });

    const putPayloads: Array<Record<string, unknown>> = [];
    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/v1/skills')) {
        return Promise.resolve(okJson(SKILLS_CATALOG));
      }
      if (url.endsWith('/api/v1/jobs/40') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(okJson(existingDetail));
      }
      if (url.endsWith('/api/v1/jobs/40') && init?.method === 'PUT') {
        putPayloads.push(JSON.parse(String(init.body)));
        return Promise.resolve(okJson(existingDetail));
      }
      if (url.endsWith('/api/v1/jobs/40/skills') && init?.method === 'PUT') {
        return Promise.resolve(okJson(existingDetail));
      }
      return Promise.resolve(okJson({}));
    }) as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/hr/jobs/40/edit']}>
        <Routes>
          <Route path="/hr/jobs/:jobId/edit" element={<HrJobWizardPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const salaryMinInput = await screen.findByLabelText('Lương tối thiểu (VNĐ)');
    const salaryMaxInput = screen.getByLabelText('Lương tối đa (VNĐ)');
    expect(salaryMinInput).toHaveAttribute('placeholder', 'VD: 15000000');
    expect(salaryMaxInput).toHaveAttribute('placeholder', 'VD: 25000000');

    fireEvent.change(salaryMinInput, { target: { value: '18000000' } });
    fireEvent.change(salaryMaxInput, { target: { value: '28000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/i }));

    expect(await screen.findByText('Đã lưu tin tuyển dụng thành công.')).toBeInTheDocument();
    expect(putPayloads[0]).toMatchObject({
      salaryMin: 18000000,
      salaryMax: 28000000,
      salaryRange: '18 - 28 triệu',
    });
  });

  it('keeps step 1 and marks the missing fields when skipping ahead', async () => {
    globalThis.fetch = vi.fn(() => Promise.resolve(new Response('[]'))) as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/hr/jobs/new']}>
        <Routes>
          <Route path="/hr/jobs/new" element={<HrJobWizardPage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Tiếp theo: Kỹ năng yêu cầu/i }));

    expect(screen.getByText('Vui lòng nhập tiêu đề tin tuyển dụng.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Chọn kỹ năng từ danh mục')).not.toBeInTheDocument();
  });
});
