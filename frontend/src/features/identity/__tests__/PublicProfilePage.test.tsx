import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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

  it('falls back to "Ứng viên" when fullName is null or blank on a public profile', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          jsonResponse({
            publicVisible: true,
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

    expect(await screen.findByRole('heading', { level: 1, name: 'Ứng viên' })).toBeInTheDocument();
    expect(screen.getByText('Chưa có kỹ năng nào được xác thực.')).toBeInTheDocument();
    expect(screen.getByText('Chưa có đợt thực tập nào được xác thực.')).toBeInTheDocument();
  });

  it('renders the not-public state without leaking fields when the candidate turned publication off', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          jsonResponse({
            publicVisible: false,
            fullName: 'Không được lộ',
            headline: 'Không được lộ headline',
            summary: 'Không được lộ summary',
            verifiedSkills: [{ code: 'JAVA', name: 'Java', score: 90, level: 'EXPERT' }],
            internships: [
              { batchName: 'Batch ẩn', topicName: 'Topic ẩn', groupName: null, period: null },
            ],
          }),
        ),
      ),
    );

    renderToken();

    expect(await screen.findByText('Hồ sơ không công khai')).toBeInTheDocument();
    expect(screen.queryByText('Kỹ năng đã xác thực')).not.toBeInTheDocument();
    expect(screen.queryByText('Không được lộ')).not.toBeInTheDocument();
    expect(screen.queryByText('Java')).not.toBeInTheDocument();
    expect(screen.queryByText('Batch ẩn')).not.toBeInTheDocument();
  });

  it('renders a not-found state with "Lỗi:" prefix when the token does not exist', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(jsonResponse({ code: 'NOT_FOUND', message: 'missing' }, 404))),
    );

    renderToken('unknown-token');

    expect(await screen.findByText('Không mở được hồ sơ')).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Lỗi:/);
    expect(alert).toHaveTextContent(/Không tìm thấy hồ sơ công khai/);
  });

  it('renders retryable error state with "Lỗi:" prefix when fetching fails with 500', async () => {
    let attempt = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        attempt += 1;
        if (attempt === 1) {
          return Promise.resolve(jsonResponse({ code: 'INTERNAL_SERVER_ERROR' }, 500));
        }
        return Promise.resolve(
          jsonResponse({
            publicVisible: true,
            fullName: 'Nguyễn Văn B',
            headline: null,
            summary: null,
            verifiedSkills: [],
            internships: [],
          }),
        );
      }),
    );

    renderToken('retry-token');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Lỗi:/);
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nguyễn Văn B' }),
    ).toBeInTheDocument();
  });
});
