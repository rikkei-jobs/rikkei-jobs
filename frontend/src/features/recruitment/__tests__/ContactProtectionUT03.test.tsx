import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import { recruitmentApi } from '../api/recruitmentApi';
import { HrCandidatesPage } from '../pages/HrCandidatesPage';
import { StaffContactRequestsPage } from '../pages/StaffContactRequestsPage';
import { StaffContactLogsPage } from '../pages/StaffContactLogsPage';
import { CandidateContactLogsPage } from '../pages/CandidateContactLogsPage';

const makeUser = (role: UserDto['role']): UserDto => ({
  id: role === 'CANDIDATE' ? 2 : role === 'HR' ? 5 : 7,
  email: `${role.toLowerCase()}@rikkeijobs.test`,
  fullName: `User ${role}`,
  role,
  companyId: role === 'HR' ? 2 : null,
  status: 'ACTIVE',
  mustChangePassword: false,
});

function renderWithRole(role: UserDto['role'], ui: React.ReactElement) {
  return render(
    <AuthProvider initialToken="jwt" initialUser={makeUser(role)}>
      <MemoryRouter>{ui}</MemoryRouter>
    </AuthProvider>,
  );
}

describe('UT-03 Contact Protection Frontend Workflows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetScrollLockForTests();
  });

  it('shows "Liên hệ: đã ẩn", validates unlock request modal, and reveals contact on Xem liên hệ', async () => {
    vi.spyOn(recruitmentApi, 'searchHrCandidates').mockResolvedValue({
      items: [
        {
          userId: 2,
          fullName: 'Trần Thị Bình',
          email: null,
          phone: null,
          headline: 'Lập trình viên Frontend',
          summary: 'React & TypeScript',
          program: 'Kỹ sư phần mềm',
          classCode: 'KS25-CNTT2',
          courseName: 'K25',
          avatarUrl: null,
          visibleToRecruiters: true,
          canSeeContact: false,
          accessVia: null,
          latestContactRequest: null,
          verifiedSkills: [{ skillCode: 'REACTJS', score: 85 }],
        },
        {
          userId: 1,
          fullName: 'Nguyễn Văn An',
          email: null,
          phone: null,
          headline: 'Lập trình viên Backend',
          summary: 'Java & Spring Boot',
          program: 'Kỹ sư phần mềm',
          classCode: 'KS25-CNTT1',
          courseName: 'K25',
          avatarUrl: null,
          visibleToRecruiters: true,
          canSeeContact: true,
          accessVia: 'APPLICATION',
          latestContactRequest: null,
          verifiedSkills: [{ skillCode: 'JAVA', score: 90 }],
        },
      ],
      page: 1,
      size: 12,
      totalItems: 2,
      totalPages: 1,
    });

    vi.spyOn(recruitmentApi, 'listHrJobs').mockResolvedValue({
      items: [
        {
          id: 2,
          title: 'Fresher Java Developer',
          companyId: 2,
          companyName: 'FPT Software',
          status: 'APPROVED',
          expired: false,
          deadline: '2027-12-31T23:59:59+07:00',
          createdAt: '2026-10-01T00:00:00Z',
          updatedAt: '2026-10-01T00:00:00Z',
        },
      ],
      page: 1,
      size: 100,
      totalItems: 1,
      totalPages: 1,
    });

    const createReqSpy = vi.spyOn(recruitmentApi, 'createContactRequest').mockResolvedValue({
      id: 11,
      companyId: 2,
      companyName: 'FPT Software',
      userId: 2,
      candidateName: 'Trần Thị Bình',
      jobId: 2,
      jobTitle: 'Fresher Java Developer',
      requestedBy: 5,
      requestedByName: 'HR FPT',
      reason: 'Mời phỏng vấn vị trí Fresher',
      status: 'PENDING',
      rejectReason: null,
      reviewedBy: null,
      reviewedByName: null,
      reviewedAt: null,
      createdAt: '2026-12-10T09:00:00Z',
      updatedAt: '2026-12-10T09:00:00Z',
    });

    const revealSpy = vi.spyOn(recruitmentApi, 'revealCandidateContact').mockResolvedValue({
      userId: 1,
      fullName: 'Nguyễn Văn An',
      email: 'candidate1@rikkeijobs.test',
      phone: '0901234567',
      via: 'APPLICATION',
      accessedAt: '2026-12-10T09:05:00Z',
    });

    renderWithRole('HR', <HrCandidatesPage />);

    expect(await screen.findByText('Trần Thị Bình')).toBeInTheDocument();
    expect(screen.getByText('Liên hệ: đã ẩn')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Xin mở liên hệ/i }));
    expect(await screen.findByText('Xin mở thông tin liên hệ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu mở liên hệ/i }));
    expect(await screen.findByText(/Vui lòng nhập lý do xin mở liên hệ/i)).toBeInTheDocument();
    expect(createReqSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Lý do xin mở liên hệ/i), {
      target: { value: '  Mời phỏng vấn vị trí Fresher  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu mở liên hệ/i }));

    await waitFor(() => {
      expect(createReqSpy).toHaveBeenCalledWith(2, {
        jobId: 2,
        reason: 'Mời phỏng vấn vị trí Fresher',
      });
    });

    fireEvent.click(screen.getByRole('button', { name: /Xem liên hệ/i }));
    await waitFor(() => {
      expect(revealSpy).toHaveBeenCalledWith(1);
    });
    expect(await screen.findByText('candidate1@rikkeijobs.test')).toBeInTheDocument();
    expect(screen.getByText('0901234567')).toBeInTheDocument();
  });

  it('handles 403 CONTACT_LOCKED safely on Xem liên hệ', async () => {
    vi.spyOn(recruitmentApi, 'searchHrCandidates').mockResolvedValue({
      items: [
        {
          userId: 2,
          fullName: 'Trần Thị Bình',
          email: null,
          phone: null,
          headline: null,
          summary: null,
          program: null,
          classCode: null,
          courseName: null,
          avatarUrl: null,
          visibleToRecruiters: true,
          canSeeContact: true,
          accessVia: 'APPROVED_REQUEST',
          latestContactRequest: null,
          verifiedSkills: [],
        },
      ],
      page: 1,
      size: 12,
      totalItems: 1,
      totalPages: 1,
    });
    vi.spyOn(recruitmentApi, 'revealCandidateContact').mockRejectedValue(
      new ApiError(403, 'Locked', 'CONTACT_LOCKED'),
    );

    renderWithRole('HR', <HrCandidatesPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Xem liên hệ/i }));
    expect(await screen.findByText(/Liên hệ ứng viên đang bị khóa/i)).toBeInTheDocument();
  });

  it('supports STAFF contact request approval, mandatory reject validation, and access log filters', async () => {
    vi.spyOn(recruitmentApi, 'listStaffContactRequests').mockResolvedValue({
      items: [
        {
          id: 1,
          companyId: 1,
          companyName: 'Công ty A',
          userId: 2,
          candidateName: 'Trần Thị Bình',
          jobId: 1,
          jobTitle: 'Java Backend',
          requestedBy: 4,
          requestedByName: 'HR A',
          reason: 'Cần phỏng vấn gấp',
          status: 'PENDING',
          rejectReason: null,
          reviewedBy: null,
          reviewedByName: null,
          reviewedAt: null,
          createdAt: '2026-12-10T08:00:00Z',
          updatedAt: '2026-12-10T08:00:00Z',
        },
      ],
      page: 1,
      size: 20,
      totalItems: 1,
      totalPages: 1,
    });

    const rejectSpy = vi.spyOn(recruitmentApi, 'rejectStaffContactRequest').mockResolvedValue({
      id: 1,
      companyId: 1,
      companyName: 'Công ty A',
      userId: 2,
      candidateName: 'Trần Thị Bình',
      jobId: 1,
      jobTitle: 'Java Backend',
      requestedBy: 4,
      requestedByName: 'HR A',
      reason: 'Cần phỏng vấn gấp',
      status: 'REJECTED',
      rejectReason: 'Thiếu thông tin vị trí',
      reviewedBy: 7,
      reviewedAt: '2026-12-10T09:00:00Z',
      reviewedByName: 'Staff Hà',
      createdAt: '2026-12-10T08:00:00Z',
      updatedAt: '2026-12-10T09:00:00Z',
    });

    const { unmount } = renderWithRole('STAFF', <StaffContactRequestsPage />);
    expect(await screen.findByText('Trần Thị Bình')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Từ chối/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Xác nhận từ chối/i }));
    expect(await screen.findByText(/Vui lòng nhập lý do từ chối/i)).toBeInTheDocument();
    expect(rejectSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Lý do từ chối/i), {
      target: { value: 'Thiếu thông tin vị trí' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận từ chối/i }));
    await waitFor(() => {
      expect(rejectSpy).toHaveBeenCalledWith(1, { reason: 'Thiếu thông tin vị trí' });
    });
    unmount();

    vi.spyOn(recruitmentApi, 'getStaffCompanies').mockResolvedValue([]);
    vi.spyOn(recruitmentApi, 'listStaffContactAccessLogs').mockResolvedValue({
      items: [
        {
          id: 1,
          companyId: 1,
          companyName: 'Công ty A',
          hrId: 4,
          hrName: 'HR A',
          userId: 2,
          candidateName: 'Trần Thị Bình',
          via: 'APPROVED_REQUEST',
          createdAt: '2026-12-10T09:10:00Z',
        },
      ],
      page: 1,
      size: 20,
      totalItems: 1,
      totalPages: 1,
    });

    renderWithRole('STAFF', <StaffContactLogsPage />);
    expect(await screen.findByText('Công ty A')).toBeInTheDocument();
    expect(screen.getByText('Cán bộ duyệt mở liên hệ')).toBeInTheDocument();
    expect(screen.queryByText(/APPROVED_REQUEST/)).not.toBeInTheDocument();
  });

  it('renders CandidateContactLogsPage empty and populated states', async () => {
    const logsSpy = vi.spyOn(recruitmentApi, 'getMyContactAccessLogs').mockResolvedValueOnce({
      items: [],
      page: 1,
      size: 20,
      totalItems: 0,
      totalPages: 0,
    });

    const { unmount } = renderWithRole('CANDIDATE', <CandidateContactLogsPage />);
    expect(
      await screen.findByText(/Chưa có doanh nghiệp nào xem thông tin liên hệ của bạn/i),
    ).toBeInTheDocument();
    unmount();

    logsSpy.mockResolvedValueOnce({
      items: [
        {
          id: 1,
          companyId: 2,
          companyName: 'Công ty B',
          companyCity: 'TP.HCM',
          via: 'APPLICATION',
          createdAt: '2026-12-10T10:00:00Z',
        },
      ],
      page: 1,
      size: 20,
      totalItems: 1,
      totalPages: 1,
    });

    renderWithRole('CANDIDATE', <CandidateContactLogsPage />);
    expect(await screen.findByText('Công ty B')).toBeInTheDocument();
    expect(screen.getByText('TP.HCM')).toBeInTheDocument();
  });

  it('keeps detail drawer open, confines Tab trap to RequestContactModal, and restores focus to trigger button on Escape', async () => {
    const candidateItem = {
      userId: 2,
      fullName: 'Trần Thị Bình',
      email: null,
      phone: null,
      headline: 'Lập trình viên Frontend',
      summary: 'React & TypeScript',
      program: 'Kỹ sư phần mềm',
      classCode: 'KS25-CNTT2',
      courseName: 'K25',
      avatarUrl: null,
      visibleToRecruiters: true,
      canSeeContact: false,
      accessVia: null,
      latestContactRequest: null,
      verifiedSkills: [{ skillCode: 'REACTJS', score: 85 }],
    };

    vi.spyOn(recruitmentApi, 'searchHrCandidates').mockResolvedValue({
      items: [candidateItem],
      page: 1,
      size: 12,
      totalItems: 1,
      totalPages: 1,
    });
    vi.spyOn(recruitmentApi, 'getHrCandidateDetail').mockResolvedValue(candidateItem);
    vi.spyOn(recruitmentApi, 'listHrJobs').mockResolvedValue({
      items: [
        {
          id: 2,
          title: 'Fresher React Developer',
          companyId: 2,
          companyName: 'Rikkei Tech',
          status: 'APPROVED',
          expired: false,
          deadline: '2028-12-31T23:59:59+07:00',
          createdAt: '2026-10-01T00:00:00Z',
          updatedAt: '2026-10-01T00:00:00Z',
        },
      ],
      page: 1,
      size: 100,
      totalItems: 1,
      totalPages: 1,
    });

    renderWithRole('HR', <HrCandidatesPage />);

    expect(await screen.findByText('Trần Thị Bình')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Chi tiết ứng viên/i }));

    const detailDrawer = await screen.findByRole('dialog');
    const drawerTrigger = within(detailDrawer).getByRole('button', { name: /Xin mở liên hệ/i });
    drawerTrigger.focus();
    fireEvent.click(drawerTrigger);

    await waitFor(() => {
      expect(screen.getAllByRole('dialog')).toHaveLength(2);
    });
    const dialogs = screen.getAllByRole('dialog');
    const modal = dialogs[1];
    expect(within(modal).getByText('Xin mở thông tin liên hệ')).toBeInTheDocument();

    const modalCancelBtn = within(modal).getByRole('button', { name: 'Hủy' });
    modalCancelBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(modal.contains(document.activeElement)).toBe(true);
    expect(detailDrawer.contains(document.activeElement)).toBe(false);

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
    });
    expect(screen.getByRole('dialog')).toBe(detailDrawer);
    expect(drawerTrigger).toHaveFocus();
  });
});
