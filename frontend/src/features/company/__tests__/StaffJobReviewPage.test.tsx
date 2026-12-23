import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../api/staffModerationApi';
import { StaffJobReviewPage } from '../pages/StaffJobReviewPage';

vi.mock('../../identity/pages/role-homes/RoleHomeLayout', () => ({
  RoleHomeLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const job = {
  id: 5,
  title: 'Java Backend',
  companyId: 1,
  companyName: 'Công ty A',
  city: 'Hà Nội',
  deadline: '2027-01-01T00:00:00Z',
  status: 'PENDING',
  submittedAt: '2026-12-01T00:00:00Z',
  rejectionReason: null,
};

const detail = {
  id: 5,
  title: 'Java Backend',
  companyName: 'Công ty A',
  location: 'Hà Nội',
  salaryRange: null,
  deadline: '2027-01-01T00:00:00Z',
  description: 'Mô tả',
  requirements: null,
  benefits: null,
  quantity: 2,
  status: 'PENDING',
  rejectionReason: null,
  skills: [{ skillCode: 'JAVA', skillName: 'Java', minScore: 60, required: true }],
};

const renderAndSelect = async () => {
  render(
    <MemoryRouter>
      <StaffJobReviewPage />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole('button', { name: /Java Backend/ }));
  await screen.findByRole('heading', { name: 'Java Backend' });
};

describe('StaffJobReviewPage', () => {
  beforeEach(() => {
    vi.spyOn(api, 'fetchStaffJobs').mockResolvedValue({
      items: [job],
      page: 1,
      totalItems: 1,
      totalPages: 1,
    });
    vi.spyOn(api, 'fetchStaffJob').mockResolvedValue(detail);
  });

  afterEach(() => vi.restoreAllMocks());

  it('requires a reason before returning a JD', async () => {
    const reject = vi.spyOn(api, 'rejectStaffJob').mockResolvedValue(detail);
    await renderAndSelect();
    fireEvent.click(screen.getByRole('button', { name: 'Trả lại' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Trả lại' }));
    expect(within(dialog).getByRole('alert').textContent).toContain('Vui lòng nhập lý do');
    expect(reject).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: ' Thiếu lương ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Trả lại' }));
    await waitFor(() => expect(reject).toHaveBeenCalledWith(5, 'Thiếu lương'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('approves after confirmation and reloads the queue', async () => {
    const approve = vi.spyOn(api, 'approveStaffJob').mockResolvedValue(detail);
    await renderAndSelect();
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Duyệt' }));
    await waitFor(() => expect(approve).toHaveBeenCalledWith(5));
    await waitFor(() => expect(api.fetchStaffJobs).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Đã duyệt JD "Java Backend".')).toBeTruthy();
    // The trigger is gone with the handled JD: focus lands on the outcome, not on <body>.
    expect(document.activeElement?.textContent).toContain('Đã duyệt JD');
  });

  it('closes the dialog on Escape and returns focus to the trigger', async () => {
    await renderAndSelect();
    const trigger = screen.getByRole('button', { name: 'Duyệt' });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
