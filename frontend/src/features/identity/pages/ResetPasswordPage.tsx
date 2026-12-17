import React, { useState } from 'react';
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom';
import { Icon } from '../../../shared/components/Icon';
import { navigateWithTransition } from '../../../shared/utils/motion';
import { useAuth } from '../context/useAuth';
import { PasswordField } from '../components/PasswordField';
import { PasswordValidationList } from '../components/PasswordValidationList';
import { AuthEditorialLayout } from '../components/AuthEditorialLayout';

const resetPasswordStoryGuide = (
  <div
    className="rj-surface-card rj-stack-md rj-auth-story-guide"
    aria-label="Tiêu chuẩn mật khẩu mới"
  >
    <h3 className="rj-auth-story-guide-title">
      <Icon name="lock" size={18} />
      <span>Tiêu chuẩn mật khẩu mới</span>
    </h3>
    <ol className="rj-stack-sm rj-list-reset">
      <li className="rj-row-start">
        <span className="rj-auth-guide-step-num" aria-hidden="true">
          1
        </span>
        <div className="rj-stack-xs rj-min-w-0">
          <span className="rj-auth-guide-step-title">Độ dài tối thiểu 8 ký tự</span>
          <span className="rj-auth-guide-step-desc">
            Tránh dùng mật khẩu quá ngắn hoặc trùng với tên đăng nhập công ty.
          </span>
        </div>
      </li>
      <li className="rj-row-start">
        <span className="rj-auth-guide-step-num" aria-hidden="true">
          2
        </span>
        <div className="rj-stack-xs rj-min-w-0">
          <span className="rj-auth-guide-step-title">Kết hợp chữ cái và chữ số</span>
          <span className="rj-auth-guide-step-desc">
            Mật khẩu bắt buộc chứa ít nhất 1 chữ cái và 1 chữ số để đạt chuẩn bảo mật.
          </span>
        </div>
      </li>
      <li className="rj-row-start">
        <span className="rj-auth-guide-step-num" aria-hidden="true">
          3
        </span>
        <div className="rj-stack-xs rj-min-w-0">
          <span className="rj-auth-guide-step-title">Xác nhận khớp trước khi lưu</span>
          <span className="rj-auth-guide-step-desc">
            Kiểm tra dấu tích xanh ở danh sách điều kiện trước khi bấm lưu mật khẩu mới.
          </span>
        </div>
      </li>
    </ol>
  </div>
);

export const ResetPasswordPage: React.FC = () => {
  const params = useParams<{ token?: string }>();
  const [searchParams] = useSearchParams();
  const token = params.token?.trim() || searchParams.get('token')?.trim() || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const { resetPassword, isLoading } = useAuth();
  const navigate = useNavigate();

  const isLengthValid = newPassword.length >= 8;
  const isLetterValid = /[A-Za-z]/.test(newPassword);
  const isDigitValid = /\d/.test(newPassword);
  const isMatchValid = Boolean(newPassword && newPassword === confirmPassword);
  const isFormValid =
    Boolean(token) && isLengthValid && isLetterValid && isDigitValid && isMatchValid;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) {
      return;
    }
    if (!isFormValid) {
      setErrorMsg('Mật khẩu mới chưa đáp ứng đủ điều kiện bảo mật hoặc chưa khớp.');
      return;
    }

    setErrorMsg(null);
    try {
      await resetPassword({ token, newPassword });
      setErrorMsg(null);
      setIsSuccess(true);
    } catch (err: unknown) {
      setIsSuccess(false);
      const msg = err instanceof Error ? err.message : 'Đặt lại mật khẩu thất bại';
      setErrorMsg(msg);
    }
  };

  return (
    <AuthEditorialLayout
      layoutVariant="workflow"
      workflowSteps={[
        { label: 'Xác nhận yêu cầu', state: 'done' },
        { label: 'Xác thực / Cập nhật', state: isSuccess ? 'done' : 'current' },
        { label: 'Hoàn tất phiên', state: isSuccess ? 'current' : 'upcoming' },
      ]}
      badgeLabel="Tài khoản doanh nghiệp"
      badgeIcon="key"
      storyHeading="Thiết lập mật khẩu mới"
      storyLead="Tạo mật khẩu mới có ít nhất 8 ký tự, gồm chữ cái và chữ số để bảo vệ tài khoản doanh nghiệp của bạn."
      storyPanelContent={resetPasswordStoryGuide}
    >
      <div className="rj-auth-card">
        <header className="rj-auth-header">
          <div className="rj-brand-badge">
            <Icon name="key" size={16} />
            <span>Tạo mật khẩu mới</span>
          </div>
          <h1 className="rj-auth-title">Đặt lại mật khẩu</h1>
          <p className="rj-auth-subtitle">Nhập mật khẩu mới cho tài khoản doanh nghiệp của bạn</p>
        </header>

        {!token && (
          <div className="rj-stack-md">
            <div className="rj-alert rj-alert-danger" role="alert" aria-live="assertive">
              <Icon name="alert-circle" size={20} />
              <span>
                <span className="rj-error-state-prefix">Lỗi:</span> Không tìm thấy mã đặt lại mật
                khẩu trên đường dẫn. Vui lòng kiểm tra lại liên kết trong email hoặc yêu cầu liên
                kết mới.
              </span>
            </div>

            <Link to="/forgot-password" className="rj-btn rj-btn-primary rj-btn-block">
              <Icon name="mail" size={18} />
              <span>Yêu cầu liên kết mới</span>
            </Link>

            <Link to="/login" className="rj-btn rj-btn-quiet rj-btn-block">
              <Icon name="arrow-left" size={16} />
              <span>Quay lại trang đăng nhập</span>
            </Link>
          </div>
        )}

        {token && errorMsg && (
          <div
            id="reset-password-error"
            className="rj-alert rj-alert-danger"
            role="alert"
            aria-live="assertive"
          >
            <Icon name="alert-circle" size={20} />
            <span>
              <span className="rj-error-state-prefix">Lỗi:</span> {errorMsg}
            </span>
          </div>
        )}

        {token && isSuccess && (
          <div
            role="status"
            aria-live="polite"
            className="rj-stagger-item rj-auth-status-panel rj-stack-md"
          >
            <div className="rj-auth-status-circle rj-auth-status-circle--success">
              <Icon name="check-circle" size={32} />
            </div>
            <h2 className="rj-auth-title rj-auth-title--success rj-mb-0">Đã cập nhật mật khẩu</h2>
            <p className="rj-auth-subtitle">
              Mật khẩu đã được cập nhật thành công. Bạn có thể đăng nhập ngay bằng mật khẩu mới.
            </p>
            <button
              type="button"
              className="rj-btn rj-btn-primary rj-btn-block"
              onClick={() => void navigateWithTransition(() => navigate('/login'))}
            >
              <Icon name="arrow-right" size={18} />
              <span>Đi đến trang đăng nhập</span>
            </button>
          </div>
        )}

        {token && !isSuccess && (
          <form onSubmit={handleSubmit} className="rj-form" noValidate>
            <div
              className="rj-form-group rj-form-seq"
              style={{ '--stagger-index': 0 } as React.CSSProperties}
            >
              <label htmlFor="reset-token" className="rj-label">
                Mã đặt lại mật khẩu
              </label>
              <div className="rj-row">
                <output
                  id="reset-token"
                  className="rj-badge rj-badge-neutral rj-mono-token rj-tabular-nums"
                >
                  <Icon name="shield" size={16} />
                  {token}
                </output>
              </div>
            </div>

            <div className="rj-form-seq" style={{ '--stagger-index': 1 } as React.CSSProperties}>
              <PasswordField
                id="reset-new-password"
                label="Mật khẩu mới"
                placeholder="Nhập mật khẩu mới"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                aria-describedby={['reset-password-rules', errorMsg ? 'reset-password-error' : null]
                  .filter(Boolean)
                  .join(' ')}
                aria-invalid={Boolean(errorMsg)}
                required
                autoComplete="new-password"
              />
            </div>

            <div className="rj-form-seq" style={{ '--stagger-index': 2 } as React.CSSProperties}>
              <PasswordField
                id="reset-confirm-password"
                label="Xác nhận mật khẩu mới"
                placeholder="Nhập lại mật khẩu mới"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
            </div>

            <PasswordValidationList
              id="reset-password-rules"
              password={newPassword}
              confirmPassword={confirmPassword}
              showConfirmCheck={Boolean(confirmPassword)}
            />

            <button
              type="submit"
              className="rj-btn rj-btn-primary rj-btn-block rj-btn-morph rj-form-seq"
              style={{ '--stagger-index': 3 } as React.CSSProperties}
              disabled={!isFormValid || isLoading}
            >
              <span className={`rj-btn-morph-layer ${isLoading ? 'is-hidden' : 'is-visible'}`}>
                <Icon name="check" size={20} />
                <span>Lưu mật khẩu mới</span>
              </span>
              {isLoading && (
                <span className="rj-btn-morph-layer is-visible">
                  <Icon name="spinner" size={20} className="rj-spin" />
                  <span>Đang cập nhật...</span>
                </span>
              )}
            </button>

            <Link to="/login" className="rj-btn rj-btn-quiet rj-btn-block">
              <Icon name="arrow-left" size={16} />
              <span>Quay lại trang đăng nhập</span>
            </Link>
          </form>
        )}
      </div>
    </AuthEditorialLayout>
  );
};

export default ResetPasswordPage;
