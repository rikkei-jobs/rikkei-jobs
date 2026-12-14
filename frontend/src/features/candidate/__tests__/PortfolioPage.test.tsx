import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within, act } from '@testing-library/react';
import { PortfolioPage } from '../pages/PortfolioPage';
import type { PortfolioProject, PortfolioProjectPayload } from '../api/portfolioTypes';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';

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

const waitForPortfolioImages = async (expectedCount: number) => {
  await waitFor(() => {
    expect(screen.getAllByAltText(/Ảnh/).length).toBeGreaterThanOrEqual(expectedCount);
  });
};

describe('PortfolioPage (HS-03)', () => {
  beforeEach(() => {
    resetScrollLockForTests();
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
    resetScrollLockForTests();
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
    await waitForPortfolioImages(5);
  });

  it('renders a cover image for each project that has one', async () => {
    stubFetch();
    render(<PortfolioPage />);

    await waitFor(() => expect(screen.getByText('Ứng dụng quản lý chi tiêu')).toBeInTheDocument());
    // Cover bytes are fetched through the authenticated client, so the alt text is the contract.
    await waitFor(() =>
      expect(screen.getAllByAltText(/Ảnh bìa dự án/).length).toBeGreaterThanOrEqual(1),
    );
    await waitForPortfolioImages(5);
  });

  it('disables delete for the IOC project and keeps it enabled for personal projects', async () => {
    stubFetch();
    render(<PortfolioPage />);

    await waitFor(() => expect(screen.getByText('IOC Java Backend 09/2026')).toBeInTheDocument());
    const deleteButtons = screen.getAllByRole('button', { name: 'Xoá' });
    expect(deleteButtons[0]).toBeDisabled();
    expect(deleteButtons[1]).not.toBeDisabled();
    await waitForPortfolioImages(5);
  });

  it('rejects a repo URL that is not http(s) before calling the API', async () => {
    const fetchMock = stubFetch();
    render(<PortfolioPage />);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Thêm dự án/ })).toBeInTheDocument(),
    );
    await waitForPortfolioImages(5);
    fireEvent.click(screen.getByRole('button', { name: /Thêm dự án/ }));

    fireEvent.change(screen.getByLabelText('Tên dự án'), { target: { value: 'Dự án mới' } });
    fireEvent.change(screen.getByLabelText('Repository'), { target: { value: 'abc' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Thêm dự án' }));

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
    await waitForPortfolioImages(5);
    fireEvent.click(screen.getByRole('button', { name: /Thêm dự án/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Thêm dự án' }));

    expect(await screen.findByText('Tên dự án không được để trống')).toBeInTheDocument();
  });

  it('locks the verified identity fields when editing an IOC project', async () => {
    stubFetch();
    render(<PortfolioPage />);

    await waitFor(() => expect(screen.getByText('IOC Java Backend 09/2026')).toBeInTheDocument());
    await waitForPortfolioImages(5);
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
    await waitForPortfolioImages(5);
    fireEvent.click(screen.getByRole('button', { name: `Đưa ${IOC_PROJECT.name} xuống sau` }));

    await waitFor(() => {
      const putCall = (fetchMock.mock.calls as readonly FetchCall[]).find((call) =>
        String(call[0]).includes('/order'),
      );
      expect(putCall).toBeDefined();
      expect(JSON.parse(String(putCall?.[1]?.body))).toEqual([2, 1]);
    });
    await waitForPortfolioImages(5);
  });

  it('writes the dragged index into dataTransfer so the drop moves the right project', async () => {
    const fetchMock = stubFetch();
    const { container } = render(<PortfolioPage />);

    await waitFor(() => expect(screen.getByText('Ứng dụng quản lý chi tiêu')).toBeInTheDocument());
    await waitForPortfolioImages(5);
    const cards = container.querySelectorAll('li.hs-portfolio-card');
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
    await waitForPortfolioImages(5);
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
    await waitForPortfolioImages(3);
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
    await waitForPortfolioImages(3);
  });

  it('selects a cover by posting the complete reordered image list', async () => {
    const fetchMock = stubFetch([PERSONAL_PROJECT]);
    render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    await waitForPortfolioImages(3);
    fireEvent.click(screen.getByRole('button', { name: 'Đặt ảnh 2 làm ảnh bìa' }));
    await waitFor(() => {
      const reorder = fetchMock.mock.calls.find(
        ([url, init]) => String(url).endsWith('/portfolio/2/media/order') && init?.method === 'PUT',
      );
      expect(JSON.parse(String(reorder?.[1]?.body))).toEqual([3, 2]);
    });
    await waitForPortfolioImages(3);
  });

  it('filters projects by .rj-tabs (Tất cả, Công khai, Đang ẩn) with keyboard navigation and disables reorder on filtered tabs', async () => {
    const visibleIoc: PortfolioProject = { ...IOC_PROJECT, media: [] };
    const hiddenPersonal: PortfolioProject = { ...PERSONAL_PROJECT, visible: false, media: [] };
    stubFetch([visibleIoc, hiddenPersonal]);
    render(<PortfolioPage />);

    await screen.findByText(IOC_PROJECT.name);
    const tablist = screen.getByRole('tablist', { name: 'Lọc dự án theo trạng thái hiển thị' });
    const allTab = within(tablist).getByRole('tab', { name: 'Tất cả (2)' });
    const visibleTab = within(tablist).getByRole('tab', { name: 'Công khai (1)' });
    const hiddenTab = within(tablist).getByRole('tab', { name: 'Đang ẩn (1)' });

    expect(allTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(PERSONAL_PROJECT.name)).toBeInTheDocument();

    fireEvent.click(visibleTab);
    expect(visibleTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(IOC_PROJECT.name)).toBeInTheDocument();
    expect(screen.queryByText(PERSONAL_PROJECT.name)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: `Đưa ${IOC_PROJECT.name} xuống sau` }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('Chuyển về tab Tất cả để sắp xếp lại thứ tự hiển thị của toàn bộ dự án.'),
    ).toBeInTheDocument();

    visibleTab.focus();
    fireEvent.keyDown(visibleTab, { key: 'ArrowRight' });
    expect(hiddenTab).toHaveAttribute('aria-selected', 'true');
    expect(hiddenTab).toHaveFocus();
    expect(screen.getByText(PERSONAL_PROJECT.name)).toBeInTheDocument();
    expect(screen.queryByText(IOC_PROJECT.name)).not.toBeInTheDocument();

    fireEvent.keyDown(hiddenTab, { key: 'ArrowRight' });
    expect(allTab).toHaveAttribute('aria-selected', 'true');
    expect(allTab).toHaveFocus();
  });

  it('announces keyboard project reorder via aria-live="polite"', async () => {
    stubFetch();
    render(<PortfolioPage />);

    await screen.findByText(PERSONAL_PROJECT.name);
    await waitForPortfolioImages(5);
    fireEvent.click(screen.getByRole('button', { name: `Đưa ${IOC_PROJECT.name} xuống sau` }));

    await waitFor(() => {
      const liveRegion = document.querySelector('p.rj-sr-only[aria-live="polite"]');
      expect(liveRegion).toHaveTextContent(`Đã chuyển ${IOC_PROJECT.name} đến vị trí 2 trên 2.`);
    });
    await waitForPortfolioImages(5);
  });

  it('rejects a 7th image upload and non-JPG/PNG file types before calling the API', async () => {
    const sixImages: PortfolioProject = {
      ...PERSONAL_PROJECT,
      media: Array.from({ length: 6 }, (_, idx) => ({
        id: 100 + idx,
        type: 'IMAGE',
        url: `/api/v1/files/${100 + idx}`,
        caption: null,
        sortOrder: idx,
      })),
    };
    const fetchMock = stubFetch([sixImages]);
    const { container, unmount } = render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    await waitForPortfolioImages(7);

    const addImgBtn = screen.getByRole('button', { name: 'Thêm ảnh (6/6)' });
    expect(addImgBtn).toBeDisabled();
    expect(addImgBtn).toHaveAttribute('title', 'Đã đủ 6 ảnh');

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(['img'], 'seventh.png', { type: 'image/png' })] },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Mỗi dự án chỉ được tối đa 6 ảnh.');
    unmount();

    const noImgFetch = stubFetch([{ ...PERSONAL_PROJECT, media: [] }]);
    const { container: c2 } = render(<PortfolioPage />);
    await within(c2).findByText(PERSONAL_PROJECT.name);
    const input2 = c2.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input2, {
      target: { files: [new File(['gif'], 'anim.gif', { type: 'image/gif' })] },
    });
    expect(within(c2).getByText('Chỉ chấp nhận ảnh JPG hoặc PNG.')).toBeInTheDocument();
    expect(noImgFetch.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0);
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0);
  });

  it('links aria-describedby and aria-invalid, focuses the first invalid field, traps focus in portaled .rj-dialog, locks scroll, and restores focus on Escape', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/api/v1/profiles/me/portfolio') && init?.method === 'POST') {
          return Promise.resolve(jsonResponse({ code: 'BAD_REQUEST', message: 'bad' }, 400));
        }
        if (url.endsWith('/api/v1/profiles/me/portfolio')) {
          return Promise.resolve(jsonResponse([{ ...PERSONAL_PROJECT, media: [] }]));
        }
        return Promise.resolve(
          new Response(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }), {
            status: 200,
            headers: { 'Content-Type': 'image/png' },
          }),
        );
      }),
    );

    render(<PortfolioPage />);
    const openBtn = await screen.findByRole('button', { name: /Thêm dự án/ });
    openBtn.focus();
    fireEvent.click(openBtn);

    const dialog = await screen.findByRole('dialog');
    expect(dialog.closest('.rj-dialog-backdrop')?.parentElement).toBe(document.body);
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

    // Wait for initial dialog focus effect to settle
    await waitFor(() => {
      expect(dialog.contains(document.activeElement)).toBe(true);
    });

    // Invalid empty name -> aria-invalid + aria-describedby + focus first invalid field
    const dialogScope = within(dialog);
    fireEvent.click(dialogScope.getByRole('button', { name: 'Thêm dự án' }));
    const nameInput = dialogScope.getByLabelText('Tên dự án');
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(nameInput).toHaveAttribute('aria-describedby', 'hs03-name-error');
    expect(nameInput).toHaveFocus();

    // Invalid repository URL -> focus moves to Repository
    fireEvent.change(nameInput, { target: { value: 'Dự án hợp lệ' } });
    const repoInput = dialogScope.getByLabelText('Repository');
    fireEvent.change(repoInput, { target: { value: 'not-a-url' } });
    fireEvent.click(dialogScope.getByRole('button', { name: 'Thêm dự án' }));
    expect(repoInput).toHaveAttribute('aria-invalid', 'true');
    expect(repoInput).toHaveAttribute('aria-describedby', 'hs03-repo-error');
    expect(repoInput).toHaveFocus();

    // Server error keeps dialog open and renders alert inside .rj-dialog
    fireEvent.change(repoInput, { target: { value: 'https://github.com/demo/ok' } });
    fireEvent.click(dialogScope.getByRole('button', { name: 'Thêm dự án' }));
    expect(await dialogScope.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    // Flush passive effects so busyRef syncs to false after async submit rejection
    await act(async () => {});

    // Focus trap Tab / Shift+Tab inside dialog
    const closeBtn = dialogScope.getByRole('button', { name: 'Đóng hộp thoại thêm dự án' });
    const submitBtn = dialogScope.getByRole('button', { name: 'Thêm dự án' });
    closeBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(submitBtn).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(closeBtn).toHaveFocus();

    // Escape closes dialog and unlocks scroll
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();

    // Opening Edit dialog from a persistent trigger button restores focus to that button on Escape
    const editBtn = screen.getByRole('button', { name: 'Sửa' });
    editBtn.focus();
    fireEvent.click(editBtn);
    expect(await screen.findByRole('dialog', { name: 'Sửa dự án' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(editBtn).toHaveFocus();
    });
  });

  it('confirms personal project deletion inside a portaled .rj-dialog', async () => {
    const deleteMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (
        url.endsWith(`/api/v1/profiles/me/portfolio/${PERSONAL_PROJECT.id}`) &&
        init?.method === 'DELETE'
      ) {
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (url.endsWith('/api/v1/profiles/me/portfolio')) {
        return Promise.resolve(jsonResponse([{ ...PERSONAL_PROJECT, media: [] }]));
      }
      return Promise.resolve(
        new Response(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }), {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        }),
      );
    });
    vi.stubGlobal('fetch', deleteMock);

    render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);

    fireEvent.click(screen.getByRole('button', { name: 'Xoá' }));
    const dialog = await screen.findByRole('dialog', { name: 'Xác nhận xoá dự án' });
    const dialogScope = within(dialog);
    fireEvent.click(dialogScope.getByRole('button', { name: 'Huỷ' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(deleteMock.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Xoá' }));
    const confirmDialog = await screen.findByRole('dialog', { name: 'Xác nhận xoá dự án' });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Xác nhận xoá' }));

    await waitFor(() => {
      expect(
        deleteMock.mock.calls.some(
          ([url, init]) =>
            String(url).endsWith(`/api/v1/profiles/me/portfolio/${PERSONAL_PROJECT.id}`) &&
            init?.method === 'DELETE',
        ),
      ).toBe(true);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('toggles visibility via "Ẩn" / "Hiển thị" with the full PortfolioProjectPayload', async () => {
    const visiblePersonal: PortfolioProject = { ...PERSONAL_PROJECT, media: [], visible: true };
    const hiddenPersonal: PortfolioProject = { ...visiblePersonal, visible: false };
    let current = visiblePersonal;
    const toggleMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (
        url.endsWith(`/api/v1/profiles/me/portfolio/${PERSONAL_PROJECT.id}`) &&
        init?.method === 'PUT'
      ) {
        const body = JSON.parse(String(init.body)) as { visible: boolean };
        current = { ...current, visible: body.visible };
        return Promise.resolve(jsonResponse(current));
      }
      if (url.endsWith('/api/v1/profiles/me/portfolio')) {
        return Promise.resolve(jsonResponse([current]));
      }
      return Promise.resolve(jsonResponse({}));
    });
    vi.stubGlobal('fetch', toggleMock);

    render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);

    fireEvent.click(screen.getByRole('button', { name: 'Ẩn' }));
    await waitFor(() => {
      expect(screen.getByText('Đang ẩn khỏi portfolio công khai')).toBeInTheDocument();
    });

    const putCall = (toggleMock.mock.calls as readonly FetchCall[]).find(
      ([url, init]) =>
        String(url).endsWith(`/api/v1/profiles/me/portfolio/${PERSONAL_PROJECT.id}`) &&
        init?.method === 'PUT',
    );
    expect(putCall).toBeDefined();
    expect(JSON.parse(String(putCall?.[1]?.body))).toEqual({
      name: PERSONAL_PROJECT.name,
      role: PERSONAL_PROJECT.role,
      description: PERSONAL_PROJECT.description,
      techStack: PERSONAL_PROJECT.techStack,
      repoUrl: PERSONAL_PROJECT.repoUrl,
      demoUrl: PERSONAL_PROJECT.demoUrl,
      startDate: PERSONAL_PROJECT.startDate,
      endDate: PERSONAL_PROJECT.endDate,
      visible: false,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Hiển thị' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Ẩn' })).toBeInTheDocument();
    });
    expect(hiddenPersonal.visible).toBe(false);
  });

  it('supports ArrowLeft, Home, End keyboard tab navigation and blocks PUT /order when filtered even on synthetic drop', async () => {
    const visibleIoc: PortfolioProject = { ...IOC_PROJECT, media: [] };
    const hiddenPersonal: PortfolioProject = { ...PERSONAL_PROJECT, visible: false, media: [] };
    const fetchMock = stubFetch([visibleIoc, hiddenPersonal]);
    const { container } = render(<PortfolioPage />);

    await screen.findByText(IOC_PROJECT.name);
    const tablist = screen.getByRole('tablist', { name: 'Lọc dự án theo trạng thái hiển thị' });
    const allTab = within(tablist).getByRole('tab', { name: 'Tất cả (2)' });
    const visibleTab = within(tablist).getByRole('tab', { name: 'Công khai (1)' });
    const hiddenTab = within(tablist).getByRole('tab', { name: 'Đang ẩn (1)' });

    allTab.focus();
    fireEvent.keyDown(allTab, { key: 'End' });
    expect(hiddenTab).toHaveAttribute('aria-selected', 'true');
    expect(hiddenTab).toHaveFocus();

    fireEvent.keyDown(hiddenTab, { key: 'ArrowLeft' });
    expect(visibleTab).toHaveAttribute('aria-selected', 'true');
    expect(visibleTab).toHaveFocus();

    const cards = container.querySelectorAll('li.hs-portfolio-card');
    expect(cards).toHaveLength(1);
    expect(cards[0]).toHaveAttribute('draggable', 'false');
    fireEvent.drop(cards[0], { dataTransfer: { getData: () => '1' } });
    expect(
      (fetchMock.mock.calls as readonly FetchCall[]).filter(([url]) =>
        String(url).includes('/order'),
      ),
    ).toHaveLength(0);

    fireEvent.keyDown(visibleTab, { key: 'Home' });
    expect(allTab).toHaveAttribute('aria-selected', 'true');
    expect(allTab).toHaveFocus();
  });

  it('accepts an exact 5 MB (5242880 B) image for preview while rejecting 5242881 B', async () => {
    stubFetch([{ ...PERSONAL_PROJECT, media: [] }]);
    const { container } = render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    const exact5Mb = new File([new Uint8Array(5 * 1024 * 1024)], 'exact5mb.png', {
      type: 'image/png',
    });
    fireEvent.change(input, { target: { files: [exact5Mb] } });
    expect(screen.getByAltText('Xem trước ảnh exact5mb.png')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tải lên' })).toBeEnabled();

    const over5Mb = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'over5mb.png', {
      type: 'image/png',
    });
    fireEvent.change(input, { target: { files: [over5Mb] } });
    expect(screen.getByRole('alert')).toHaveTextContent('tối đa 5 MB');
    expect(screen.queryByAltText(/Xem trước ảnh/)).not.toBeInTheDocument();
  });

  it('ignores drops with empty, negative, non-integer, out-of-bounds, or same-index text/plain without calling reorderPortfolio or showing an error', async () => {
    const fetchMock = stubFetch();
    const { container } = render(<PortfolioPage />);

    await screen.findByText(PERSONAL_PROJECT.name);
    await waitForPortfolioImages(5);
    const cards = container.querySelectorAll('li.hs-portfolio-card');
    expect(cards).toHaveLength(2);

    for (const payload of ['', '   ', '-1', '1.5', '99', '0']) {
      fireEvent.drop(cards[0], { dataTransfer: { getData: () => payload } });
    }
    for (const payload of ['', '99', '1']) {
      fireEvent.drop(cards[1], { dataTransfer: { getData: () => payload } });
    }

    expect(
      (fetchMock.mock.calls as readonly FetchCall[]).filter(([url]) =>
        String(url).includes('/order'),
      ),
    ).toHaveLength(0);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps "Thêm dự án" mounted without aria-hidden and restores focus across Escape, X, backdrop, Huỷ, and Save (F1)', async () => {
    let projectsState: PortfolioProject[] = [{ ...PERSONAL_PROJECT, media: [] }];
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/api/v1/profiles/me/portfolio') && init?.method === 'POST') {
          const body = JSON.parse(String(init.body)) as PortfolioProjectPayload;
          const created: PortfolioProject = {
            ...PERSONAL_PROJECT,
            id: 99,
            name: body.name,
            media: [],
          };
          projectsState = [...projectsState, created];
          return Promise.resolve(jsonResponse(created, 201));
        }
        if (url.endsWith('/api/v1/profiles/me/portfolio')) {
          return Promise.resolve(jsonResponse(projectsState));
        }
        return Promise.resolve(jsonResponse({}));
      }),
    );

    const { container } = render(<PortfolioPage />);
    const addBtn = await screen.findByRole('button', { name: 'Thêm dự án' });
    const pageSection = container.querySelector('section[aria-label="Portfolio"]');
    expect(pageSection).not.toBeNull();

    // 1) Escape
    addBtn.focus();
    fireEvent.click(addBtn);
    const dialog1 = screen.getByRole('dialog', { name: 'Thêm dự án' });
    expect(addBtn).toBeInTheDocument();
    expect(pageSection).not.toHaveAttribute('aria-hidden');
    expect(dialog1).toHaveAttribute('tabindex', '-1');
    expect(dialog1.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(addBtn).toHaveFocus();

    // 2) Close X button
    addBtn.focus();
    fireEvent.click(addBtn);
    const dialog2 = screen.getByRole('dialog', { name: 'Thêm dự án' });
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Đóng hộp thoại thêm dự án' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(addBtn).toHaveFocus();

    // 3) Backdrop click
    addBtn.focus();
    fireEvent.click(addBtn);
    const dialog3 = screen.getByRole('dialog', { name: 'Thêm dự án' });
    const backdrop = dialog3.closest('.rj-dialog-backdrop') as HTMLElement;
    fireEvent.click(backdrop);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(addBtn).toHaveFocus();

    // 4) Huỷ button
    addBtn.focus();
    fireEvent.click(addBtn);
    const dialog4 = screen.getByRole('dialog', { name: 'Thêm dự án' });
    fireEvent.click(within(dialog4).getByRole('button', { name: 'Huỷ' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(addBtn).toHaveFocus();

    // 5) Successful Save
    addBtn.focus();
    fireEvent.click(addBtn);
    const dialog5 = screen.getByRole('dialog', { name: 'Thêm dự án' });
    fireEvent.change(within(dialog5).getByLabelText('Tên dự án'), {
      target: { value: 'Dự án mới thêm' },
    });
    fireEvent.click(within(dialog5).getByRole('button', { name: 'Thêm dự án' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByText('Dự án mới thêm')).toBeInTheDocument();
      expect(addBtn).toHaveFocus();
    });
  });

  it('restores focus after Edit Save and falls back to active tab when edited project leaves filter (F1)', async () => {
    let projectState: PortfolioProject = { ...PERSONAL_PROJECT, visible: true, media: [] };
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (
          url.endsWith(`/api/v1/profiles/me/portfolio/${PERSONAL_PROJECT.id}`) &&
          init?.method === 'PUT'
        ) {
          const body = JSON.parse(String(init.body)) as PortfolioProjectPayload;
          projectState = {
            ...projectState,
            name: body.name,
            role: body.role,
            visible: body.visible,
          };
          return Promise.resolve(jsonResponse(projectState));
        }
        if (url.endsWith('/api/v1/profiles/me/portfolio')) {
          return Promise.resolve(jsonResponse([projectState]));
        }
        return Promise.resolve(jsonResponse({}));
      }),
    );

    render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);

    // Save on ALL tab -> stays in list -> restores to Sửa
    const editBtn = screen.getByRole('button', { name: 'Sửa' });
    editBtn.focus();
    fireEvent.click(editBtn);
    const dialog = screen.getByRole('dialog', { name: 'Sửa dự án' });
    fireEvent.change(within(dialog).getByLabelText('Vai trò'), {
      target: { value: 'Tech Lead' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu dự án' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByText('Tech Lead')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sửa' })).toHaveFocus();
    });

    // Switch to VISIBLE tab, edit visible -> false -> card unmounts -> focus falls back to active VISIBLE tab
    const visibleTab = screen.getByRole('tab', { name: 'Công khai (1)' });
    fireEvent.click(visibleTab);
    const editOnVisible = screen.getByRole('button', { name: 'Sửa' });
    editOnVisible.focus();
    fireEvent.click(editOnVisible);
    const dialogVisible = screen.getByRole('dialog', { name: 'Sửa dự án' });
    fireEvent.click(
      within(dialogVisible).getByLabelText('Hiển thị dự án trên portfolio công khai'),
    );
    fireEvent.click(within(dialogVisible).getByRole('button', { name: 'Lưu dự án' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByText('Chưa có dự án công khai.')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Công khai (0)' })).toHaveFocus();
    });
  });

  it('restores focus after Project Delete cancel paths and moves focus deterministically after deletion (F1)', async () => {
    const p1: PortfolioProject = { ...PERSONAL_PROJECT, id: 10, name: 'Dự án 1', media: [] };
    const p2: PortfolioProject = { ...PERSONAL_PROJECT, id: 20, name: 'Dự án 2', media: [] };
    const p3: PortfolioProject = { ...PERSONAL_PROJECT, id: 30, name: 'Dự án 3', media: [] };
    let projectsState: PortfolioProject[] = [p1, p2, p3];

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (init?.method === 'DELETE') {
          const id = Number(url.split('/').pop());
          projectsState = projectsState.filter((p) => p.id !== id);
          return Promise.resolve(new Response(null, { status: 204 }));
        }
        if (url.endsWith('/api/v1/profiles/me/portfolio')) {
          return Promise.resolve(jsonResponse(projectsState));
        }
        return Promise.resolve(jsonResponse({}));
      }),
    );

    render(<PortfolioPage />);
    await screen.findByText('Dự án 2');

    // Escape / X / backdrop / Huỷ on delete dialog restores focus to triggering Xoá button
    const getCards = () => screen.getAllByTestId('portfolio-card');
    const triggerDeleteMiddle = within(getCards()[1]).getByRole('button', { name: 'Xoá' });
    triggerDeleteMiddle.focus();
    fireEvent.click(triggerDeleteMiddle);
    expect(screen.getByRole('dialog', { name: 'Xác nhận xoá dự án' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(triggerDeleteMiddle).toHaveFocus();

    fireEvent.click(triggerDeleteMiddle);
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Xác nhận xoá dự án' })).getByRole('button', {
        name: 'Đóng hộp thoại xác nhận xoá dự án',
      }),
    );
    expect(triggerDeleteMiddle).toHaveFocus();

    fireEvent.click(triggerDeleteMiddle);
    const backdrop = screen
      .getByRole('dialog', { name: 'Xác nhận xoá dự án' })
      .closest('.rj-dialog-backdrop') as HTMLElement;
    fireEvent.click(backdrop);
    expect(triggerDeleteMiddle).toHaveFocus();

    // Confirm delete middle project (Dự án 2) -> focuses next project's (Dự án 3) Sửa button
    fireEvent.click(triggerDeleteMiddle);
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Xác nhận xoá dự án' })).getByRole('button', {
        name: 'Xác nhận xoá',
      }),
    );
    await waitFor(() => {
      expect(screen.queryByText('Dự án 2')).not.toBeInTheDocument();
      expect(within(getCards()[1]).getByRole('button', { name: 'Sửa' })).toHaveFocus();
    });

    // Confirm delete last project (Dự án 3) -> focuses previous project's (Dự án 1) Sửa button
    const triggerDeleteLast = within(getCards()[1]).getByRole('button', { name: 'Xoá' });
    triggerDeleteLast.focus();
    fireEvent.click(triggerDeleteLast);
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Xác nhận xoá dự án' })).getByRole('button', {
        name: 'Xác nhận xoá',
      }),
    );
    await waitFor(() => {
      expect(screen.queryByText('Dự án 3')).not.toBeInTheDocument();
      expect(within(getCards()[0]).getByRole('button', { name: 'Sửa' })).toHaveFocus();
    });

    // Confirm delete only remaining project (Dự án 1) -> focuses Thêm dự án button
    const triggerDeleteOnly = within(getCards()[0]).getByRole('button', { name: 'Xoá' });
    triggerDeleteOnly.focus();
    fireEvent.click(triggerDeleteOnly);
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Xác nhận xoá dự án' })).getByRole('button', {
        name: 'Xác nhận xoá',
      }),
    );
    await waitFor(() => {
      expect(screen.queryByText('Dự án 1')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Thêm dự án' })).toHaveFocus();
    });
  });

  it('restores focus onto the moved project button or opposite boundary button after reorder (F2)', async () => {
    const p1: PortfolioProject = { ...PERSONAL_PROJECT, id: 11, name: 'Alpha', media: [] };
    const p2: PortfolioProject = { ...PERSONAL_PROJECT, id: 22, name: 'Beta', media: [] };
    const p3: PortfolioProject = { ...PERSONAL_PROJECT, id: 33, name: 'Gamma', media: [] };
    let projectsState: PortfolioProject[] = [p1, p2, p3];

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/api/v1/profiles/me/portfolio/order') && init?.method === 'PUT') {
          const ids = JSON.parse(String(init.body)) as number[];
          projectsState = ids
            .map((id) => projectsState.find((p) => p.id === id))
            .filter((p): p is PortfolioProject => Boolean(p));
          return Promise.resolve(jsonResponse(projectsState));
        }
        if (url.endsWith('/api/v1/profiles/me/portfolio')) {
          return Promise.resolve(jsonResponse(projectsState));
        }
        return Promise.resolve(jsonResponse({}));
      }),
    );

    render(<PortfolioPage />);
    await screen.findByText('Gamma');

    // 1) Alpha (index 0) clicks Xuống -> moves to index 1 (middle) -> stays on Alpha's Xuống
    const alphaDown = screen.getByRole('button', { name: 'Đưa Alpha xuống sau' });
    alphaDown.focus();
    fireEvent.click(alphaDown);
    await waitFor(() => {
      expect(screen.getAllByTestId('portfolio-card')[1]).toHaveTextContent('Alpha');
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Đưa Alpha xuống sau' }),
      );
    });

    // 2) Alpha (index 1) clicks Xuống -> moves to index 2 (last) -> Xuống is disabled -> lands on Alpha's Lên
    fireEvent.click(screen.getByRole('button', { name: 'Đưa Alpha xuống sau' }));
    await waitFor(() => {
      expect(screen.getAllByTestId('portfolio-card')[2]).toHaveTextContent('Alpha');
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Đưa Alpha lên trước' }),
      );
    });

    // 3) Beta (index 0) & Alpha (index 2): move Gamma (index 1) Lên -> moves to index 0 -> Lên disabled -> lands on Gamma's Xuống
    const gammaUp = screen.getByRole('button', { name: 'Đưa Gamma lên trước' });
    gammaUp.focus();
    fireEvent.click(gammaUp);
    await waitFor(() => {
      expect(screen.getAllByTestId('portfolio-card')[0]).toHaveTextContent('Gamma');
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Đưa Gamma xuống sau' }),
      );
    });
  });

  it('restores focus onto the moved image control or opposite boundary control after image reorder and cover set (F2)', async () => {
    let projectState: PortfolioProject = {
      ...PERSONAL_PROJECT,
      media: [
        { id: 101, type: 'IMAGE', url: '/api/v1/files/101', caption: null, sortOrder: 0 },
        { id: 102, type: 'IMAGE', url: '/api/v1/files/102', caption: null, sortOrder: 1 },
        { id: 103, type: 'IMAGE', url: '/api/v1/files/103', caption: null, sortOrder: 2 },
      ],
    };

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/media/order') && init?.method === 'PUT') {
        const ids = JSON.parse(String(init.body)) as number[];
        projectState = {
          ...projectState,
          media: ids
            .map((id, idx) => {
              const found = projectState.media.find((m) => m.id === id);
              return found ? { ...found, sortOrder: idx } : null;
            })
            .filter((m): m is PortfolioProject['media'][number] => Boolean(m)),
        };
        return Promise.resolve(jsonResponse(projectState));
      }
      if (url.endsWith('/api/v1/profiles/me/portfolio')) {
        return Promise.resolve(jsonResponse([projectState]));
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

    const getOrderCalls = () =>
      (fetchMock.mock.calls as readonly FetchCall[]).filter(
        ([url, init]) => String(url).endsWith('/media/order') && init?.method === 'PUT',
      );

    render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    await waitForPortfolioImages(4);

    // 1) Image 2 (id 102) clicks Xuống -> moves to last (index 2, "Ảnh 3") -> lands on Lên of that image
    const img2Down = screen.getByRole('button', { name: 'Đưa ảnh 2 xuống sau' });
    img2Down.focus();
    fireEvent.click(img2Down);
    await waitFor(() => {
      expect(getOrderCalls()).toHaveLength(1);
      expect(screen.getByRole('button', { name: 'Đưa ảnh 3 lên trước' })).toBeEnabled();
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Đưa ảnh 3 lên trước' }),
      );
    });
    expect(JSON.parse(String(getOrderCalls()[0]?.[1]?.body))).toEqual([101, 103, 102]);

    // 2) Image 2 (id 103, currently at index 1) clicks Lên -> moves to index 0 -> lands on Xuống of Ảnh 1
    const img2Up = screen.getByRole('button', { name: 'Đưa ảnh 2 lên trước' });
    img2Up.focus();
    fireEvent.click(img2Up);
    await waitFor(() => {
      expect(getOrderCalls()).toHaveLength(2);
      expect(screen.getByRole('button', { name: 'Đưa ảnh 1 xuống sau' })).toBeEnabled();
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Đưa ảnh 1 xuống sau' }),
      );
    });
    expect(JSON.parse(String(getOrderCalls()[1]?.[1]?.body))).toEqual([103, 101, 102]);

    // 3) Image 3 (id 102, at index 2) clicks Đặt làm ảnh bìa -> moves to index 0 -> lands on Xuống of Ảnh 1
    const setCoverBtn = screen.getByRole('button', { name: 'Đặt ảnh 3 làm ảnh bìa' });
    setCoverBtn.focus();
    fireEvent.click(setCoverBtn);
    await waitFor(() => {
      expect(getOrderCalls()).toHaveLength(3);
      expect(screen.getByRole('button', { name: 'Đưa ảnh 1 xuống sau' })).toBeEnabled();
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Đưa ảnh 1 xuống sau' }),
      );
    });
    expect(JSON.parse(String(getOrderCalls()[2]?.[1]?.body))).toEqual([102, 103, 101]);
    await waitForPortfolioImages(4);
  });

  it('restores focus to the triggering control when reorder or cover API fails (F2)', async () => {
    const projectState: PortfolioProject = {
      ...PERSONAL_PROJECT,
      media: [
        { id: 101, type: 'IMAGE', url: '/api/v1/files/101', caption: null, sortOrder: 0 },
        { id: 102, type: 'IMAGE', url: '/api/v1/files/102', caption: null, sortOrder: 1 },
      ],
    };
    const secondProject: PortfolioProject = { ...IOC_PROJECT, id: 1, media: [] };

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/order') && init?.method === 'PUT') {
          return Promise.resolve(jsonResponse({ code: 'INTERNAL_ERROR', message: 'fail' }, 500));
        }
        if (url.endsWith('/api/v1/profiles/me/portfolio')) {
          return Promise.resolve(jsonResponse([secondProject, projectState]));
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
      }),
    );

    render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    await waitForPortfolioImages(3);

    const moveProjectDown = screen.getByRole('button', {
      name: `Đưa ${IOC_PROJECT.name} xuống sau`,
    });
    moveProjectDown.focus();
    fireEvent.click(moveProjectDown);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(moveProjectDown).toBeEnabled();
      expect(moveProjectDown).toHaveFocus();
    });

    const setCoverBtn = screen.getByRole('button', { name: 'Đặt ảnh 2 làm ảnh bìa' });
    setCoverBtn.focus();
    fireEvent.click(setCoverBtn);
    await waitFor(() => {
      expect(setCoverBtn).toBeEnabled();
      expect(setCoverBtn).toHaveFocus();
    });
  });

  it('does not leak stale move focus after fast microtask rejection or steal focus from another control/dialog (F2)', async () => {
    const projectWithImages: PortfolioProject = {
      ...PERSONAL_PROJECT,
      media: [
        { id: 101, type: 'IMAGE', url: '/api/v1/files/101', caption: null, sortOrder: 0 },
        { id: 102, type: 'IMAGE', url: '/api/v1/files/102', caption: null, sortOrder: 1 },
      ],
    };
    const firstProject: PortfolioProject = { ...IOC_PROJECT, id: 1, media: [] };
    let resolveDeferredOrder: ((res: Response) => void) | null = null;
    let mediaCallCount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/media/order') && init?.method === 'PUT') {
          mediaCallCount += 1;
          if (mediaCallCount === 1) {
            return new Promise<Response>((resolve) => {
              resolveDeferredOrder = resolve;
            });
          }
          return Promise.resolve(jsonResponse({ code: 'INTERNAL_ERROR', message: 'fail' }, 500));
        }
        if (url.endsWith('/order') && init?.method === 'PUT') {
          return Promise.resolve(jsonResponse({ code: 'INTERNAL_ERROR', message: 'fail' }, 500));
        }
        if (url.endsWith('/api/v1/profiles/me/portfolio')) {
          return Promise.resolve(jsonResponse([firstProject, projectWithImages]));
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
      }),
    );

    render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    await waitForPortfolioImages(3);

    // 1) Fast microtask rejection on project move must clear pending move focus immediately
    const moveProjectDown = screen.getByRole('button', {
      name: `Đưa ${IOC_PROJECT.name} xuống sau`,
    });
    moveProjectDown.focus();
    fireEvent.click(moveProjectDown);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(moveProjectDown).toHaveFocus();
    });

    // 2) Subsequent deferred image cover failure must keep focus on setCoverBtn (never stolen by stale project move)
    const setCoverBtn = screen.getByRole('button', { name: 'Đặt ảnh 2 làm ảnh bìa' });
    setCoverBtn.focus();
    fireEvent.click(setCoverBtn);
    await waitFor(() => {
      expect(setCoverBtn).toBeDisabled();
    });
    await act(async () => {
      resolveDeferredOrder?.(jsonResponse({ code: 'INTERNAL_ERROR', message: 'fail' }, 500));
    });
    await waitFor(() => {
      expect(setCoverBtn).toBeEnabled();
      expect(setCoverBtn).toHaveFocus();
    });

    // 3) Focus-steal guard: when another enabled control (filter tab) claims focus before completion, neither page nor image reorder steals it
    const allTab = screen.getByRole('tab', { name: /Tất cả/ });
    fireEvent.click(moveProjectDown);
    allTab.focus();
    await waitFor(() => {
      expect(moveProjectDown).toBeEnabled();
    });
    expect(allTab).toHaveFocus();

    fireEvent.click(setCoverBtn);
    allTab.focus();
    await waitFor(() => {
      expect(setCoverBtn).toBeEnabled();
    });
    expect(allTab).toHaveFocus();
  });

  it('wires full ARIA tabs (hs-portfolio-tabs, aria-controls, role="tabpanel", aria-labelledby) (F5)', async () => {
    stubFetch([{ ...IOC_PROJECT, media: [] }]);
    render(<PortfolioPage />);
    await screen.findByText(IOC_PROJECT.name);

    const tablist = screen.getByRole('tablist', { name: 'Lọc dự án theo trạng thái hiển thị' });
    expect(tablist).toHaveClass('rj-tabs', 'hs-portfolio-tabs');

    const tabs = within(tablist).getAllByRole('tab');
    const panel = screen.getByRole('tabpanel');
    const panelId = panel.getAttribute('id');
    expect(panelId).toBeTruthy();

    for (const tab of tabs) {
      expect(tab).toHaveAttribute('aria-controls', panelId!);
      expect(tab.id).toBeTruthy();
    }

    expect(panel).toHaveAttribute('aria-labelledby', tabs[0].id);

    fireEvent.click(tabs[1]);
    expect(panel).toHaveAttribute('aria-labelledby', tabs[1].id);

    fireEvent.click(tabs[2]);
    expect(panel).toHaveAttribute('aria-labelledby', tabs[2].id);
  });

  it('confirms image deletion inside a portaled .rj-dialog with focus trap, cancel restoration, and post-delete focus (F7)', async () => {
    let projectState: PortfolioProject = {
      ...PERSONAL_PROJECT,
      media: [
        { id: 201, type: 'IMAGE', url: '/api/v1/files/201', caption: null, sortOrder: 0 },
        { id: 202, type: 'IMAGE', url: '/api/v1/files/202', caption: null, sortOrder: 1 },
        { id: 203, type: 'IMAGE', url: '/api/v1/files/203', caption: null, sortOrder: 2 },
      ],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/media/') && init?.method === 'DELETE') {
          const mediaId = Number(url.split('/').pop());
          projectState = {
            ...projectState,
            media: projectState.media.filter((m) => m.id !== mediaId),
          };
          return Promise.resolve(new Response(null, { status: 204 }));
        }
        if (url.endsWith('/api/v1/profiles/me/portfolio')) {
          return Promise.resolve(jsonResponse([projectState]));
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
      }),
    );

    render(<PortfolioPage />);
    await screen.findByText(PERSONAL_PROJECT.name);
    await waitForPortfolioImages(4);

    // 1) Open delete dialog for image 2 -> portaled .rj-dialog.rj-unsaved-dialog, initial focus on "Giữ ảnh"
    const delImg2Btn = screen.getByRole('button', { name: 'Xoá ảnh 2' });
    delImg2Btn.focus();
    fireEvent.click(delImg2Btn);

    const dialog = screen.getByRole('dialog', { name: 'Xác nhận xoá ảnh' });
    expect(dialog).toHaveClass('rj-dialog', 'rj-unsaved-dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('tabindex', '-1');
    expect(dialog.closest('.rj-dialog-backdrop')?.parentElement).toBe(document.body);
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

    const keepBtn = within(dialog).getByRole('button', { name: 'Giữ ảnh' });
    const closeBtn = within(dialog).getByRole('button', {
      name: 'Đóng hộp thoại xác nhận xoá ảnh',
    });
    const confirmBtn = within(dialog).getByRole('button', { name: 'Xác nhận xoá ảnh 2' });
    expect(keepBtn).toHaveFocus();

    // Tab trap cycles within dialog
    closeBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(confirmBtn).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(closeBtn).toHaveFocus();

    // Cancel via Escape, X, backdrop, Giữ ảnh all return focus to triggering "Xoá ảnh 2"
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBeNull();
    expect(delImg2Btn).toHaveFocus();

    fireEvent.click(delImg2Btn);
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Đóng hộp thoại xác nhận xoá ảnh',
      }),
    );
    expect(delImg2Btn).toHaveFocus();

    fireEvent.click(delImg2Btn);
    fireEvent.click(screen.getByRole('dialog').closest('.rj-dialog-backdrop') as HTMLElement);
    expect(delImg2Btn).toHaveFocus();

    fireEvent.click(delImg2Btn);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Giữ ảnh' }));
    expect(delImg2Btn).toHaveFocus();

    // 2) Confirm delete image 2 (middle) -> next image (now Ảnh 2) Xoá ảnh button gets focus
    fireEvent.click(delImg2Btn);
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Xác nhận xoá ảnh 2' }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Thêm ảnh (2/6)' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Xoá ảnh 2' })).toHaveFocus();
    });

    // 3) Delete last image (Ảnh 2) -> previous image (Ảnh 1) Xoá ảnh button gets focus
    const delLast = screen.getByRole('button', { name: 'Xoá ảnh 2' });
    delLast.focus();
    fireEvent.click(delLast);
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Xác nhận xoá ảnh 2' }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Thêm ảnh (1/6)' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Xoá ảnh 1' })).toHaveFocus();
    });

    // 4) Delete remaining image (Ảnh 1) -> "Thêm ảnh (0/6)" gets focus
    const delOnly = screen.getByRole('button', { name: 'Xoá ảnh 1' });
    delOnly.focus();
    fireEvent.click(delOnly);
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Xác nhận xoá ảnh 1' }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Thêm ảnh (0/6)' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Thêm ảnh (0/6)' })).toHaveFocus();
    });
  });

  it('displays dd/MM/yyyy dates, standardized link labels, compact empty cover, and hidden file input (F8a-e)', async () => {
    const ongoingNoImageProject: PortfolioProject = {
      ...PERSONAL_PROJECT,
      id: 40,
      startDate: '2026-05-01',
      endDate: null,
      media: [],
    };
    stubFetch([IOC_PROJECT, ongoingNoImageProject]);
    const { container } = render(<PortfolioPage />);

    await screen.findByText(IOC_PROJECT.name);
    await waitForPortfolioImages(2);

    // F8a & F8d: up/down arrows on Lên/Xuống and plus icon on Thêm dự án
    const addProjectBtn = screen.getByRole('button', { name: 'Thêm dự án' });
    expect(addProjectBtn.querySelectorAll('svg line')).toHaveLength(2);
    expect(addProjectBtn.querySelector('svg path')).toBeNull();
    const moveUpBtn = screen.getByRole('button', { name: `Đưa ${IOC_PROJECT.name} lên trước` });
    const moveDownBtn = screen.getByRole('button', { name: `Đưa ${IOC_PROJECT.name} xuống sau` });
    expect(moveUpBtn.querySelector('svg polyline')).toHaveAttribute('points', '5 12 12 5 19 12');
    expect(moveDownBtn.querySelector('svg polyline')).toHaveAttribute('points', '19 12 12 19 5 12');

    // F8b: dd/MM/yyyy dates
    expect(screen.getByText('01/09/2026 – 15/12/2026')).toBeInTheDocument();
    expect(screen.getByText('01/05/2026 – Hiện tại')).toBeInTheDocument();

    // F8c: standardized link labels
    expect(screen.getAllByRole('link', { name: 'Mã nguồn' })).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Xem demo' })).toHaveAttribute(
      'href',
      PERSONAL_PROJECT.demoUrl,
    );
    expect(screen.queryByRole('link', { name: 'Repository' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Demo' })).not.toBeInTheDocument();

    // F8e: compact 0-image state with .hs-portfolio-card--no-cover and "Chưa có ảnh" (no .hs-cover / .hs-order-chip)
    const cards = screen.getAllByTestId('portfolio-card');
    expect(cards[0]).not.toHaveClass('hs-portfolio-card--no-cover');
    expect(cards[0].querySelector('.hs-cover')).not.toBeNull();
    expect(within(cards[0]).queryByText('Chưa có ảnh')).not.toBeInTheDocument();

    expect(cards[1]).toHaveClass('hs-portfolio-card--no-cover');
    expect(cards[1].querySelector('.hs-cover')).toBeNull();
    expect(cards[1].querySelector('.hs-order-chip')).toBeNull();
    expect(within(cards[1]).getByText('#2')).toBeInTheDocument();
    expect(within(cards[1]).getByText('Chưa có ảnh')).toBeInTheDocument();

    // F8e: hidden attribute on file inputs
    const fileInputs = container.querySelectorAll('input[type="file"]');
    expect(fileInputs.length).toBe(2);
    for (const input of fileInputs) {
      expect(input).toHaveAttribute('hidden');
    }
  });
});
