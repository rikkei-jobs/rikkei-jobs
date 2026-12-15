import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage';
import { authApi } from '../api/authApi';

vi.mock('../api/authApi', () => ({
  authApi: {
    forgotPassword: vi.fn(),
  },
}));

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders form and displays anti-enumeration feedback upon submission', async () => {
    vi.mocked(authApi.forgotPassword).mockResolvedValueOnce({
      message: 'Yêu cầu đã được ghi nhận',
    });

    render(
      <AuthProvider>
        <MemoryRouter>
          <ForgotPasswordPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(screen.getByText('Quên mật khẩu')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Email doanh nghiệp/i), {
      target: { value: 'hr1@rikkei.vn' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Gửi liên kết đặt lại/i }));

    await waitFor(() => {
      expect(authApi.forgotPassword).toHaveBeenCalledWith({ email: 'hr1@rikkei.vn' });
      expect(screen.getByText(/Yêu cầu đã được ghi nhận!/i)).toBeInTheDocument();
      expect(screen.getByText(/hiệu lực 30 phút/i)).toBeInTheDocument();
    });
  });

  it('renders 3-step recovery guide, uses noValidate, and prefixes inline errors with "Lỗi:"', async () => {
    vi.mocked(authApi.forgotPassword).mockRejectedValueOnce(new Error('Không thể kết nối máy chủ'));

    const { container } = render(
      <AuthProvider>
        <MemoryRouter>
          <ForgotPasswordPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(screen.getByText('Quy trình khôi phục 3 bước')).toBeInTheDocument();
    expect(screen.getByText('Nhập email công ty đã đăng ký')).toBeInTheDocument();
    expect(screen.getByText('Nhận liên kết khôi phục trong 30 phút')).toBeInTheDocument();
    expect(screen.getByText('Đặt mật khẩu mới an toàn')).toBeInTheDocument();

    const form = container.querySelector('form.rj-form');
    expect(form).toHaveAttribute('novalidate');

    fireEvent.change(screen.getByLabelText(/Email doanh nghiệp/i), {
      target: { value: 'invalid-email' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi liên kết đặt lại/i }));

    const validationAlert = await screen.findByRole('alert');
    expect(validationAlert).toHaveTextContent(/^Lỗi:/);
    expect(authApi.forgotPassword).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Email doanh nghiệp/i), {
      target: { value: 'hr1@rikkei.vn' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi liên kết đặt lại/i }));

    const apiAlert = await screen.findByRole('alert');
    expect(apiAlert).toHaveTextContent('Lỗi: Không thể kết nối máy chủ');
  });
});
