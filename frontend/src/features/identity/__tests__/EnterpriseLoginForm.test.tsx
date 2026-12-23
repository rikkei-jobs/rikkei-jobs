import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { EnterpriseLoginForm } from '../components/EnterpriseLoginForm';
import { authApi } from '../api/authApi';
import { ApiError } from '../../../shared/api/auth';
import { AuthApiError } from '../types';

vi.mock('../api/authApi', () => ({
  authApi: {
    login: vi.fn(),
  },
}));

describe('EnterpriseLoginForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('submits credentials and navigates on successful login', async () => {
    vi.mocked(authApi.login).mockResolvedValueOnce({
      accessToken: 'token-abc',
      user: {
        id: 10,
        email: 'hr@test.com',
        fullName: 'HR Test',
        role: 'HR',
        companyId: 2,
        status: 'ACTIVE',
        mustChangePassword: false,
      },
    });

    render(
      <AuthProvider>
        <MemoryRouter>
          <EnterpriseLoginForm />
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Email Doanh Nghiệp/i), {
      target: { value: 'hr@test.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật Khẩu$/i), {
      target: { value: 'Secret123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Đăng Nhập/i }));

    await waitFor(() => {
      expect(authApi.login).toHaveBeenCalledWith({
        email: 'hr@test.com',
        password: 'Secret123',
      });
    });
  });

  it('displays generic error alert on 401 UNAUTHORIZED', async () => {
    vi.mocked(authApi.login).mockRejectedValueOnce(
      new AuthApiError('UNAUTHORIZED', 'Email hoặc mật khẩu không chính xác.', 401),
    );

    render(
      <AuthProvider>
        <MemoryRouter>
          <EnterpriseLoginForm />
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Email Doanh Nghiệp/i), {
      target: { value: 'wrong@test.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật Khẩu$/i), {
      target: { value: 'Wrong123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Đăng Nhập/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Email hoặc mật khẩu không chính xác.');
    });
  });

  it('displays LockoutCountdown when ACCOUNT_LOCKED error is returned', async () => {
    vi.mocked(authApi.login).mockRejectedValueOnce(
      new AuthApiError(
        'ACCOUNT_LOCKED',
        'Tài khoản đã bị tạm khóa do nhập sai mật khẩu quá 5 lần. Vui lòng thử lại sau 15 phút.',
        401,
      ),
    );

    render(
      <AuthProvider>
        <MemoryRouter>
          <EnterpriseLoginForm />
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Email Doanh Nghiệp/i), {
      target: { value: 'locked@test.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật Khẩu$/i), {
      target: { value: 'Wrong123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Đăng Nhập/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Tài khoản đã bị tạm khóa do nhập sai mật khẩu quá 5 lần/i),
      ).toBeInTheDocument();
      expect(screen.getByText('15:00')).toBeInTheDocument();
    });
  });

  it('displays .rj-locked-container and LockoutCountdown when httpClient throws ApiError with ACCOUNT_LOCKED', async () => {
    vi.mocked(authApi.login).mockRejectedValueOnce(
      new ApiError(
        423,
        'Tài khoản đã bị tạm khóa do nhập sai mật khẩu quá 5 lần. Vui lòng thử lại sau 15 phút.',
        'ACCOUNT_LOCKED',
      ),
    );

    const { container } = render(
      <AuthProvider>
        <MemoryRouter>
          <EnterpriseLoginForm />
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Email Doanh Nghiệp/i), {
      target: { value: 'locked-api@test.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật Khẩu$/i), {
      target: { value: 'Wrong123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Đăng Nhập/i }));

    await waitFor(() => {
      expect(container.querySelector('.rj-locked-container')).toBeInTheDocument();
      expect(
        screen.getByText(/Tài khoản đã bị tạm khóa do nhập sai mật khẩu quá 5 lần/i),
      ).toBeInTheDocument();
      expect(screen.getByText('15:00')).toBeInTheDocument();
    });
  });

  it('shows inline "Lỗi:" validation alert on empty submit without calling login API', async () => {
    render(
      <AuthProvider>
        <MemoryRouter>
          <EnterpriseLoginForm />
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Đăng Nhập/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Lỗi:');
    expect(alert).toHaveTextContent(/Vui lòng nhập email doanh nghiệp/i);
    expect(authApi.login).not.toHaveBeenCalled();
  });

  it('redirects candidate to ?redirect=/candidate/jobs/10 after enterprise login', async () => {
    vi.mocked(authApi.login).mockResolvedValueOnce({
      accessToken: 'token-cand',
      user: {
        id: 20,
        email: 'cand@rikkei.vn',
        fullName: 'Candidate Test',
        role: 'CANDIDATE',
        companyId: null,
        status: 'ACTIVE',
        mustChangePassword: false,
      },
    });

    render(
      <AuthProvider>
        <MemoryRouter
          initialEntries={[
            `/login?tab=enterprise&redirect=${encodeURIComponent('/candidate/jobs/10')}`,
          ]}
        >
          <Routes>
            <Route path="/login" element={<EnterpriseLoginForm />} />
            <Route
              path="/candidate/jobs/10"
              element={<div data-testid="cand-job-dest">Candidate Job 10</div>}
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Email Doanh Nghiệp/i), {
      target: { value: 'cand@rikkei.vn' },
    });
    fireEvent.change(screen.getByLabelText(/^Mật Khẩu$/i), {
      target: { value: 'Secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Đăng Nhập/i }));

    expect(await screen.findByTestId('cand-job-dest')).toBeInTheDocument();
  });

  it('separates aria-invalid per field when email or password is individually empty', async () => {
    const { unmount } = render(
      <AuthProvider>
        <MemoryRouter>
          <EnterpriseLoginForm />
        </MemoryRouter>
      </AuthProvider>,
    );

    const emailInput = screen.getByLabelText(/Email Doanh Nghiệp/i);
    const passwordInput = screen.getByLabelText(/^Mật Khẩu$/i);
    const submitBtn = screen.getByRole('button', { name: /Đăng Nhập/i });

    // Only email empty
    fireEvent.change(passwordInput, { target: { value: 'Secret123' } });
    fireEvent.click(submitBtn);
    await screen.findByRole('alert');
    expect(emailInput).toHaveAttribute('aria-invalid', 'true');
    expect(passwordInput).toHaveAttribute('aria-invalid', 'false');
    unmount();

    // Only password empty
    const { unmount: unmount2 } = render(
      <AuthProvider>
        <MemoryRouter>
          <EnterpriseLoginForm />
        </MemoryRouter>
      </AuthProvider>,
    );
    const email2 = screen.getByLabelText(/Email Doanh Nghiệp/i);
    const password2 = screen.getByLabelText(/^Mật Khẩu$/i);
    fireEvent.change(email2, { target: { value: 'hr@rikkei.vn' } });
    fireEvent.click(screen.getByRole('button', { name: /Đăng Nhập/i }));
    const alert2 = await screen.findByRole('alert');
    expect(alert2).toHaveTextContent(/Vui lòng nhập mật khẩu/i);
    expect(email2).toHaveAttribute('aria-invalid', 'false');
    expect(password2).toHaveAttribute('aria-invalid', 'true');
    unmount2();

    // Both empty
    render(
      <AuthProvider>
        <MemoryRouter>
          <EnterpriseLoginForm />
        </MemoryRouter>
      </AuthProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Đăng Nhập/i }));
    await screen.findByRole('alert');
    expect(screen.getByLabelText(/Email Doanh Nghiệp/i)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/^Mật Khẩu$/i)).toHaveAttribute('aria-invalid', 'true');
  });
});
