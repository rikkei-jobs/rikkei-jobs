import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../shared/api/auth';
import { resetMotionRegistry } from '../../../shared/utils/motion';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import * as staffApi from '../api/staffProfileReviewApi';
import type { StaffProfilePage, StaffProfilePreview } from '../api/staffProfileReviewTypes';
import { StaffProfileReviewPage } from '../pages/StaffProfileReviewPage';

const staffUser: UserDto = {
  id: 7,
  email: 'staff1@rikkeijobs.test',
  fullName: 'Hoàng Thu Hà',
  role: 'STAFF',
  companyId: null,
  status: 'ACTIVE',
  mustChangePassword: false,
};

const queuePage: StaffProfilePage = {
  items: [
    {
      userId: 1,
      fullName: 'Nguyễn Văn An',
      classCode: 'KS25-CNTT1',
      courseName: 'K25',
      submittedAt: '2026-12-08T02:00:00Z',
      rejectedTimes: 0,
    },
    {
      userId: 3,
      fullName: 'Lê Minh Châu',
      classCode: 'KS25-CNTT2',
      courseName: 'K25',
      submittedAt: '2026-12-09T02:00:00Z',
      rejectedTimes: 1,
    },
  ],
  page: 1,
  size: 20,
  totalItems: 2,
  totalPages: 1,
};

function previewFor(userId: number): StaffProfilePreview {
  return {
    userId,
    fullName: userId === 1 ? 'Nguyễn Văn An' : 'Lê Minh Châu',
    dob: '2003-04-12',
    gender: 'MALE',
    headline: 'Lập trình viên Backend',
    summary: 'Sinh viên kỹ sư phần mềm.',
    program: 'Kỹ sư phần mềm',
    classCode: userId === 1 ? 'KS25-CNTT1' : 'KS25-CNTT2',
    courseName: 'K25',
    avatarUrl: null,
    visibility: 'PENDING',
    visibleToRecruiters: false,
    submittedAt: '2026-12-08T02:00:00Z',
    rejectedTimes: userId === 3 ? 1 : 0,
    skills: [
      {
        skill: { id: 1, code: 'JAVA', name: 'Java', group: 'Backend' },
        verifiedScore: 80,
        selfScore: 60,
        level: 'ADVANCED',
        evidences: [],
      },
    ],
    educations: [],
    certificates: [],
    edits: [],
  };
}

async function findApproveButton() {
  return screen.findByRole('button', { name: /Duyệt hồ sơ/ }, { timeout: 3000 });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AuthProvider initialToken="jwt" initialUser={staffUser}>
        <StaffProfileReviewPage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('StaffProfileReviewPage (HS-06)', () => {
  beforeEach(() => {
    vi.spyOn(staffApi, 'fetchStaffQueue').mockResolvedValue(queuePage);
    vi.spyOn(staffApi, 'fetchStaffPreview').mockImplementation(async (userId: number) =>
      previewFor(userId),
    );
    vi.spyOn(staffApi, 'approveStaffProfile').mockResolvedValue({});
    vi.spyOn(staffApi, 'rejectStaffProfile').mockResolvedValue({});
    vi.spyOn(staffApi, 'editStaffSelfDeclared').mockImplementation(async (userId: number) => ({
      ...previewFor(userId),
      summary: 'Giới thiệu đã sửa',
      edits: [
        {
          id: 9,
          field: 'SUMMARY',
          oldValue: 'Sinh viên kỹ sư phần mềm.',
          newValue: 'Giới thiệu đã sửa',
          reason: 'Làm rõ trọng tâm',
          staffId: 7,
          createdAt: '2026-12-10T02:00:00Z',
        },
      ],
    }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetMotionRegistry();
    resetScrollLockForTests();
  });

  it('shows the pending queue oldest-first with class, Vietnamese metadata, and zero contacts', async () => {
    renderPage();
    await findApproveButton();
    expect(screen.getAllByText('Nguyễn Văn An').length).toBeGreaterThan(0);
    expect(screen.getByText('Lê Minh Châu')).toBeTruthy();
    expect(screen.getAllByText('KS25-CNTT1').length).toBeGreaterThan(0);
    expect(screen.getByText('12/04/2003')).toBeTruthy();
    expect(screen.getByText('Nam')).toBeTruthy();
    expect(screen.getByText('Đang chờ duyệt')).toBeTruthy();
    expect(screen.getByText('Đã che theo quy tắc bảo vệ thông tin liên hệ')).toBeTruthy();
    expect(document.body.textContent).not.toContain('@rikkeijobs.test');
    expect(document.body.textContent).not.toContain('0901234567');
  });

  it('requires a reason to reject, validates max 500 chars, and advances to the next candidate', async () => {
    vi.mocked(staffApi.fetchStaffQueue)
      .mockResolvedValueOnce(queuePage)
      .mockResolvedValueOnce({
        items: [queuePage.items[1]],
        page: 1,
        size: 20,
        totalItems: 1,
        totalPages: 1,
      });

    renderPage();
    await findApproveButton();

    fireEvent.click(screen.getByRole('button', { name: /Trả lại hồ sơ/ }));
    const confirm = await screen.findByRole('button', { name: /Xác nhận/ });
    fireEvent.click(confirm);
    expect(await screen.findByText('Vui lòng nhập lý do.')).toBeTruthy();
    expect(staffApi.rejectStaffProfile).not.toHaveBeenCalled();

    const reasonInput = screen.getByPlaceholderText('Nhập lý do bắt buộc');
    fireEvent.change(reasonInput, { target: { value: 'a'.repeat(501) } });
    fireEvent.click(confirm);
    expect(await screen.findByText('Lý do không được vượt quá 500 ký tự.')).toBeTruthy();
    expect(staffApi.rejectStaffProfile).not.toHaveBeenCalled();

    fireEvent.change(reasonInput, {
      target: { value: 'Bổ sung mô tả dự án' },
    });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(staffApi.rejectStaffProfile).toHaveBeenCalledWith(1, 'Bổ sung mô tả dự án'),
    );

    const statusBanner = await screen.findByRole('status');
    await waitFor(() => expect(statusBanner.textContent).toContain('Đã trả lại hồ sơ'));
    await waitFor(() => expect(document.activeElement).toBe(statusBanner));
    await waitFor(() =>
      expect(staffApi.fetchStaffPreview).toHaveBeenCalledWith(3, expect.anything()),
    );
  });

  it('approves, prevents rapid double-click, and advances to the next candidate with status focus', async () => {
    let resolveApprove: () => void = () => {};
    vi.mocked(staffApi.approveStaffProfile).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveApprove = () => resolve({});
        }),
    );
    vi.mocked(staffApi.fetchStaffQueue)
      .mockResolvedValueOnce(queuePage)
      .mockResolvedValueOnce({
        items: [queuePage.items[1]],
        page: 1,
        size: 20,
        totalItems: 1,
        totalPages: 1,
      });

    renderPage();
    const approveBtn = await findApproveButton();
    fireEvent.click(approveBtn);
    fireEvent.click(approveBtn);
    expect(staffApi.approveStaffProfile).toHaveBeenCalledTimes(1);

    resolveApprove();
    const statusBanner = await screen.findByRole('status');
    await waitFor(() => expect(statusBanner.textContent).toContain('Đã duyệt hồ sơ'));
    await waitFor(() => expect(document.activeElement).toBe(statusBanner));
    await waitFor(() => expect(staffApi.fetchStaffQueue).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(staffApi.fetchStaffPreview).toHaveBeenCalledWith(3, expect.anything()),
    );
  });

  it('prefills headline, summary, and self-skill dialogs, validates bounds, and renders Vietnamese edit labels', async () => {
    renderPage();
    await findApproveButton();

    // 1. Headline edit: prefill + > 200 char validation
    fireEvent.click(screen.getByRole('button', { name: /Sửa tiêu đề tự khai/ }));
    const headlineDialog = await screen.findByRole('dialog');
    const headlineInput = within(headlineDialog).getByLabelText(/Nội dung mới/) as HTMLInputElement;
    expect(headlineInput.value).toBe('Lập trình viên Backend');

    fireEvent.change(headlineInput, { target: { value: 'x'.repeat(201) } });
    fireEvent.change(within(headlineDialog).getByPlaceholderText('Nhập lý do bắt buộc'), {
      target: { value: 'Chuẩn hoá' },
    });
    fireEvent.click(within(headlineDialog).getByRole('button', { name: /Xác nhận/ }));
    expect(
      await within(headlineDialog).findByText('Tiêu đề nghề nghiệp không được vượt quá 200 ký tự.'),
    ).toBeTruthy();
    expect(staffApi.editStaffSelfDeclared).not.toHaveBeenCalled();
    fireEvent.click(within(headlineDialog).getByRole('button', { name: /Hủy/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // 2. Summary edit: prefill + > 2000 char validation + submit + Vietnamese edit label
    fireEvent.click(screen.getByRole('button', { name: /Sửa giới thiệu tự khai/ }));
    const summaryDialog = await screen.findByRole('dialog');
    const summaryInput = within(summaryDialog).getByLabelText(
      /Nội dung mới/,
    ) as HTMLTextAreaElement;
    expect(summaryInput.value).toBe('Sinh viên kỹ sư phần mềm.');

    fireEvent.change(summaryInput, { target: { value: 'y'.repeat(2001) } });
    fireEvent.change(within(summaryDialog).getByPlaceholderText('Nhập lý do bắt buộc'), {
      target: { value: 'Làm rõ trọng tâm' },
    });
    fireEvent.click(within(summaryDialog).getByRole('button', { name: /Xác nhận/ }));
    expect(
      await within(summaryDialog).findByText('Giới thiệu bản thân không được vượt quá 2000 ký tự.'),
    ).toBeTruthy();

    fireEvent.change(summaryInput, { target: { value: 'Giới thiệu đã sửa' } });
    fireEvent.click(within(summaryDialog).getByRole('button', { name: /Xác nhận/ }));
    await waitFor(() =>
      expect(staffApi.editStaffSelfDeclared).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          field: 'SUMMARY',
          value: 'Giới thiệu đã sửa',
          reason: 'Làm rõ trọng tâm',
        }),
      ),
    );
    expect(await screen.findByText(/Lịch sử sửa phần tự khai/)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Giới thiệu bản thân')).toBeTruthy();
    expect(screen.queryByText(/^SUMMARY:/)).toBeNull();

    // 3. Self skill edit: prefill + [0, 100] validation + submit with skillId
    fireEvent.click(screen.getByRole('button', { name: /Sửa tự khai/ }));
    const skillDialog = await screen.findByRole('dialog');
    const scoreInput = within(skillDialog).getByLabelText(/Nội dung mới/) as HTMLInputElement;
    expect(scoreInput.value).toBe('60');

    fireEvent.change(scoreInput, { target: { value: '120' } });
    fireEvent.change(within(skillDialog).getByPlaceholderText('Nhập lý do bắt buộc'), {
      target: { value: 'Cập nhật điểm' },
    });
    fireEvent.click(within(skillDialog).getByRole('button', { name: /Xác nhận/ }));
    expect(await within(skillDialog).findByText('Điểm tự khai phải từ 0 đến 100.')).toBeTruthy();

    fireEvent.change(scoreInput, { target: { value: '75' } });
    fireEvent.click(within(skillDialog).getByRole('button', { name: /Xác nhận/ }));
    await waitFor(() =>
      expect(staffApi.editStaffSelfDeclared).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          field: 'SELF_SKILL',
          skillId: 1,
          value: '75',
          reason: 'Cập nhật điểm',
        }),
      ),
    );
  });

  it('portals dialog to document.body, locks scroll, traps Tab/Shift+Tab, and restores trigger focus on Escape/backdrop', async () => {
    const { container } = renderPage();
    await findApproveButton();

    const rejectBtn = screen.getByRole('button', { name: /Trả lại hồ sơ/ });
    rejectBtn.focus();
    fireEvent.click(rejectBtn);

    const dialog = await screen.findByRole('dialog');
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

    const closeBtn = within(dialog).getByRole('button', { name: /Đóng hộp thoại/ });
    const confirmBtn = within(dialog).getByRole('button', { name: /Xác nhận/ });
    confirmBtn.focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);

    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(confirmBtn);

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.documentElement.hasAttribute('data-scroll-locked')).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(rejectBtn));

    // Reopen and close via backdrop click
    fireEvent.click(rejectBtn);
    const reopened = await screen.findByRole('dialog');
    const backdrop = reopened.parentElement!;
    fireEvent.click(backdrop);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(rejectBtn));
  });

  it('clears stale selectedId and preview when filtered queue has no matching or empty items, and does not client-filter server q results', async () => {
    vi.mocked(staffApi.fetchStaffQueue)
      .mockResolvedValueOnce(queuePage)
      .mockResolvedValueOnce({
        items: [
          {
            userId: 3,
            fullName: 'Le Minh Chau',
            classCode: 'KS25-CNTT2',
            courseName: 'K25',
            submittedAt: '2026-12-09T02:00:00Z',
            rejectedTimes: 1,
          },
        ],
        page: 1,
        size: 20,
        totalItems: 1,
        totalPages: 1,
      })
      .mockResolvedValueOnce({
        items: [],
        page: 1,
        size: 20,
        totalItems: 0,
        totalPages: 0,
      });

    renderPage();
    await findApproveButton();

    // Filter with accent query + class + course -> server returns accentless "Le Minh Chau" (userId 3)
    fireEvent.change(screen.getByLabelText('Tìm theo tên'), { target: { value: 'Lê' } });
    fireEvent.change(screen.getByLabelText('Lớp'), { target: { value: 'KS25-CNTT2' } });
    fireEvent.change(screen.getByLabelText('Khoá'), { target: { value: 'K25' } });
    fireEvent.click(screen.getByRole('button', { name: /^Lọc$/ }));

    await waitFor(() =>
      expect(staffApi.fetchStaffQueue).toHaveBeenCalledWith(
        expect.objectContaining({ q: 'Lê', classCode: 'KS25-CNTT2', courseName: 'K25' }),
        expect.anything(),
      ),
    );
    // Server row is kept verbatim without client-side substring filtering, and stale selectedId=1 resets to 3
    expect(await screen.findByText('Le Minh Chau')).toBeTruthy();
    await waitFor(() =>
      expect(staffApi.fetchStaffPreview).toHaveBeenCalledWith(3, expect.anything()),
    );

    // Filter yielding empty list -> selectedId becomes null and stale preview is cleared
    fireEvent.change(screen.getByLabelText('Lớp'), { target: { value: 'NONE' } });
    fireEvent.click(screen.getByRole('button', { name: /^Lọc$/ }));
    expect(await screen.findByText('Hàng chờ trống')).toBeTruthy();
    expect(screen.getByText('Chưa chọn hồ sơ')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Duyệt hồ sơ/ })).toBeNull();
  });

  it('handles 409 conflict on approve by surfacing Vietnamese error and reloading queue', async () => {
    vi.mocked(staffApi.approveStaffProfile).mockRejectedValueOnce(
      new ApiError(409, 'CONFLICT', 'Profile is not pending'),
    );

    renderPage();
    fireEvent.click(await findApproveButton());

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Trạng thái hồ sơ đã thay đổi');
    await waitFor(() => expect(staffApi.fetchStaffQueue).toHaveBeenCalledTimes(2));
  });

  it('handles 409 conflict on reject using dialog.userId, closes dialog, focuses page alert, and reloads queue without parallel preview race', async () => {
    vi.mocked(staffApi.rejectStaffProfile).mockRejectedValueOnce(
      new ApiError(409, 'CONFLICT', 'Profile already decided'),
    );
    vi.mocked(staffApi.fetchStaffQueue)
      .mockResolvedValueOnce(queuePage)
      .mockResolvedValueOnce({
        items: [queuePage.items[1]],
        page: 1,
        size: 20,
        totalItems: 1,
        totalPages: 1,
      });

    renderPage();
    await findApproveButton();
    const previewCallsBefore = vi.mocked(staffApi.fetchStaffPreview).mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: /Trả lại hồ sơ/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByPlaceholderText('Nhập lý do bắt buộc'), {
      target: { value: 'Lý do hợp lệ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Xác nhận/ }));

    await waitFor(() =>
      expect(staffApi.rejectStaffProfile).toHaveBeenCalledWith(1, 'Lý do hợp lệ'),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Trạng thái hồ sơ đã thay đổi');
    await waitFor(() => expect(document.activeElement).toBe(alert));
    await waitFor(() => expect(staffApi.fetchStaffQueue).toHaveBeenCalledTimes(2));
    // Must not refetch preview for stale targetId 1; only switches to next candidate 3 after queue reload.
    const newPreviewCalls = vi
      .mocked(staffApi.fetchStaffPreview)
      .mock.calls.slice(previewCallsBefore);
    expect(newPreviewCalls.every(([userId]) => userId !== 1)).toBe(true);
  });

  it('handles 409 conflict on self-declared edit, closes dialog, focuses page alert, and reloads queue', async () => {
    vi.mocked(staffApi.editStaffSelfDeclared).mockRejectedValueOnce(
      new ApiError(409, 'CONFLICT', 'Version conflict'),
    );
    vi.mocked(staffApi.fetchStaffQueue)
      .mockResolvedValueOnce(queuePage)
      .mockResolvedValueOnce({
        items: [queuePage.items[1]],
        page: 1,
        size: 20,
        totalItems: 1,
        totalPages: 1,
      });

    renderPage();
    await findApproveButton();
    const previewCallsBefore = vi.mocked(staffApi.fetchStaffPreview).mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: /Sửa tiêu đề tự khai/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByPlaceholderText('Nhập lý do bắt buộc'), {
      target: { value: 'Cập nhật tiêu đề' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Xác nhận/ }));

    await waitFor(() =>
      expect(staffApi.editStaffSelfDeclared).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ field: 'HEADLINE', reason: 'Cập nhật tiêu đề' }),
      ),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Trạng thái hồ sơ đã thay đổi');
    await waitFor(() => expect(document.activeElement).toBe(alert));
    await waitFor(() => expect(staffApi.fetchStaffQueue).toHaveBeenCalledTimes(2));
    const newPreviewCalls = vi
      .mocked(staffApi.fetchStaffPreview)
      .mock.calls.slice(previewCallsBefore);
    expect(newPreviewCalls.every(([userId]) => userId !== 1)).toBe(true);
  });

  it('clamps page >= 2 back to totalPages when the last item on page 2 is decided', async () => {
    const page1WithMore: StaffProfilePage = {
      items: queuePage.items,
      page: 1,
      size: 20,
      totalItems: 21,
      totalPages: 2,
    };
    const page2Single: StaffProfilePage = {
      items: [
        {
          userId: 99,
          fullName: 'Trần Văn Cuối',
          classCode: 'KS25-CNTT3',
          courseName: 'K25',
          submittedAt: '2026-12-10T02:00:00Z',
          rejectedTimes: 0,
        },
      ],
      page: 2,
      size: 20,
      totalItems: 21,
      totalPages: 2,
    };
    const page2NowEmpty: StaffProfilePage = {
      items: [],
      page: 2,
      size: 20,
      totalItems: 20,
      totalPages: 1,
    };
    const page1AfterDecision: StaffProfilePage = {
      items: queuePage.items,
      page: 1,
      size: 20,
      totalItems: 20,
      totalPages: 1,
    };

    vi.mocked(staffApi.fetchStaffQueue)
      .mockResolvedValueOnce(page1WithMore)
      .mockResolvedValueOnce(page2Single)
      .mockResolvedValueOnce(page2NowEmpty)
      .mockResolvedValueOnce(page1AfterDecision);

    renderPage();
    await findApproveButton();

    fireEvent.click(screen.getByRole('button', { name: 'Trang 2' }));
    expect(await screen.findByText('Trần Văn Cuối')).toBeTruthy();

    fireEvent.click(await findApproveButton());
    await waitFor(() =>
      expect(staffApi.fetchStaffQueue).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1 }),
        expect.anything(),
      ),
    );
    expect(screen.queryByText('Hàng chờ trống')).toBeNull();
    expect(screen.getAllByText('Nguyễn Văn An').length).toBeGreaterThan(0);
  });

  it('ignores filter form submit while queueLoading is true', async () => {
    let resolvePending: ((page: StaffProfilePage) => void) | null = null;
    vi.mocked(staffApi.fetchStaffQueue).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePending = resolve;
        }),
    );

    renderPage();
    const form = screen.getByRole('form', { name: 'Lọc hàng chờ duyệt hồ sơ' });
    fireEvent.submit(form);
    expect(staffApi.fetchStaffQueue).toHaveBeenCalledTimes(1);

    resolvePending!(queuePage);
    await findApproveButton();
  });
});
