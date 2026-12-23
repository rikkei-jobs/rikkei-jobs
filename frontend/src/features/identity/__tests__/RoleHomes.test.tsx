import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  isInDesktopScaleQuery,
  parseCssLeafRules,
  readFrontendSrcFile,
  selectorParts,
} from '../../../shared/styles/__tests__/cssRuleParser';
import { AuthProvider } from '../context/AuthContext';
import { CandidateHomePage } from '../pages/role-homes/CandidateHomePage';
import { HrHomePage } from '../pages/role-homes/HrHomePage';
import { MentorHomePage } from '../pages/role-homes/MentorHomePage';
import { StaffHomePage } from '../pages/role-homes/StaffHomePage';
import { AdminHomePage } from '../pages/role-homes/AdminHomePage';
import { CandidateSkillsPage } from '../pages/role-homes/CandidateSkillsPage';
import { RoleHomeLayout } from '../pages/role-homes/RoleHomeLayout';
import { type UserDto } from '../types';

describe('Role Home Pages', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/profiles/me/skills')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve([]),
        } as unknown as Response);
      }
      if (String(url).includes('/api/v1/me/job-recommendations')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ items: [], total: 0 }),
        } as unknown as Response);
      }
      if (String(url).includes('/api/v1/me/target')) {
        return Promise.resolve({
          ok: false,
          status: 404,
          json: () => Promise.resolve({ code: 'NOT_FOUND', message: 'Chưa chọn mục tiêu' }),
        } as unknown as Response);
      }
      if (String(url).includes('/evaluations')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ userId: 100, evaluations: [] }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  const createUser = (role: string, fullName: string): UserDto => ({
    id: 100,
    email: `${role.toLowerCase()}@rikkei.vn`,
    fullName,
    role,
    companyId: role === 'HR' ? 42 : null,
    status: 'ACTIVE',
    mustChangePassword: false,
  });

  it('renders CandidateHomePage with real empty state, secondary account block, and route links', async () => {
    const user = createUser('CANDIDATE', 'Nguyen Candidate');
    render(
      <AuthProvider initialToken="token" initialUser={user}>
        <MemoryRouter>
          <CandidateHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: /Chào mừng, Nguyen Candidate!/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Ứng viên').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('CANDIDATE')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Chưa có điểm kỹ năng xác thực để vẽ biểu đồ/i)).toBeInTheDocument();
    });

    expect(screen.queryByText('Hồ sơ ứng tuyển')).not.toBeInTheDocument();
    expect(screen.queryByText(/hàng đầu/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Việc làm gợi ý/i })).toBeInTheDocument();
    expect(screen.getAllByText('Trợ lý AI').length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText(
        'Hỏi đáp lộ trình nghề nghiệp, góp ý CV và luyện phỏng vấn thử theo tin tuyển dụng.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mở Trợ lý AI' })).toHaveAttribute(
      'href',
      '/candidate/ai',
    );
    expect(screen.getAllByText('Hồ sơ năng lực').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Sắp ra mắt').length).toBeGreaterThanOrEqual(1);
    const skillsLinks = screen.getAllByRole('link', { name: /Xem hồ sơ năng lực/i });
    expect(skillsLinks.length).toBeGreaterThanOrEqual(1);
    expect(skillsLinks[0]).toHaveAttribute('href', '/candidate/skills');
    expect(screen.getByRole('link', { name: /Xem việc làm gợi ý/i })).toHaveAttribute(
      'href',
      '/candidate/jobs',
    );
    expect(screen.getByRole('link', { name: /Phân tích khoảng thiếu/i })).toHaveAttribute(
      'href',
      '/candidate/gap-analysis',
    );
    expect(screen.getByRole('link', { name: /Xem đánh giá/i })).toHaveAttribute(
      'href',
      '/candidate/evaluations',
    );
    const candInterviewsLink = screen
      .getAllByRole('link', { name: /Lịch phỏng vấn/i })
      .find((el) => el.classList.contains('rj-btn-secondary'));
    expect(candInterviewsLink).toBeDefined();
    expect(candInterviewsLink).toHaveAttribute('href', '/candidate/interviews');
    expect(candInterviewsLink).toHaveClass('rj-btn-secondary');
  });

  it('renders CandidateHomePage with real verified skills, job recommendations, gap analysis, and mentor evaluation', async () => {
    const user = createUser('CANDIDATE', 'Nguyễn Văn An');
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/profiles/me/skills')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve([
              {
                skill: { id: 1, code: 'JAVA', name: 'Lập trình Java', group: 'PROGRAMMING' },
                verifiedScore: 86,
                selfScore: 80,
                level: 'EXPERT',
                evidences: [],
              },
              {
                skill: { id: 2, code: 'SPRING_BOOT', name: 'Spring Boot', group: 'BACKEND' },
                verifiedScore: 82,
                selfScore: null,
                level: 'ADVANCED',
                evidences: [],
              },
            ]),
        } as unknown as Response);
      }
      if (String(url).includes('/api/v1/me/job-recommendations')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              items: [
                {
                  id: 11,
                  jobId: 11,
                  title: 'Java Backend Fresher',
                  companyName: 'Rikkeisoft',
                  location: 'Hà Nội',
                  salaryRange: '12 - 15 triệu',
                  deadline: '2026-12-31',
                  score: 88,
                  explanation: 'Phù hợp',
                  isAiGenerated: false,
                  rank: 1,
                  matchingSkills: ['JAVA', 'SPRING_BOOT'],
                  missingSkills: [],
                  requiredSkills: [],
                },
              ],
              total: 1,
            }),
        } as unknown as Response);
      }
      if (String(url).includes('/api/v1/me/target')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              type: 'POSITION',
              id: 1,
              code: 'JAVA_BACKEND_FRESHER',
              name: 'Java Backend Fresher',
              description: null,
            }),
        } as unknown as Response);
      }
      if (String(url).includes('/api/v1/me/gap-analysis')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              target: {
                type: 'POSITION',
                id: 1,
                code: 'JAVA_BACKEND_FRESHER',
                name: 'Java Backend Fresher',
                description: null,
              },
              readiness: 76,
              items: [
                {
                  skillId: 3,
                  skillCode: 'DOCKER',
                  skillName: 'Docker',
                  required: 70,
                  current: 40,
                  gap: 30,
                  priority: 'HIGH',
                },
              ],
            }),
        } as unknown as Response);
      }
      if (String(url).includes('/evaluations')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              userId: 100,
              evaluations: [
                {
                  id: 5,
                  mentor: { id: 6, name: 'Phạm Quốc Dũng' },
                  templateId: 1,
                  context: 'INTERNSHIP',
                  submittedAt: '2026-11-10T10:00:00Z',
                  overallComment: 'Nắm chắc Spring Boot và SQL.',
                  scores: [
                    { criterionId: 1, criterionDescription: 'Java Core', score: 90, comment: null },
                  ],
                },
              ],
            }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

    render(
      <AuthProvider initialToken="token" initialUser={user}>
        <MemoryRouter>
          <CandidateHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText('Java Backend Fresher').length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getByText(/Bổ sung 1 kỹ năng ưu tiên/i)).toBeInTheDocument();
    expect(screen.getByText(/Nắm chắc Spring Boot và SQL\./i)).toBeInTheDocument();
    expect(screen.getByText(/Mentor: Phạm Quốc Dũng/i)).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: /Điểm trung bình 6 nhóm kỹ năng từ dữ liệu đã xác thực của bạn/i,
      }),
    ).toBeInTheDocument();
  });

  it('renders CandidateHomePage nextAction for recommended jobs without "hàng đầu" when skills are verified and no priority gap exists', async () => {
    const user = createUser('CANDIDATE', 'Lê Minh Khoa');
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/profiles/me/skills')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve([
              {
                skill: { id: 1, code: 'JAVA', name: 'Lập trình Java', group: 'PROGRAMMING' },
                verifiedScore: 88,
                selfScore: 85,
                level: 'EXPERT',
                evidences: [],
              },
            ]),
        } as unknown as Response);
      }
      if (String(url).includes('/api/v1/me/job-recommendations')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              items: [
                {
                  id: 11,
                  jobId: 11,
                  title: 'Java Backend Engineer',
                  companyName: 'Rikkeisoft',
                  location: 'Hà Nội',
                  salaryRange: '18 - 25 triệu',
                  deadline: '2026-12-31',
                  score: 88,
                  explanation: 'Phù hợp',
                  isAiGenerated: false,
                  rank: 1,
                  matchingSkills: ['JAVA'],
                  missingSkills: [],
                  requiredSkills: [],
                },
              ],
              total: 1,
            }),
        } as unknown as Response);
      }
      if (String(url).includes('/api/v1/me/target')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              type: 'POSITION',
              id: 1,
              code: 'JAVA_BACKEND_FRESHER',
              name: 'Java Backend Fresher',
              description: null,
            }),
        } as unknown as Response);
      }
      if (String(url).includes('/api/v1/me/gap-analysis')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              target: {
                type: 'POSITION',
                id: 1,
                code: 'JAVA_BACKEND_FRESHER',
                name: 'Java Backend Fresher',
                description: null,
              },
              readiness: 100,
              items: [],
            }),
        } as unknown as Response);
      }
      if (String(url).includes('/evaluations')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ userId: 100, evaluations: [] }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

    render(
      <AuthProvider initialToken="token" initialUser={user}>
        <MemoryRouter>
          <CandidateHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Vị trí phù hợp nhất đạt mức phù hợp 88%/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/hàng đầu/i)).not.toBeInTheDocument();
  });

  it('renders HrHomePage without internal database IDs and with real company summary', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/companies/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              id: 1,
              name: 'Công ty Cổ phần Công nghệ Nam Phương',
              taxCode: '0106026495',
              industry: 'Công nghệ thông tin',
              size: '51-200',
              address: 'Hà Nội',
              city: 'Hà Nội',
              website: 'https://namphuong.example.vn',
              logoUrl: null,
              description: 'Đối tác tuyển dụng kỹ sư.',
              status: 'ACTIVE',
              version: 1,
            }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

    const user = createUser('HR', 'Tran Thi HR');
    const { container } = render(
      <AuthProvider initialToken="token" initialUser={user}>
        <MemoryRouter>
          <HrHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: /Điều phối tuyển dụng doanh nghiệp/i }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).getAllByText(/Tran Thi HR/i).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('hr@rikkei.vn')).toBeInTheDocument();
    expect(screen.queryByText(/Company ID/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/User ID/i)).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Công ty Cổ phần Công nghệ Nam Phương')).toBeInTheDocument();
    });
    expect(
      screen.getByText('Tải lên logo cho Công ty Cổ phần Công nghệ Nam Phương'),
    ).toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(main.querySelectorAll('a[href="/hr/company"]')).toHaveLength(2);
    expect(main.querySelectorAll('a[href="/hr/recruitment"]')).toHaveLength(1);
    const cmdHeader = main.querySelector('.rj-cmd-header') as HTMLElement;
    expect(cmdHeader.querySelectorAll('.rj-btn-primary')).toHaveLength(1);
    const companyNextCta = screen.getByRole('link', { name: /Mở hồ sơ công ty/i });
    expect(companyNextCta).toHaveAttribute('href', '/hr/company');
    expect(companyNextCta).toHaveClass('rj-btn-primary');
    const roadmapAside = container.querySelector('section[aria-labelledby="hr-roadmap-heading"]');
    expect(roadmapAside).not.toBeNull();
    expect(
      within(roadmapAside as HTMLElement).queryByText('Quản lý ứng viên'),
    ).not.toBeInTheDocument();
    expect(
      within(roadmapAside as HTMLElement).queryByRole('link', { name: /Mở tuyển dụng/i }),
    ).not.toBeInTheDocument();
    expect(
      within(roadmapAside as HTMLElement).getByText('Đăng tin tuyển dụng'),
    ).toBeInTheDocument();
    expect(within(roadmapAside as HTMLElement).getByText('Thực tập sinh IOC')).toBeInTheDocument();
    expect(within(roadmapAside as HTMLElement).getAllByText('Sắp ra mắt')).toHaveLength(1);
    const jdCta = within(roadmapAside as HTMLElement).getByRole('link', { name: /Quản lý JD/i });
    expect(jdCta).toHaveAttribute('href', '/hr/jobs');
    expect(jdCta).toHaveClass('rj-btn-secondary');
    const recruitmentCta = screen.getByRole('link', { name: /Mở tuyển dụng/i });
    expect(recruitmentCta).toHaveAttribute('href', '/hr/recruitment');
    expect(recruitmentCta).toHaveClass('rj-btn-secondary');
    const hrInterviewsLink = within(cmdHeader).getByRole('link', { name: /Lịch phỏng vấn/i });
    expect(hrInterviewsLink).toHaveAttribute('href', '/hr/interviews');
    expect(hrInterviewsLink).toHaveClass('rj-btn-secondary');
    const hrBoardLink = within(cmdHeader).getByRole('link', { name: /Bảng Kanban/i });
    expect(hrBoardLink).toHaveAttribute('href', '/hr/board');
    expect(hrBoardLink).toHaveClass('rj-btn-secondary');
  });

  it('shows both company logo prompt and live recruitment entry when company logo is missing', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/companies/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              id: 2,
              name: 'Công ty Cổ phần Công nghệ Phương Đông',
              taxCode: '0109998888',
              industry: 'Phần mềm',
              size: '51-200',
              address: 'Hà Nội',
              city: 'Hà Nội',
              website: 'https://phuongdong.example.vn',
              logoUrl: null,
              description: 'Đối tác tuyển dụng kỹ sư.',
              status: 'ACTIVE',
              version: 1,
            }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

    const user = createUser('HR', 'HR Missing Logo');
    const { container } = render(
      <AuthProvider initialToken="token" initialUser={user}>
        <MemoryRouter>
          <HrHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByText('Tải lên logo cho Công ty Cổ phần Công nghệ Phương Đông'),
      ).toBeInTheDocument();
    });

    const cmdHeader = container.querySelector('.rj-cmd-header') as HTMLElement;
    expect(cmdHeader).toBeInTheDocument();

    const companyLink = within(cmdHeader).getByRole('link', {
      name: /Mở hồ sơ công ty/i,
    });
    expect(companyLink).toHaveAttribute('href', '/hr/company');
    expect(companyLink).toHaveClass('rj-btn-primary');

    const recruitLink = within(cmdHeader).getByRole('link', {
      name: /Mở tuyển dụng/i,
    });
    expect(recruitLink).toHaveAttribute('href', '/hr/recruitment');
    expect(recruitLink).toHaveClass('rj-btn-secondary');
  });

  it('counts APPROVED non-expired jobs in KPI "Tin đang mở" and renders "Đang mở" badge in HrHomePage', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/companies/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              id: 1,
              name: 'Công ty Cổ phần Rikkeisoft',
              taxCode: '0106026495',
              industry: 'Công nghệ thông tin',
              size: '1000+',
              address: 'Hà Nội',
              city: 'Hà Nội',
              website: 'https://rikkeisoft.com',
              logoUrl: null,
              description: 'Đối tác tuyển dụng kỹ sư.',
              status: 'ACTIVE',
              version: 1,
            }),
        } as unknown as Response);
      }
      if (String(url).includes('/api/v1/hr/jobs')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              items: [
                {
                  id: 101,
                  title: 'Backend Java Engineer',
                  status: 'APPROVED',
                  expired: false,
                  deadline: '2027-01-15T16:59:59Z',
                  updatedAt: '2026-11-20T09:00:00Z',
                },
              ],
              page: 1,
              size: 5,
              totalItems: 1,
              totalPages: 1,
            }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

    const user = createUser('HR', 'HR Approved Job');
    render(
      <AuthProvider initialToken="token" initialUser={user}>
        <MemoryRouter>
          <HrHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Backend Java Engineer')).toBeInTheDocument();
    });

    const openJobsKpi = screen.getByText('Tin đang mở').closest('.rj-kpi-cell');
    expect(openJobsKpi).not.toBeNull();
    expect(within(openJobsKpi as HTMLElement).getByText('1')).toBeInTheDocument();
    expect(screen.getByText('Đang mở')).toBeInTheDocument();
    expect(screen.queryByText('Bản nháp')).not.toBeInTheDocument();
  });

  it('F10: renders TruncatedCellText tooltip for HrHomePage recent job title on hover and keyboard focus with Escape dismissal', async () => {
    const longJobTitle =
      'Kỹ sư Phát triển Hệ thống Backend Java Spring Boot & Microservices Doanh nghiệp (Senior / Lead)';
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/companies/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              id: 1,
              name: 'Công ty Cổ phần Rikkeisoft',
              taxCode: '0106026495',
              industry: 'Công nghệ thông tin',
              size: '1000+',
              address: 'Hà Nội',
              city: 'Hà Nội',
              website: 'https://rikkeisoft.com',
              logoUrl: null,
              description: 'Đối tác tuyển dụng kỹ sư.',
              status: 'ACTIVE',
              version: 1,
            }),
        } as unknown as Response);
      }
      if (String(url).includes('/api/v1/hr/jobs')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              items: [
                {
                  id: 101,
                  title: longJobTitle,
                  status: 'APPROVED',
                  expired: false,
                  deadline: '2027-01-15T16:59:59Z',
                  updatedAt: '2026-11-20T09:00:00Z',
                },
              ],
              page: 1,
              size: 5,
              totalItems: 1,
              totalPages: 1,
            }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

    const user = createUser('HR', 'HR Long Title');
    const { container } = render(
      <AuthProvider initialToken="token" initialUser={user}>
        <MemoryRouter>
          <HrHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const main = container.querySelector('main') as HTMLElement;
    const titleCell = await within(main).findByText(longJobTitle);
    expect(titleCell).toHaveClass('rec-cell-ellipsis', 'rec-cell-clamp-2');
    expect(titleCell).toHaveAttribute('tabindex', '0');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.focus(titleCell);
    const focusTooltip = await screen.findByRole('tooltip');
    expect(focusTooltip).toHaveTextContent(longJobTitle);
    expect(main.contains(focusTooltip)).toBe(false);
    expect(titleCell).toHaveAttribute('aria-describedby', focusTooltip.id);

    fireEvent.keyDown(titleCell, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    fireEvent.blur(titleCell);

    fireEvent.mouseEnter(titleCell);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(longJobTitle);
    fireEvent.mouseLeave(titleCell);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('renders MentorHomePage with real evaluation templates and airy layout', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/evaluation-templates')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve([
              {
                id: 1,
                name: 'Java Backend – Thực tập',
                position: 'Java Backend Fresher',
                context: 'INTERNSHIP',
                active: true,
                criteria: [
                  { id: 10, skillId: 1, description: 'Java Core', weight: 30 },
                  { id: 11, skillId: 2, description: 'Spring Boot', weight: 25 },
                  { id: 12, skillId: 3, description: 'SQL', weight: 20 },
                  { id: 13, skillId: 4, description: 'Git', weight: 10 },
                  { id: 14, skillId: 5, description: 'Teamwork', weight: 15 },
                ],
              },
              {
                id: 2,
                name: 'Đánh giá chuyên sâu',
                position: 'Backend Engineer',
                context: 'INTERVIEW',
                active: true,
                criteria: [{ id: 20, skillId: 1, description: 'Architecture', weight: 12.5 }],
              },
            ]),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

    const user = createUser('MENTOR', 'Thay Giao Mentor');
    const { container } = render(
      <AuthProvider initialToken="token" initialUser={user}>
        <MemoryRouter>
          <MentorHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(container.querySelector('.rj-dashboard')).toHaveAttribute('data-density', 'airy');
    expect(
      within(screen.getByRole('main')).getAllByText(/Thay Giao Mentor/i).length,
    ).toBeGreaterThanOrEqual(1);
    await waitFor(() => {
      expect(screen.getByText('Java Backend – Thực tập')).toBeInTheDocument();
      expect(screen.getByText(/Hiện có 2 mẫu phiếu đánh giá đang áp dụng/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Java Core (30%)')).toBeInTheDocument();
    expect(screen.getByText('Spring Boot (25%)')).toBeInTheDocument();
    expect(screen.getByText('SQL (20%)')).toBeInTheDocument();
    expect(screen.getByText('Git (10%)')).toBeInTheDocument();
    expect(screen.getByText('Teamwork (15%)')).toBeInTheDocument();
    expect(screen.getByText('Architecture (12.5%)')).toBeInTheDocument();
    expect(screen.queryByText(/3000%|2500%|2000%|1000%|1500%|1250%/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Mở danh sách cần đánh giá/i })).toHaveAttribute(
      'href',
      '/mentor/evaluations',
    );
    expect(screen.queryByText(/sẽ mở ở bản cập nhật tiếp theo/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Chấm điểm trực tiếp: Sắp ra mắt/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Đánh giá ứng viên')).not.toBeInTheDocument();
  });

  it('renders MentorHomePage with 3 real KPIs, pending task queue, CTA, and resilient independent error handling', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const target = String(url);
      if (target.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve([
              {
                id: 1,
                name: 'Java Backend – Thực tập',
                position: 'Java Backend Fresher',
                context: 'INTERNSHIP',
                active: true,
                criteria: [{ id: 10, skillId: 1, description: 'Java Core', weight: 100 }],
              },
            ]),
        } as unknown as Response);
      }
      if (target.includes('context=INTERNSHIP')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              context: 'INTERNSHIP',
              batchId: null,
              total: 2,
              remainingCount: 1,
              items: [
                {
                  userId: 101,
                  fullName: 'Nguyễn Minh Quân',
                  email: 'quan@rikkei.vn',
                  evaluationId: null,
                  status: 'NOT_STARTED',
                  batchId: 'IOC-2026-12',
                  batchName: 'Đợt Java 12/2026',
                  interviewRoundId: null,
                  deadline: '2026-12-20',
                },
                {
                  userId: 102,
                  fullName: 'Trần Gia Huy',
                  email: 'huy@rikkei.vn',
                  evaluationId: 77,
                  status: 'SUBMITTED',
                  batchId: 'IOC-2026-12',
                  batchName: 'Đợt Java 12/2026',
                  interviewRoundId: null,
                  deadline: '2026-12-20',
                },
              ],
            }),
        } as unknown as Response);
      }
      if (target.includes('context=INTERVIEW')) {
        return Promise.reject(new Error('Interview service down'));
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

    const user = createUser('MENTOR', 'Mentor Dashboard');
    render(
      <AuthProvider initialToken="token" initialUser={user}>
        <MemoryRouter>
          <MentorHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Minh Quân')).toBeInTheDocument();
      expect(screen.getByText('Java Backend – Thực tập')).toBeInTheDocument();
    });

    const kpiStrip = screen.getByLabelText('Chỉ số đánh giá Mentor');
    expect(within(kpiStrip).getByText('Phiếu thực tập cần chấm')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('Phiếu phỏng vấn cần chấm')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('Mẫu phiếu hiệu lực')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('—')).toBeInTheDocument();

    const cta = screen.getByRole('link', { name: /Chấm điểm ngay/i });
    expect(cta).toHaveAttribute('href', '/mentor/evaluations');
    expect(cta).toHaveClass('rj-btn-primary');
    expect(screen.queryByText('Trần Gia Huy')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Chưa thể tải danh sách phiếu phỏng vấn cần chấm lúc này/i),
    ).toBeInTheDocument();
  });

  it('renders StaffHomePage as an operations dashboard with 4 real KPIs, latest applications, target positions, and data-sync shortcut', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const target = String(url);
      if (target.includes('/api/v1/target-positions')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve([
              {
                id: 1,
                code: 'JAVA_BACKEND_FRESHER',
                name: 'Java Backend Fresher',
                description: 'Lập trình Java & Spring Boot',
              },
            ]),
        } as unknown as Response);
      }
      if (target.includes('/api/v1/staff/applications')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              items: [
                {
                  id: 301,
                  jobId: 12,
                  jobTitle: 'Backend Java Developer',
                  companyId: 2,
                  companyName: 'Rikkei Digital',
                  candidateUserId: 15,
                  candidateName: 'Nguyễn Văn An',
                  candidateEmail: 'an@rikkeijobs.test',
                  status: 'INTERVIEW',
                  roundCount: 2,
                  matchScore: 88,
                  createdAt: '2026-11-12T08:00:00Z',
                  updatedAt: '2026-11-15T10:00:00Z',
                },
              ],
              page: 1,
              size: 5,
              totalItems: 14,
              totalPages: 3,
            }),
        } as unknown as Response);
      }
      if (target.includes('/api/v1/staff/sync-runs')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              items: [
                {
                  id: 71,
                  trigger: 'MANUAL',
                  userId: 15,
                  candidateName: 'Nguyễn Văn An',
                  status: 'SUCCESS',
                  startedAt: '2026-11-26T18:00:00Z',
                  finishedAt: '2026-11-26T18:00:02Z',
                  error: null,
                  counts: null,
                },
              ],
              page: 1,
              size: 5,
              totalItems: 9,
              totalPages: 2,
            }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

    const user = createUser('STAFF', 'Co Giao Staff');
    const { container } = render(
      <AuthProvider initialToken="token" initialUser={user}>
        <MemoryRouter>
          <StaffHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(
      within(screen.getByRole('main')).getAllByText(/Co Giao Staff/i).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Duyệt hồ sơ & doanh nghiệp')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/Cán bộ tuyển sinh|đối soát hợp đồng/i);
    await waitFor(() => {
      expect(screen.getByText('Java Backend Fresher')).toBeInTheDocument();
      expect(screen.getByText('Backend Java Developer')).toBeInTheDocument();
    });

    const kpiStrip = screen.getByLabelText('Chỉ số vận hành nhân viên');
    expect(within(kpiStrip).getByText('Tổng hồ sơ hệ thống')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('14')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('Số lượt đồng bộ')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('9')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('Vị trí mục tiêu chuẩn')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('1')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('Trạng thái đồng bộ gần nhất')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('Thành công')).toBeInTheDocument();

    const main = screen.getByRole('main');
    expect(screen.getByRole('link', { name: /Theo dõi hồ sơ ứng tuyển/i })).toHaveAttribute(
      'href',
      '/staff/applications',
    );
    const staffBoardLink = within(main).getByRole('link', { name: /Bảng Kanban/i });
    expect(staffBoardLink).toHaveAttribute('href', '/staff/board');
    expect(staffBoardLink).toHaveClass('rj-btn-secondary');
    expect(screen.getByRole('link', { name: /Mở danh sách đầy đủ/i })).toHaveAttribute(
      'href',
      '/staff/applications',
    );
    expect(screen.getByRole('link', { name: 'Chi tiết' })).toHaveAttribute(
      'href',
      '/staff/applications/301',
    );
    expect(screen.getByRole('link', { name: /Mở đồng bộ dữ liệu/i })).toHaveAttribute(
      'href',
      '/staff/data-sync',
    );
    expect(within(main).queryByText('Sắp ra mắt')).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\b(STAFF|INTERVIEW|SUCCESS|MANUAL)\b/);
  });

  it('handles independent endpoint failure gracefully on StaffHomePage without blocking other sections', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const target = String(url);
      if (target.includes('/api/v1/staff/applications')) {
        return Promise.reject(new Error('Applications service unavailable'));
      }
      if (target.includes('/api/v1/target-positions')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve([
              { id: 2, code: 'REACT_FRESHER', name: 'ReactJS Fresher', description: 'Frontend' },
            ]),
        } as unknown as Response);
      }
      if (target.includes('/api/v1/staff/sync-runs')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              items: [],
              page: 1,
              size: 5,
              totalItems: 0,
              totalPages: 0,
            }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

    const user = createUser('STAFF', 'Staff Resilient');
    render(
      <AuthProvider initialToken="token" initialUser={user}>
        <MemoryRouter>
          <StaffHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('ReactJS Fresher')).toBeInTheDocument();
      expect(
        screen.getByText(/Chưa thể tải danh sách hồ sơ ứng tuyển mới nhất lúc này/i),
      ).toBeInTheDocument();
    });
    const kpiStrip = screen.getByLabelText('Chỉ số vận hành nhân viên');
    expect(within(kpiStrip).getByText('—')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('Chưa có')).toBeInTheDocument();
  });

  it('renders AdminHomePage with honest Sắp ra mắt scope, zero technical showcase, and no duplicate change-password CTAs', async () => {
    const ssoAdminUser: UserDto = {
      ...createUser('ADMIN', 'Admin User'),
      lmsUserId: 'lms-ad-001',
    };
    const { container, unmount } = render(
      <AuthProvider initialToken="token" initialUser={ssoAdminUser}>
        <MemoryRouter>
          <AdminHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Chưa có dữ liệu cấu hình AI/i)).toBeInTheDocument();
    });

    expect(
      screen.getByRole('heading', { level: 1, name: /Quản trị hệ thống & Trợ lý AI/i }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).getAllByText(/Admin User/i).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Danh mục kỹ năng & trọng số')).toBeInTheDocument();
    expect(screen.getByText(/Cấu hình & bảo vệ dữ liệu cá nhân/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mở cấu hình AI' })).toHaveAttribute(
      'href',
      '/admin/ai-config',
    );
    expect(container.textContent).not.toMatch(/trạng thái kết nối backend|LMS SSO/i);
    expect(container.querySelectorAll('a[href="/change-password"]')).toHaveLength(0);
    expect(screen.queryByRole('link', { name: /Đổi mật khẩu/i })).not.toBeInTheDocument();
    unmount();

    const enterpriseAdminUser = createUser('ADMIN', 'Enterprise Admin');
    const { container: enterpriseContainer } = render(
      <AuthProvider initialToken="token" initialUser={enterpriseAdminUser}>
        <MemoryRouter>
          <AdminHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );
    await waitFor(() => {
      expect(screen.getByText(/Chưa có dữ liệu cấu hình AI/i)).toBeInTheDocument();
    });
    expect(enterpriseContainer.querySelectorAll('a[href="/change-password"]')).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: /Đổi mật khẩu/i })).toHaveLength(1);
  });

  it('renders AdminHomePage AI Operations Overview with 3 real KPIs, PII protection summary, and feature breakdown', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const target = String(url);
      if (target.includes('/api/v1/admin/ai-config')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              id: 1,
              provider: 'GEMINI',
              model: 'gemini-1.5-flash',
              temperature: 0.3,
              maxTokens: 1024,
              dailyLimitPerUser: 50,
              enabled: true,
              updatedBy: 1,
              updatedAt: '2026-12-01T10:00:00Z',
              version: 2,
            }),
        } as unknown as Response);
      }
      if (target.includes('/api/v1/admin/ai-usage/summary')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              timezone: 'UTC',
              from: '2026-11-02',
              to: '2026-12-01',
              daily: [],
              byFeature: [
                {
                  date: null,
                  feature: 'CV',
                  calls: 40,
                  ok: 36,
                  errors: 4,
                  blocked: 2,
                  tokensIn: 1000,
                  tokensOut: 500,
                  unknownTokenCalls: 0,
                },
                {
                  date: null,
                  feature: 'PRACTICE',
                  calls: 10,
                  ok: 9,
                  errors: 1,
                  blocked: 0,
                  tokensIn: 300,
                  tokensOut: 200,
                  unknownTokenCalls: 0,
                },
              ],
            }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

    const adminUser = createUser('ADMIN', 'Admin Ops');
    const { container } = render(
      <AuthProvider initialToken="token" initialUser={adminUser}>
        <MemoryRouter>
          <AdminHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('gemini-1.5-flash')).toBeInTheDocument();
      expect(screen.getByText('Góp ý CV')).toBeInTheDocument();
    });

    const kpiStrip = screen.getByLabelText('Chỉ số vận hành AI');
    expect(within(kpiStrip).getByText('Provider AI đang bật')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('Google Gemini')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('Tổng lượt gọi 30 ngày')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('50')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('Tỷ lệ thành công %')).toBeInTheDocument();
    expect(within(kpiStrip).getByText('90%')).toBeInTheDocument();

    expect(screen.getByText('Luyện phỏng vấn')).toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(within(main).getByRole('link', { name: /Nhật ký AI/i })).toHaveAttribute(
      'href',
      '/admin/ai-logs',
    );
    expect(container.textContent).not.toMatch(/\b(ADMIN|GEMINI|MOCK|OPENAI)\b/);
  });

  it('hides /change-password link for LMS SSO Candidate and renders exactly 1 link for Enterprise HR', async () => {
    const lmsCandidate: UserDto = {
      ...createUser('CANDIDATE', 'LMS Candidate'),
      lmsUserId: 'lms-sv-001',
    };
    const { container: candContainer, unmount } = render(
      <AuthProvider initialToken="token" initialUser={lmsCandidate}>
        <MemoryRouter>
          <CandidateHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );
    await waitFor(() => {
      expect(screen.getByText(/Chào mừng, LMS Candidate!/i)).toBeInTheDocument();
    });
    expect(candContainer.querySelectorAll('a[href="/change-password"]')).toHaveLength(0);
    unmount();

    const hr2: UserDto = {
      ...createUser('HR', 'HR Two'),
      email: 'hr2@rikkeijobs.test',
      lmsUserId: null,
      mustChangePassword: false,
    };
    const { container: hrContainer } = render(
      <AuthProvider initialToken="token" initialUser={hr2}>
        <MemoryRouter>
          <HrHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );
    await waitFor(() => {
      expect(
        within(screen.getByRole('main')).getAllByText(/HR Two/i).length,
      ).toBeGreaterThanOrEqual(1);
    });
    expect(hrContainer.querySelectorAll('a[href="/change-password"]')).toHaveLength(1);
  });

  it('renders CandidateSkillsPage wrapped in RoleHomeLayout with shared page container', async () => {
    const user = createUser('CANDIDATE', 'Nguyen Candidate');
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve([]),
    } as unknown as Response);

    try {
      const { container } = render(
        <AuthProvider initialToken="token" initialUser={user}>
          <MemoryRouter>
            <CandidateSkillsPage />
          </MemoryRouter>
        </AuthProvider>,
      );

      // Verify outer layout shell and TopNav for CANDIDATE (no aside sidebar per Condition 1 / D2)
      expect(container.querySelector('.rj-dashboard')).toBeInTheDocument();
      expect(container.querySelector('.rj-dashboard-nav')).toBeInTheDocument();
      expect(container.querySelector('nav.rj-topnav')).toBeInTheDocument();
      expect(container.querySelector('aside.rj-sidebar')).not.toBeInTheDocument();
      const nav = screen.getByRole('navigation', { name: /Điều hướng theo vai trò/i });
      const navLinks = within(nav).getAllByRole('link');
      expect(navLinks[0]).toHaveTextContent('Trang chủ');
      expect(navLinks[0]).toHaveAttribute('href', '/candidate');
      expect(screen.getByText('Rikkei Jobs')).toBeInTheDocument();
      expect(screen.getAllByText('Ứng viên').length).toBeGreaterThanOrEqual(1);
      expect(screen.queryByText('CANDIDATE')).not.toBeInTheDocument();
      expect(screen.getByText('Nguyen Candidate')).toBeInTheDocument();

      // Verify shared main content container
      const main = screen.getByRole('main');
      expect(main).toHaveClass('rj-dashboard-content');

      // Verify Candidate Skills content inside the container with single h1
      const h1s = await screen.findAllByRole('heading', { level: 1 });
      expect(h1s).toHaveLength(1);
      expect(h1s[0]).toHaveTextContent('Hồ sơ năng lực');
      expect(screen.getByText(/Chỉ số 0 - 100 theo từng kỹ năng/i)).toBeInTheDocument();
      expect(await screen.findByText(/Chưa có kỹ năng nào/i)).toBeInTheDocument();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('renders "Mã học viên LMS" for CANDIDATE and "Mã tài khoản LMS" for non-candidate LMS roles', () => {
    const candidateLms: UserDto = {
      ...createUser('CANDIDATE', 'Ứng viên LMS'),
      lmsUserId: 'lms-sv-001',
    };
    const { unmount } = render(
      <AuthProvider initialToken="token" initialUser={candidateLms}>
        <MemoryRouter>
          <RoleHomeLayout roleBadgeClass="rj-role-candidate" roleIcon="user" />
        </MemoryRouter>
      </AuthProvider>,
    );
    expect(screen.getByText('Mã học viên LMS')).toBeInTheDocument();
    expect(screen.queryByText('Mã tài khoản LMS')).not.toBeInTheDocument();
    unmount();

    for (const role of ['MENTOR', 'STAFF', 'ADMIN'] as const) {
      const nonCandidateLms: UserDto = {
        ...createUser(role, `${role} LMS`),
        lmsUserId: `lms-${role.toLowerCase()}-001`,
      };
      const { unmount: unmountRole } = render(
        <AuthProvider initialToken="token" initialUser={nonCandidateLms}>
          <MemoryRouter>
            <RoleHomeLayout roleBadgeClass={`rj-role-${role.toLowerCase()}`} roleIcon="shield" />
          </MemoryRouter>
        </AuthProvider>,
      );
      expect(screen.getByText('Mã tài khoản LMS')).toBeInTheDocument();
      expect(screen.queryByText('Mã học viên LMS')).not.toBeInTheDocument();
      unmountRole();
    }
  });

  describe('Role x Status Vietnamese Localization Matrix', () => {
    const roleCases = [
      {
        role: 'CANDIDATE',
        expectedLabel: 'Ứng viên',
        fullName: 'Nguyễn Văn An',
        Component: CandidateHomePage,
      },
      {
        role: 'HR',
        expectedLabel: 'HR',
        fullName: 'Trần Thị Lan',
        Component: HrHomePage,
      },
      {
        role: 'MENTOR',
        expectedLabel: 'Mentor',
        fullName: 'Lê Minh Tuấn',
        Component: MentorHomePage,
      },
      {
        role: 'STAFF',
        expectedLabel: 'Nhân viên',
        fullName: 'Phạm Thu Hà',
        Component: StaffHomePage,
      },
      {
        role: 'ADMIN',
        expectedLabel: 'Quản trị viên',
        fullName: 'Hoàng Quốc Bảo',
        Component: AdminHomePage,
      },
    ] as const;

    const statusCases = [
      {
        label: 'ACTIVE',
        status: 'ACTIVE',
        mustChangePassword: false,
        expectedStatusLabel: 'Đang hoạt động',
      },
      {
        label: 'LOCKED',
        status: 'LOCKED',
        mustChangePassword: false,
        expectedStatusLabel: 'Đã khóa',
      },
      {
        label: 'ACTIVE + mustChangePassword: true',
        status: 'ACTIVE',
        mustChangePassword: true,
        expectedStatusLabel: 'Yêu cầu đổi mật khẩu',
      },
      {
        label: 'MUST_CHANGE_PASSWORD',
        status: 'MUST_CHANGE_PASSWORD',
        mustChangePassword: false,
        expectedStatusLabel: 'Yêu cầu đổi mật khẩu',
      },
      {
        label: 'LOCKED + mustChangePassword: true',
        status: 'LOCKED',
        mustChangePassword: true,
        expectedStatusLabel: 'Đã khóa',
      },
    ] as const;

    const matrix = roleCases.flatMap((roleCase) =>
      statusCases.map((statusCase) => ({
        ...roleCase,
        ...statusCase,
      })),
    );

    it.each(matrix)(
      'renders localized role "$expectedLabel" and status "$expectedStatusLabel" for $role ($label) without raw enums or N/A',
      async ({
        role,
        expectedLabel,
        fullName,
        Component,
        status,
        mustChangePassword,
        expectedStatusLabel,
      }) => {
        const user: UserDto = {
          id: 200,
          email: `nguoi.dung.${role.toLowerCase()}@rikkei.vn`,
          fullName,
          role,
          companyId: role === 'HR' ? 7 : null,
          status,
          mustChangePassword,
        };

        const { container } = render(
          <AuthProvider initialToken="token" initialUser={user}>
            <MemoryRouter>
              <Component />
            </MemoryRouter>
          </AuthProvider>,
        );

        await waitFor(() => {
          expect(screen.getByText(expectedStatusLabel)).toBeInTheDocument();
        });
        expect(screen.getAllByText(expectedLabel).length).toBeGreaterThanOrEqual(1);

        const domText = container.textContent ?? '';
        expect(domText).not.toMatch(
          /\b(CANDIDATE|MENTOR|STAFF|ADMIN|ACTIVE|LOCKED|MUST_CHANGE_PASSWORD)\b/,
        );
        expect(domText).not.toContain('N/A');
        expect(domText).not.toMatch(/\((Candidate|Staff|Admin)\)/i);

        if (role === 'MENTOR') {
          expect(screen.getAllByText('Mentor').length).toBeGreaterThanOrEqual(1);
        }
      },
    );

    it('falls back to Không xác định for unknown role, unknown status, and null user fields', () => {
      const unknownUser = {
        id: null,
        email: '   ',
        fullName: undefined,
        role: 'SUPER_GUEST',
        companyId: null,
        status: 'SUSPENDED',
        mustChangePassword: false,
      } as unknown as UserDto;

      const { container } = render(
        <AuthProvider initialToken="token" initialUser={unknownUser}>
          <MemoryRouter>
            <RoleHomeLayout
              roleTitle="Vai trò tùy chỉnh"
              roleBadgeClass="rj-role-candidate"
              roleIcon="user"
              description="Kiểm tra fallback không xác định"
            />
          </MemoryRouter>
        </AuthProvider>,
      );

      expect(screen.getAllByText('Không xác định').length).toBeGreaterThanOrEqual(4);
      const domText = container.textContent ?? '';
      expect(domText).not.toContain('N/A');
      expect(domText).not.toContain('SUPER_GUEST');
      expect(domText).not.toContain('SUSPENDED');
      expect(domText).not.toContain('ACTIVE');
    });
  });

  it('preserves DOM node identity and keyboard focus on the /change-password link across isLoading transitions', () => {
    const enterpriseHr: UserDto = {
      ...createUser('HR', 'HR Focus'),
      lmsUserId: null,
      mustChangePassword: false,
    };

    const { rerender } = render(
      <AuthProvider initialToken="token" initialUser={enterpriseHr}>
        <MemoryRouter>
          <RoleHomeLayout roleBadgeClass="rj-role-hr" roleIcon="building" isLoading={true} />
        </MemoryRouter>
      </AuthProvider>,
    );

    const linkBefore = screen.getByRole('link', { name: /Đổi mật khẩu/i });
    linkBefore.focus();
    expect(linkBefore).toHaveFocus();

    rerender(
      <AuthProvider initialToken="token" initialUser={enterpriseHr}>
        <MemoryRouter>
          <RoleHomeLayout roleBadgeClass="rj-role-hr" roleIcon="building" isLoading={false} />
        </MemoryRouter>
      </AuthProvider>,
    );

    const linkAfter = screen.getByRole('link', { name: /Đổi mật khẩu/i });
    expect(linkAfter).toBe(linkBefore);
    expect(linkBefore).toHaveFocus();
  });

  it('preserves MentorHomePage grid, reserved slot, and account card DOM references across loading -> ready and loading -> error', async () => {
    let resolveTemplates!: (value: Response) => void;
    let resolveInternship!: (value: Response) => void;
    let resolveInterview!: (value: Response) => void;
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const target = String(url);
      return new Promise<Response>((resolve) => {
        if (target.includes('/api/v1/evaluation-templates')) {
          resolveTemplates = resolve;
        } else if (target.includes('context=INTERNSHIP')) {
          resolveInternship = resolve;
        } else {
          resolveInterview = resolve;
        }
      });
    });

    const mentor = createUser('MENTOR', 'Mentor Stability');
    const { container, unmount } = render(
      <AuthProvider initialToken="token" initialUser={mentor}>
        <MemoryRouter>
          <MentorHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const gridBefore = container.querySelector('.rj-split-console');
    const slotBefore = container.querySelector('.rj-role-async-slot.rj-mentor-templates-slot');
    const asideBefore = container.querySelector('.rj-split-console > aside');
    const accountBefore = container.querySelector('.rj-account-card-secondary');
    expect(gridBefore).not.toBeNull();
    expect(slotBefore).not.toBeNull();
    expect(asideBefore).not.toBeNull();
    expect(accountBefore).not.toBeNull();
    expect(
      screen.getByRole('status', { name: /Đang tải mẫu phiếu đánh giá/i }),
    ).toBeInTheDocument();

    resolveTemplates({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve([
          {
            id: 1,
            name: 'Java Backend – Thực tập',
            position: 'Java Backend Fresher',
            context: 'INTERNSHIP',
            active: true,
            criteria: [{ id: 10, skillId: 1, description: 'Java Core', weight: 100 }],
          },
        ]),
    } as unknown as Response);
    resolveInternship({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          context: 'INTERNSHIP',
          batchId: null,
          total: 0,
          remainingCount: 0,
          items: [],
        }),
    } as unknown as Response);
    resolveInterview({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          context: 'INTERVIEW',
          batchId: null,
          total: 0,
          remainingCount: 0,
          items: [],
        }),
    } as unknown as Response);

    await waitFor(() => {
      expect(screen.getByText('Java Backend – Thực tập')).toBeInTheDocument();
    });

    expect(container.querySelector('.rj-split-console')).toBe(gridBefore);
    expect(container.querySelector('.rj-role-async-slot.rj-mentor-templates-slot')).toBe(
      slotBefore,
    );
    expect(container.querySelector('.rj-split-console > aside')).toBe(asideBefore);
    expect(container.querySelector('.rj-account-card-secondary')).toBe(accountBefore);
    unmount();

    let rejectTemplates!: (reason?: unknown) => void;
    let rejectInternship!: (reason?: unknown) => void;
    let rejectInterview!: (reason?: unknown) => void;
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const target = String(url);
      return new Promise<Response>((_resolve, reject) => {
        if (target.includes('/api/v1/evaluation-templates')) {
          rejectTemplates = reject;
        } else if (target.includes('context=INTERNSHIP')) {
          rejectInternship = reject;
        } else {
          rejectInterview = reject;
        }
      });
    });

    const { container: errContainer } = render(
      <AuthProvider initialToken="token" initialUser={mentor}>
        <MemoryRouter>
          <MentorHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const errSlotBefore = errContainer.querySelector(
      '.rj-role-async-slot.rj-mentor-templates-slot',
    );
    const errAccountBefore = errContainer.querySelector('.rj-account-card-secondary');
    rejectTemplates(new Error('Network down'));
    rejectInternship(new Error('Network down'));
    rejectInterview(new Error('Network down'));

    await waitFor(() => {
      expect(
        screen.getByText(/Chưa thể tải danh sách mẫu phiếu đánh giá lúc này/i),
      ).toBeInTheDocument();
    });
    expect(errContainer.querySelector('.rj-role-async-slot.rj-mentor-templates-slot')).toBe(
      errSlotBefore,
    );
    expect(errContainer.querySelector('.rj-account-card-secondary')).toBe(errAccountBefore);
  });

  it('preserves StaffHomePage and HrHomePage grid and reserved async slot DOM references across loading transitions', async () => {
    let resolvePositions!: (value: Response) => void;
    let resolveApps!: (value: Response) => void;
    let resolveRuns!: (value: Response) => void;
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const target = String(url);
      return new Promise<Response>((resolve) => {
        if (target.includes('/api/v1/target-positions')) {
          resolvePositions = resolve;
        } else if (target.includes('/api/v1/staff/applications')) {
          resolveApps = resolve;
        } else {
          resolveRuns = resolve;
        }
      });
    });

    const staff = createUser('STAFF', 'Staff Stability');
    const { container: staffContainer, unmount } = render(
      <AuthProvider initialToken="token" initialUser={staff}>
        <MemoryRouter>
          <StaffHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const staffGridBefore = staffContainer.querySelector('.rj-split-console');
    const staffSlotBefore = staffContainer.querySelector(
      '.rj-role-async-slot.rj-staff-positions-slot',
    );
    resolvePositions({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve([{ id: 1, code: 'JAVA', name: 'Java Backend', description: 'Backend' }]),
    } as unknown as Response);
    resolveApps({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ items: [], page: 1, size: 5, totalItems: 0, totalPages: 0 }),
    } as unknown as Response);
    resolveRuns({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ items: [], page: 1, size: 5, totalItems: 0, totalPages: 0 }),
    } as unknown as Response);

    await waitFor(() => {
      expect(screen.getByText('Java Backend')).toBeInTheDocument();
    });
    expect(staffContainer.querySelector('.rj-split-console')).toBe(staffGridBefore);
    expect(staffContainer.querySelector('.rj-role-async-slot.rj-staff-positions-slot')).toBe(
      staffSlotBefore,
    );
    unmount();

    let resolveHr!: (value: Response) => void;
    globalThis.fetch = vi.fn().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveHr = resolve;
        }),
    );

    const hr = createUser('HR', 'HR Stability');
    const { container: hrContainer } = render(
      <AuthProvider initialToken="token" initialUser={hr}>
        <MemoryRouter>
          <HrHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const hrGridBefore = hrContainer.querySelector('.rj-split-console');
    const hrSlotBefore = hrContainer.querySelector('.rj-role-async-slot.rj-hr-company-slot');
    const hrNextLinkBefore = screen.getByRole('link', { name: /Mở hồ sơ công ty/i });
    expect(screen.getByRole('status', { name: 'Đang tải hồ sơ doanh nghiệp' })).toBeInTheDocument();

    resolveHr({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          id: 2,
          name: 'Công ty Cổ phần Giải pháp Số',
          taxCode: '0312345678',
          industry: 'Phần mềm',
          size: '51-200',
          address: 'TP.HCM',
          city: 'TP.HCM',
          website: 'https://example.vn',
          logoUrl: null,
          description: 'Mô tả',
          status: 'ACTIVE',
          version: 1,
        }),
    } as unknown as Response);

    await waitFor(() => {
      expect(screen.getByText('Công ty Cổ phần Giải pháp Số')).toBeInTheDocument();
    });
    expect(hrContainer.querySelector('.rj-split-console')).toBe(hrGridBefore);
    expect(hrContainer.querySelector('.rj-role-async-slot.rj-hr-company-slot')).toBe(hrSlotBefore);
    const hrNextLinkAfter = screen.getByRole('link', { name: /Mở hồ sơ công ty/i });
    expect(hrNextLinkAfter).toBe(hrNextLinkBefore);
    expect(hrNextLinkAfter).toHaveTextContent('Mở hồ sơ công ty');
    expect(
      screen.queryByRole('status', { name: 'Đang tải hồ sơ doanh nghiệp' }),
    ).not.toBeInTheDocument();
  });

  it('F1 & F4 regression: adds desktop headroom only to non-collapsed .rj-role-nav-label and sets 1.25 line-height + 4px vertical padding on .rj-info-table.rj-density-dense', () => {
    const rules = parseCssLeafRules(readFrontendSrcFile('features/identity/styles/identity.css'));

    const navLabelDesktop = rules.find(
      (rule) =>
        isInDesktopScaleQuery(rule) &&
        selectorParts(rule.selector).includes('.rj-sidebar:not(.is-collapsed) .rj-role-nav-label'),
    );
    expect(navLabelDesktop).toBeDefined();
    expect(navLabelDesktop?.declarations).toMatch(/padding-top\s*:\s*3px/);
    expect(navLabelDesktop?.declarations).toMatch(/margin-top\s*:\s*-3px/);

    const collapsedNavLabel = rules.find((rule) =>
      selectorParts(rule.selector).includes('.rj-sidebar.is-collapsed .rj-role-nav-label'),
    );
    expect(collapsedNavLabel).toBeDefined();
    expect(collapsedNavLabel?.declarations).toMatch(/max-width\s*:\s*0/);
    expect(collapsedNavLabel?.declarations).toMatch(/padding-inline\s*:\s*0/);
    expect(collapsedNavLabel?.declarations).not.toMatch(/padding-top\s*:\s*3px/);

    const denseInfoCells = rules.find(
      (rule) =>
        isInDesktopScaleQuery(rule) &&
        selectorParts(rule.selector).includes(
          "html[data-vt-density='dense'] .rj-info-table.rj-density-dense td",
        ),
    );
    expect(denseInfoCells).toBeDefined();
    expect(denseInfoCells?.declarations).toMatch(/line-height\s*:\s*1\.25/);
    expect(denseInfoCells?.declarations).toMatch(
      /padding\s*:\s*0\.285714rem\s+var\(--rj-density-table-cell-px\)/,
    );
  });

  it('refines StaffHomePage Table 1 grid (.rj-staff-grid), Mentor criterion pill wrapping, and Candidate mobile search touch target', async () => {
    const cand = createUser('CANDIDATE', 'Cand Touch');
    const { container: candContainer, unmount: unmountCand } = render(
      <AuthProvider initialToken="token" initialUser={cand}>
        <MemoryRouter>
          <CandidateHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );
    await waitFor(() => {
      expect(screen.getByText(/Chưa có điểm kỹ năng xác thực để vẽ biểu đồ/i)).toBeInTheDocument();
    });
    const searchInput = candContainer.querySelector('#cand-hero-job-search') as HTMLInputElement;
    expect(searchInput).toBeInTheDocument();
    expect(searchInput.style.minHeight).toBe('');
    unmountCand();

    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const target = String(url);
      if (target.includes('/api/v1/target-positions')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve([
              { id: 1, code: 'JAVA', name: 'Java Backend', description: 'Phát triển backend' },
            ]),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ items: [], page: 1, size: 5, totalItems: 0, totalPages: 0 }),
      } as unknown as Response);
    });

    const staff = createUser('STAFF', 'Staff Grid');
    const { container: staffContainer, unmount: unmountStaff } = render(
      <AuthProvider initialToken="token" initialUser={staff}>
        <MemoryRouter>
          <StaffHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Java Backend')).toBeInTheDocument();
    });
    const staffGrid = staffContainer.querySelector('.rj-split-console.rj-staff-grid');
    expect(staffGrid).toBeInTheDocument();
    unmountStaff();

    const rules = parseCssLeafRules(readFrontendSrcFile('features/identity/styles/identity.css'));
    const staffGridRule = rules.find(
      (rule) =>
        rule.atContext.length === 0 && selectorParts(rule.selector).includes('.rj-staff-grid'),
    );
    expect(staffGridRule).toBeDefined();
    expect(staffGridRule?.declarations).toMatch(/1\.85fr.*1fr/);

    const recruitmentRules = parseCssLeafRules(
      readFrontendSrcFile('features/recruitment/styles/recruitment.css'),
    );
    const staffHomeTableRule = recruitmentRules.find(
      (rule) =>
        rule.atContext.length === 0 &&
        selectorParts(rule.selector).includes('.rec-staff-home-table'),
    );
    expect(staffHomeTableRule).toBeDefined();
    expect(staffHomeTableRule?.declarations).toMatch(/table-layout\s*:\s*fixed/);
    expect(staffHomeTableRule?.declarations).toMatch(/width\s*:\s*100%/);

    // Defect #3: .rec-staff-home-table avoids oversized min-width on 4th/5th columns that caused +4px overflow at 1366px
    const staffCol4Rule = recruitmentRules.find(
      (rule) =>
        rule.atContext.length === 0 &&
        selectorParts(rule.selector).includes('.rec-staff-home-table th:nth-child(4)'),
    );
    const staffCol5Rule = recruitmentRules.find(
      (rule) =>
        rule.atContext.length === 0 &&
        selectorParts(rule.selector).includes('.rec-staff-home-table th:nth-child(5)'),
    );
    expect(staffCol4Rule?.declarations).toMatch(/width\s*:\s*15%/);
    expect(staffCol4Rule?.declarations).not.toMatch(/min-width\s*:/);
    expect(staffCol5Rule?.declarations).not.toMatch(/min-width\s*:/);

    const staffHomeEllipsisIdentityRule = rules.find(
      (rule) =>
        rule.atContext.length === 0 &&
        selectorParts(rule.selector).includes(
          '.rj-role-home .rec-staff-home-table .rec-staff-job-cell .rec-cell-ellipsis',
        ),
    );
    expect(staffHomeEllipsisIdentityRule).toBeDefined();
    expect(staffHomeEllipsisIdentityRule?.declarations).toMatch(/max-width\s*:\s*100%/);

    const staffThRule = rules.find(
      (rule) =>
        rule.atContext.length === 0 &&
        selectorParts(rule.selector).includes('.rj-staff-positions-slot .rj-info-table th'),
    );
    expect(staffThRule).toBeDefined();
    expect(staffThRule?.declarations).toMatch(/width\s*:\s*32%/);

    const mentorBadgeRule = rules.find(
      (rule) =>
        rule.atContext.length === 0 &&
        selectorParts(rule.selector).includes('.rj-mentor-templates-slot .rj-badge'),
    );
    expect(mentorBadgeRule).toBeDefined();
    expect(mentorBadgeRule?.declarations).toMatch(/white-space\s*:\s*normal/);
    expect(mentorBadgeRule?.declarations).toMatch(/overflow-wrap\s*:\s*anywhere/);

    const candMobileInputRule = rules.find(
      (rule) =>
        rule.atContext.some((c) => /max-width\s*:\s*1023px/.test(c)) &&
        selectorParts(rule.selector).includes('.rj-cand-hero-search-input'),
    );
    expect(candMobileInputRule).toBeDefined();
    expect(candMobileInputRule?.declarations).toMatch(/min-height\s*:\s*2\.75rem/);
  });

  it('defines .rj-role-home container query rj-role-home-shell (max-width: 1120px) to stack .rj-staff-grid while preserving top-level 1.85fr/1fr', () => {
    const rules = parseCssLeafRules(readFrontendSrcFile('features/identity/styles/identity.css'));

    const roleHomeRule = rules.find(
      (rule) =>
        rule.atContext.length === 0 && selectorParts(rule.selector).includes('.rj-role-home'),
    );
    expect(roleHomeRule).toBeDefined();
    expect(roleHomeRule?.declarations).toMatch(/container-type\s*:\s*inline-size/);
    expect(roleHomeRule?.declarations).toMatch(/container-name\s*:\s*rj-role-home-shell/);

    const staffGridTopRule = rules.find(
      (rule) =>
        rule.atContext.length === 0 && selectorParts(rule.selector).includes('.rj-staff-grid'),
    );
    expect(staffGridTopRule).toBeDefined();
    expect(staffGridTopRule?.declarations).toMatch(/1\.85fr.*1fr/);

    const staffGridContainerRule = rules.find(
      (rule) =>
        rule.atContext.some((c) =>
          /@container\s+rj-role-home-shell\s*\(\s*max-width\s*:\s*1120px\s*\)/.test(c),
        ) && selectorParts(rule.selector).includes('.rj-staff-grid'),
    );
    expect(staffGridContainerRule).toBeDefined();
    expect(staffGridContainerRule?.declarations).toMatch(
      /grid-template-columns\s*:\s*minmax\(\s*0\s*,\s*1fr\s*\)/,
    );
  });

  it('F4 & F5: renders explicit muted token color on #cand-hero-job-search magnifier icon wrapper and shortened placeholder', async () => {
    const user = createUser('CANDIDATE', 'Nguyen Candidate');
    const { container } = render(
      <AuthProvider initialToken="token" initialUser={user}>
        <MemoryRouter>
          <CandidateHomePage />
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Chưa có điểm kỹ năng xác thực để vẽ biểu đồ/i)).toBeInTheDocument();
    });

    const searchInput = container.querySelector('#cand-hero-job-search') as HTMLInputElement | null;
    expect(searchInput).not.toBeNull();
    expect(searchInput).toHaveAttribute('placeholder', 'Tìm vị trí, công ty...');

    const iconWrapper = searchInput?.previousElementSibling as HTMLElement | null;
    expect(iconWrapper).not.toBeNull();
    expect(iconWrapper?.querySelector('svg')).toBeInTheDocument();
    expect(iconWrapper?.style.color).toBe('var(--rj-color-text-muted)');
  });
});
