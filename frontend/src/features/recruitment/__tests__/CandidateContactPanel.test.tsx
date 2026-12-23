import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';
import { recruitmentApi } from '../api/recruitmentApi';
import { CandidateContactPanel } from '../components/CandidateContactPanel';

describe('CandidateContactPanel & RequestContactModal (UT-03)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetScrollLockForTests();
  });

  afterEach(() => {
    resetScrollLockForTests();
  });

  it('filters RequestContactModal to only non-expired APPROVED JDs, preselects defaultJobId, and restores focus on Escape', async () => {
    vi.spyOn(recruitmentApi, 'listHrJobs').mockResolvedValue({
      items: [
        {
          id: 1,
          title: 'JD Nháp Không Hợp Lệ',
          companyId: 2,
          companyName: 'Rikkei Tech',
          status: 'DRAFT',
          expired: false,
          deadline: '2028-12-31T23:59:59+07:00',
          createdAt: '2026-10-01T00:00:00Z',
          updatedAt: '2026-10-01T00:00:00Z',
        },
        {
          id: 2,
          title: 'JD Đã Hết Hạn',
          companyId: 2,
          companyName: 'Rikkei Tech',
          status: 'APPROVED',
          expired: true,
          deadline: '2025-01-01T23:59:59+07:00',
          createdAt: '2026-10-01T00:00:00Z',
          updatedAt: '2026-10-01T00:00:00Z',
        },
        {
          id: 3,
          title: 'JD Đã Duyệt 1',
          companyId: 2,
          companyName: 'Rikkei Tech',
          status: 'APPROVED',
          expired: false,
          deadline: '2028-12-31T23:59:59+07:00',
          createdAt: '2026-10-01T00:00:00Z',
          updatedAt: '2026-10-01T00:00:00Z',
        },
        {
          id: 4,
          title: 'JD Đã Duyệt Mặc Định',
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
      totalItems: 4,
      totalPages: 1,
    });

    const createReqSpy = vi.spyOn(recruitmentApi, 'createContactRequest').mockResolvedValue({
      id: 99,
      companyId: 2,
      companyName: 'Rikkei Tech',
      userId: 55,
      candidateName: 'Nguyễn Minh Quân',
      jobId: 4,
      jobTitle: 'JD Đã Duyệt Mặc Định',
      requestedBy: 10,
      requestedByName: 'HR Rikkei',
      reason: 'Mời tham gia vòng phỏng vấn chuyên môn',
      status: 'PENDING',
      rejectReason: null,
      reviewedBy: null,
      reviewedByName: null,
      reviewedAt: null,
      createdAt: '2026-12-17T10:00:00Z',
      updatedAt: '2026-12-17T10:00:00Z',
    });

    const onRequestSubmitted = vi.fn();

    render(
      <CandidateContactPanel
        userId={55}
        fullName="Nguyễn Minh Quân"
        canSeeContact={false}
        defaultJobId={4}
        onRequestSubmitted={onRequestSubmitted}
      />,
    );

    const triggerBtn = screen.getByRole('button', { name: /Xin mở liên hệ/i });
    triggerBtn.focus();
    fireEvent.click(triggerBtn);

    const dialog = await screen.findByRole('dialog');
    const jobCombobox = await within(dialog).findByRole('combobox', {
      name: /Tin tuyển dụng liên quan/i,
    });
    await waitFor(() => {
      expect(jobCombobox).toHaveTextContent('JD Đã Duyệt Mặc Định');
    });
    expect(within(dialog).queryByText('JD Nháp Không Hợp Lệ')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('JD Đã Hết Hạn')).not.toBeInTheDocument();

    // Escape closes modal and restores focus to trigger button
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(triggerBtn).toHaveFocus();
    });

    // Reopen and submit using preselected defaultJobId=4
    fireEvent.click(triggerBtn);
    const reopened = await screen.findByRole('dialog');
    fireEvent.change(within(reopened).getByLabelText(/Lý do xin mở liên hệ/i), {
      target: { value: 'Mời tham gia vòng phỏng vấn chuyên môn' },
    });
    fireEvent.click(within(reopened).getByRole('button', { name: /Gửi yêu cầu mở liên hệ/i }));

    await waitFor(() => {
      expect(createReqSpy).toHaveBeenCalledWith(55, {
        jobId: 4,
        reason: 'Mời tham gia vòng phỏng vấn chuyên môn',
      });
    });
    expect(onRequestSubmitted).toHaveBeenCalledTimes(1);
  });

  it('displays Vietnamese status labels without leaking raw PENDING or REJECTED enums', () => {
    render(
      <CandidateContactPanel
        userId={88}
        fullName="Phạm Lan Anh"
        canSeeContact={false}
        latestContactRequest={{
          id: 12,
          companyId: 2,
          companyName: 'Rikkei Tech',
          userId: 88,
          candidateName: 'Phạm Lan Anh',
          jobId: 4,
          jobTitle: 'Backend Engineer',
          requestedBy: 10,
          requestedByName: 'HR Rikkei',
          reason: 'Cần trao đổi JD',
          status: 'REJECTED',
          rejectReason: 'Chưa phù hợp chuyên môn hiện tại',
          reviewedBy: 7,
          reviewedByName: 'Staff Hà',
          reviewedAt: '2026-12-17T09:00:00Z',
          createdAt: '2026-12-17T08:00:00Z',
          updatedAt: '2026-12-17T09:00:00Z',
        }}
      />,
    );

    expect(screen.getByText(/Trạng thái yêu cầu: Đã từ chối/)).toBeInTheDocument();
    expect(screen.getByText(/Lý do từ chối: Chưa phù hợp chuyên môn hiện tại/)).toBeInTheDocument();
    expect(screen.queryByText(/REJECTED/)).not.toBeInTheDocument();
  });
});
