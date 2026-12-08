import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { PortfolioPage } from '../pages/PortfolioPage';
import type { PortfolioProject } from '../api/portfolioTypes';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';

type FetchCall = readonly [input: RequestInfo | URL, init?: RequestInit];

const IOC_PROJECT: PortfolioProject = {
  id: 1,
  source: 'IOC',
  internshipId: 7,
  name: 'IOC Java Backend 09/2026',
  role: 'Backend Developer',
  description: 'Xây dựng API quản lý đơn hàng.',
  techStack: 'Java, Spring Boot, PostgreSQL',
  repoUrl: 'https://github.com/demo/ioc',
  demoUrl: null,
  startDate: '2026-09-01',
  endDate: '2026-12-15',
  visible: true,
  sortOrder: 0,
  verified: true,
  editable: true,
  deletable: false,
  media: [{ id: 1, type: 'IMAGE', url: '/api/v1/files/1', caption: null, sortOrder: 0 }],
};

const PERSONAL_PROJECT: PortfolioProject = {
  id: 2,
  source: 'PERSONAL',
  internshipId: null,
  name: 'Ứng dụng quản lý chi tiêu',
  role: 'Fullstack Developer',
  description: 'Theo dõi chi tiêu hằng tháng.',
  techStack: 'React, TypeScript',
  repoUrl: 'https://github.com/demo/spending',
  demoUrl: 'https://spending.example.com',
  startDate: '2026-05-01',
  endDate: '2026-08-30',
  visible: true,
  sortOrder: 1,
  verified: false,
  editable: true,
  deletable: true,
  media: [
    { id: 2, type: 'IMAGE', url: '/api/v1/files/2', caption: null, sortOrder: 0 },
    { id: 3, type: 'IMAGE', url: '/api/v1/files/3', caption: null, sortOrder: 1 },
  ],
};

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const stubFetch = (
  projects: readonly PortfolioProject[] = [IOC_PROJECT, PERSONAL_PROJECT],
  uploadStatus = 201,
) => {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/api/v1/profiles/me/portfolio') && init?.method === 'POST') {
      return Promise.resolve(jsonResponse(PERSONAL_PROJECT, 201));
    }
    if (url.endsWith('/api/v1/profiles/me/portfolio')) {
      return Promise.resolve(jsonResponse(projects));
    }
    if (url.includes('/order')) {
      return Promise.resolve(jsonResponse(projects));
    }
    if (url.endsWith('/media') && init?.method === 'POST') {
      return Promise.resolve(jsonResponse(PERSONAL_PROJECT, uploadStatus));
    }
    if (url.includes('/media/') && init?.method === 'DELETE') {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    if (init?.method === 'DELETE') {
      return Promise.resolve(jsonResponse({}, 400));
    }
    if (url.includes('/api/v1/files/')) {
      return Promise.resolve(
        new Response(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }), {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        }),
      );
    }
    return Promise.resolve(jsonResponse({}));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('PortfolioPage (HS-03)', () => {
  beforeEach(() => {
    setAuthToken('test-token');
    resetAuthSessionState();
    // jsdom's object URL support is incomplete, so the authenticated image loader is stubbed.
    Object.defineProperty(URL, 'createObjectURL', {
      value: () => 'blob:mock',
      writable: true,
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: () => {},
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    setAuthToken(null);
    setAuthSessionHandlers({});
    vi.restoreAllMocks();
    delete (globalThis as { fetch?: unknown }).fetch;
  });

  it('renders the project grid with role, tech tags and the IOC verified badge', async () => {
    stubFetch();
    render(<PortfolioPage />);

    await waitFor(() => expect(screen.getByText('IOC Java Backend 09/2026')).toBeInTheDocument());
    expect(screen.getByText('Thực tập IOC – đã xác thực')).toBeInTheDocument();
    expect(screen.getByText('Backend Developer')).toBeInTheDocument();
    expect(screen.getByText('Spring Boot')).toBeInTheDocument();
    expect(screen.getByText('Ứng dụng quản lý chi tiêu')).toBeInTheDocument();
  });

  it('renders a cover image for each project that has one', async () => {
    stubFetch();
    render(<PortfolioPage />);

    await waitFor(() => expect(screen.getByText('Ứng dụng quản lý chi tiêu')).toBeInTheDocument());
    // Cover bytes are fetched through the authenticated client, so the alt text is the contract.
    await waitFor(() =>
      expect(screen.getAllByAltText(/Ảnh bìa dự án/).length).toBeGreaterThanOrEqual(1),
    );
  });

  it('disables delete for the IOC project and keeps it enabled for personal projects', async () => {
    stubFetch();
    render(<PortfolioPage />);

    await waitFor(() => expect(screen.getByText('IOC Java Backend 09/2026')).toBeInTheDocument());
    const deleteButtons = screen.getAllByRole('button', { name: 'Xoá' });
    expect(deleteButtons[0]).toBeDisabled();
    expect(deleteButtons[1]).not.toBeDisabled();
  });

  it('rejects a repo URL that is not http(s) before calling the API', async () => {
    const fetchMock = stubFetch();
    render(<PortfolioPage />);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Thêm dự án/ })).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: /Thêm dự án/ }));

    fireEvent.change(screen.getByLabelText('Tên dự án'), { target: { value: 'Dự án mới' } });
    fireEvent.change(screen.getByLabelText('Repository'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Thêm dự án' }));

    expect(
      await screen.findByText('Đường dẫn repository phải bắt đầu bằng http:// hoặc https://'),
    ).toBeInTheDocument();

    const posts = (fetchMock.mock.calls as readonly FetchCall[]).filter(
      (call) => call[1]?.method === 'POST',
    );
    expect(posts).toHaveLength(0);
  });

  it('requires a project name', async () => {
    stubFetch();
    render(<PortfolioPage />);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Thêm dự án/ })).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: /Thêm dự án/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Thêm dự án' }));

    expect(await screen.findByText('Tên dự án không được để trống')).toBeInTheDocument();
  });

  it('locks the verified identity fields when editing an IOC project', async () => {
    stubFetch();
    render(<PortfolioPage />);

    await waitFor(() => expect(screen.getByText('IOC Java Backend 09/2026')).toBeInTheDocument());
    fireEvent.click(screen.getAllByRole('button', { name: 'Sửa' })[0]);

    expect(screen.getByLabelText('Tên dự án')).toBeDisabled();
    expect(screen.getByLabelText('Repository')).toBeDisabled();
    expect(screen.getByLabelText('Vai trò')).not.toBeDisabled();
    expect(
      screen.getByText('Tên dự án thực tập IOC lấy từ dữ liệu đã xác thực và không sửa được.'),
    ).toBeInTheDocument();
  });

  it('reorders with the move controls and posts the new id order', async () => {
    const fetchMock = stubFetch();
    render(<PortfolioPage />);

    await waitFor(() => expect(screen.getByText('Ứng dụng quản lý chi tiêu')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: `Đưa ${IOC_PROJECT.name} xuống sau` }));

    await waitFor(() => {
      const putCall = (fetchMock.mock.calls as readonly FetchCall[]).find((call) =>
        String(call[0]).includes('/order'),
      );
      expect(putCall).toBeDefined();
      expect(JSON.parse(String(putCall?.[1]?.body))).toEqual([2, 1]);
    });
  });

  it('writes the dragged index into dataTransfer so the drop moves the right project', async () => {
    const fetchMock = stubFetch();
    const { container } = render(<PortfolioPage />);

    await waitFor(() => expect(screen.getByText('Ứng dụng quản lý chi tiêu')).toBeInTheDocument());
    const cards = container.querySelectorAll('li.hs03-card');
    expect(cards).toHaveLength(2);
    const dragSetData = vi.fn();
    const dataTransfer = {
      setData: dragSetData,
      getData: (format: string) => (format === 'text/plain' ? '1' : ''),
      effectAllowed: 'all',
      dropEffect: 'move',
    };

    fireEvent.dragStart(cards[1], { dataTransfer });
    expect(dragSetData).toHaveBeenCalledWith('text/plain', '1');

    fireEvent.dragOver(cards[0], { dataTransfer });
    fireEvent.drop(cards[0], { dataTransfer });

    await waitFor(() => {
      const putCall = (fetchMock.mock.calls as readonly FetchCall[]).find((call) =>
        String(call[0]).includes('/order'),
      );
      expect(putCall).toBeDefined();
      expect(JSON.parse(String(putCall?.[1]?.body))).toEqual([2, 1]);
    });
  });

  it('shows a labeled placeholder instead of a blank frame when an image fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/api/v1/profiles/me/portfolio')) {
          return Promise.resolve(jsonResponse([IOC_PROJECT, PERSONAL_PROJECT]));
        }
        if (url.includes('/api/v1/files/')) {
          return Promise.resolve(jsonResponse({ code: 'NOT_FOUND', message: 'missing' }, 404));
        }
        return Promise.resolve(jsonResponse({}));
      }),
    );
    render(<PortfolioPage />);

    expect(await screen.findAllByText('Ảnh không tải được')).toHaveLength(5);
    expect(
      screen.getByRole('img', {
        name: 'Ảnh bìa dự án IOC Java Backend 09/2026 (không tải được)',
      }),
    ).toBeInTheDocument();
  });

  it('shows the empty state when there are no projects', async () => {
    stubFetch([]);
    render(<PortfolioPage />);

    await waitFor(() =>
      expect(screen.getByText('Bạn chưa có dự án nào trong portfolio.')).toBeInTheDocument(),
    );
  });

  it('previews a selected image locally and uploads only after confirmation', async () => {
    const fetchMock = stubFetch([{ ...PERSONAL_PROJECT, media: [] }]);
    const { container } = render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    const input = container.querySelector('input[type="file"]');
    expect(input).not.toBeNull();
    const file = new File(['image'], 'preview.png', { type: 'image/png' });
    fireEvent.change(input!, { target: { files: [file] } });

    expect(screen.getByAltText(`Xem trước ảnh preview.png`)).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Tải lên' }));

    await waitFor(() => {
      const upload = fetchMock.mock.calls.find(
        ([url, init]) => String(url).endsWith('/portfolio/2/media') && init?.method === 'POST',
      );
      expect(upload?.[1]?.body).toBeInstanceOf(FormData);
      expect((upload?.[1]?.body as FormData).get('file')).toEqual(file);
    });
    await waitFor(() => expect(screen.queryByAltText(/Xem trước ảnh/)).not.toBeInTheDocument());
  });

  it('cancels the preview without uploading and allows selecting the same file again', async () => {
    const fetchMock = stubFetch([{ ...PERSONAL_PROJECT, media: [] }]);
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    const { container } = render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    const input = container.querySelector('input[type="file"]')!;
    const file = new File(['image'], 'preview.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Huỷ ảnh' }));

    expect(screen.queryByAltText(/Xem trước ảnh/)).not.toBeInTheDocument();
    expect(revoke).toHaveBeenCalledWith('blob:mock');
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0);
    fireEvent.change(input, { target: { files: [file] } });
    expect(screen.getByAltText('Xem trước ảnh preview.png')).toBeInTheDocument();
  });

  it('revokes the preview URL on replacement and unmount', async () => {
    stubFetch([{ ...PERSONAL_PROJECT, media: [] }]);
    const create = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValueOnce('blob:first')
      .mockReturnValueOnce('blob:second');
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    const { container, unmount } = render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    const input = container.querySelector('input[type="file"]')!;
    fireEvent.change(input, {
      target: { files: [new File(['a'], 'a.png', { type: 'image/png' })] },
    });
    fireEvent.change(input, {
      target: { files: [new File(['b'], 'b.png', { type: 'image/png' })] },
    });
    expect(create).toHaveBeenCalledTimes(2);
    expect(revoke).toHaveBeenCalledWith('blob:first');
    unmount();
    expect(revoke).toHaveBeenCalledWith('blob:second');
  });

  it('rejects oversize images before creating a preview or uploading', async () => {
    const fetchMock = stubFetch([{ ...PERSONAL_PROJECT, media: [] }]);
    const create = vi.spyOn(URL, 'createObjectURL');
    const { container } = render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.png', {
      type: 'image/png',
    });
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });

    expect(screen.getByRole('alert')).toHaveTextContent('tối đa 5 MB');
    expect(create).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0);
  });

  it('keeps the preview after a failed upload so it can be retried', async () => {
    stubFetch([{ ...PERSONAL_PROJECT, media: [] }], 500);
    const { container } = render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    const file = new File(['image'], 'retry.png', { type: 'image/png' });
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Tải lên' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByAltText('Xem trước ảnh retry.png')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tải lên' })).toBeEnabled();
  });

  it('requires confirmation before deleting an uploaded image', async () => {
    const fetchMock = stubFetch([PERSONAL_PROJECT]);
    render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    fireEvent.click(screen.getByRole('button', { name: 'Xoá ảnh 1' }));
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Giữ ảnh' }));
    expect(screen.queryByRole('button', { name: 'Xác nhận xoá ảnh 1' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xoá ảnh 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xoá ảnh 1' }));
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).endsWith('/portfolio/2/media/2') && init?.method === 'DELETE',
        ),
      ).toBe(true),
    );
  });

  it('selects a cover by posting the complete reordered image list', async () => {
    const fetchMock = stubFetch([PERSONAL_PROJECT]);
    render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    fireEvent.click(screen.getByRole('button', { name: 'Đặt ảnh 2 làm ảnh bìa' }));
    await waitFor(() => {
      const reorder = fetchMock.mock.calls.find(
        ([url, init]) => String(url).endsWith('/portfolio/2/media/order') && init?.method === 'PUT',
      );
      expect(JSON.parse(String(reorder?.[1]?.body))).toEqual([3, 2]);
    });
  });
});
