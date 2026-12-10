import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
    classCode: 'KS25-CNTT1',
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
  return screen.findByRole('button', { name: /Duyệt hồ sơ/ });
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

  it('shows the pending queue oldest-first with class and rejection count, no contacts', async () => {
    renderPage();
    expect(await screen.findByText('Nguyễn Văn An')).toBeTruthy();
    expect(screen.getByText('Lê Minh Châu')).toBeTruthy();
    expect(screen.getAllByText('KS25-CNTT1').length).toBeGreaterThan(0);
    expect(screen.getByText('1')).toBeTruthy();
    expect(document.body.textContent).not.toContain('@rikkeijobs.test');
    expect(document.body.textContent).not.toContain('0901234567');
  });

  it('requires a reason to reject and blocks submit on empty reason', async () => {
    renderPage();
    await findApproveButton();
    fireEvent.click(screen.getByRole('button', { name: /Trả lại hồ sơ/ }));
    const confirm = await screen.findByRole('button', { name: /Xác nhận/ });
    fireEvent.click(confirm);
    expect(await screen.findByText('Vui lòng nhập lý do.')).toBeTruthy();
    expect(staffApi.rejectStaffProfile).not.toHaveBeenCalled();
    fireEvent.change(screen.getByPlaceholderText('Nhập lý do bắt buộc'), {
      target: { value: 'Bổ sung mô tả dự án' },
    });
    fireEvent.click(confirm);
    await waitFor(() => expect(staffApi.rejectStaffProfile).toHaveBeenCalledWith(1, 'Bổ sung mô tả dự án'));
  });

  it('approves and refreshes the queue to the next candidate', async () => {
    renderPage();
    fireEvent.click(await findApproveButton());
    await waitFor(() => expect(staffApi.approveStaffProfile).toHaveBeenCalledWith(1));
    expect(await screen.findByText(/Đã duyệt hồ sơ/)).toBeTruthy();
    await waitFor(() => expect(staffApi.fetchStaffQueue).toHaveBeenCalledTimes(2));
  });

  it('edits self-declared summary with a reason and shows the audit trail', async () => {
    renderPage();
    await findApproveButton();
    fireEvent.click(screen.getByRole('button', { name: /Sửa giới thiệu tự khai/ }));
    fireEvent.change(await screen.findByPlaceholderText('Nhập nội dung mới'), {
      target: { value: 'Giới thiệu đã sửa' },
    });
    fireEvent.change(screen.getByPlaceholderText('Nhập lý do bắt buộc'), {
      target: { value: 'Làm rõ trọng tâm' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận/ }));
    await waitFor(() =>
      expect(staffApi.editStaffSelfDeclared).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ field: 'SUMMARY', value: 'Giới thiệu đã sửa', reason: 'Làm rõ trọng tâm' }),
      ),
    );
    expect(await screen.findByText(/Lịch sử sửa phần tự khai/)).toBeTruthy();
  });

  it('filters the queue by class through the API params', async () => {
    renderPage();
    await screen.findByText('Nguyễn Văn An');
    const classInput = screen.getByLabelText('Lớp');
    fireEvent.change(classInput, { target: { value: 'KS25-CNTT2' } });
    await waitFor(() =>
      expect(staffApi.fetchStaffQueue).toHaveBeenCalledWith(
        expect.objectContaining({ classCode: 'KS25-CNTT2' }),
        expect.anything(),
      ),
    );
  });
});
