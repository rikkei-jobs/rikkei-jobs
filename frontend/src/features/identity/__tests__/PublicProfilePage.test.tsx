import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PublicProfilePage } from '../pages/PublicProfilePage';

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const renderToken = (token = 'token-backend') =>
  render(
    <MemoryRouter initialEntries={[`/p/${token}`]}>
      <Routes>
        <Route path="/p/:publicToken" element={<PublicProfilePage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('PublicProfilePage (HS-04)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renders verified skills and internships when the profile is public', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          jsonResponse({
            publicVisible: true,
            fullName: 'Trần Thị Bình',
            headline: 'Lập trình viên Frontend',
            summary: 'Sinh viên kỹ sư phần mềm, tập trung vào React và TypeScript.',
            verifiedSkills: [
              { code: 'REACTJS', name: 'Lập trình ReactJS', score: 86, level: 'EXPERT' },
            ],
            internships: [
              {
                batchName: 'IOC Java Backend 09/2026',
                topicName: 'Hệ thống quản lý đơn hàng',
                groupName: 'Nhóm Java 01',
                period: '09/2026 – 12/2026',
                mentorEmail: null,
              },
            ],
          }),
        ),
      ),
    );

    renderToken();

    expect(await screen.findByText('Trần Thị Bình')).toBeInTheDocument();
    expect(screen.getByText('Hồ sơ đã xác thực')).toBeInTheDocument();
    expect(screen.getByText('Lập trình ReactJS')).toBeInTheDocument();
    expect(screen.getByText('86 · Chuyên gia')).toBeInTheDocument();
    expect(screen.getByText('IOC Java Backend 09/2026')).toBeInTheDocument();
  });

  it('renders the not-public state when the candidate turned publication off', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          jsonResponse({
            publicVisible: false,
            fullName: null,
            headline: null,
            summary: null,
            verifiedSkills: [],
            internships: [],
          }),
        ),
      ),
    );

    renderToken();

    expect(await screen.findByText('Hồ sơ không công khai')).toBeInTheDocument();
    expect(screen.queryByText('Kỹ năng đã xác thực')).not.toBeInTheDocument();
  });

  it('renders a not-found state when the token does not exist', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(jsonResponse({ code: 'NOT_FOUND', message: 'missing' }, 404)),
      ),
    );

    renderToken('unknown-token');

    expect(await screen.findByText('Không mở được hồ sơ')).toBeInTheDocument();
    expect(screen.getByText(/Không tìm thấy hồ sơ công khai/)).toBeInTheDocument();
  });
});
