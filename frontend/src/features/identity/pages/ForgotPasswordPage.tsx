import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../../shared/components/Icon';
import { useAuth } from '../context/useAuth';
import { AuthEditorialLayout } from '../components/AuthEditorialLayout';

const forgotPasswordStoryGuide = (
  <div
    className="rj-surface-card rj-stack-md rj-auth-story-guide"
    aria-label="Quy trình khôi phục mật khẩu"
  >
    <h3 className="rj-auth-story-guide-title">
      <Icon name="shield-check" size={18} />
      <span>Quy trình khôi phục 3 bước</span>
    </h3>
    <ol className="rj-stack-sm rj-list-reset">
      <li className="rj-row-start">
        <span className="rj-auth-guide-step-num" aria-hidden="true">
          1
        </span>
        <div className="rj-stack-xs rj-min-w-0">
          <span className="rj-auth-guide-step-title">Nhập email công ty đã đăng ký</span>
          <span className="rj-auth-guide-step-desc">
            Sử dụng đúng email tài khoản doanh nghiệp đã được Rikkei Jobs cấp quyền.
          </span>
        </div>
      </li>
      <li className="rj-row-start">
        <span className="rj-auth-guide-step-num" aria-hidden="true">
          2
        </span>
        <div className="rj-stack-xs rj-min-w-0">
          <span className="rj-auth-guide-step-title">Nhận liên kết khôi phục trong 30 phút</span>
          <span className="rj-auth-guide-step-desc">
            Kiểm tra hộp thư đến để mở liên kết khôi phục mật khẩu dùng một lần.
          </span>
        </div>
      </li>
      <li className="rj-row-start">
        <span className="rj-auth-guide-step-num" aria-hidden="true">
          3
        </span>
        <div className="rj-stack-xs rj-min-w-0">
          <span className="rj-auth-guide-step-title">Đặt mật khẩu mới an toàn</span>
          <span className="rj-auth-guide-step-desc">
            Tạo mật khẩu tối thiểu 8 ký tự gồm chữ cái và chữ số để đăng nhập lại.
          </span>
        </div>
      </li>
    </ol>
  </div>
);

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { forgotPassword, isLoading } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) {
      return;
    }
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Vui lòng nhập email doanh nghiệp.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Định dạng email doanh nghiệp không hợp lệ.');
      return;
    }

    setErrorMsg(null);
    try {
      await forgotPassword({ email: cleanEmail });
      setSubmitted(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể gửi yêu cầu';
      setErrorMsg(msg);
    }
  };

  return (
    <AuthEditorialLayout
      layoutVariant="workflow"
      workflowSteps={[
        { label: 'Xác nhận yêu cầu', state: submitted ? 'done' : 'current' },
        { label: 'Xác thực / Cập nhật', state: submitted ? 'current' : 'upcoming' },
        { label: 'Hoàn tất phiên', state: 'upcoming' },
      ]}
      badgeLabel="Tài khoản doanh nghiệp"
      badgeIcon="key"
      storyHeading="Đặt lại mật khẩu tài khoản doanh nghiệp"
      storyLead="Nhập email công ty đã được cấp tài khoản. Nếu email hợp lệ, hệ thống sẽ gửi liên kết đặt lại mật khẩu có hiệu lực trong 30 phút."
      storyPanelContent={forgotPasswordStoryGuide}
    >
      <div className="rj-auth-card">
        <header className="rj-auth-header">
          <div className="rj-brand-badge">
            <Icon name="key" size={16} />
            <span>Tài khoản doanh nghiệp</span>
          </div>
          <h1 className="rj-auth-title">Quên mật khẩu</h1>
          <p className="rj-auth-subtitle">
            Nhập email tài khoản doanh nghiệp để nhận liên kết đặt lại mật khẩu
          </p>
        </header>

        {errorMsg && (
          <div
            id="forgot-email-error"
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

        {submitted ? (
          <div role="status" aria-live="polite" className="rj-stagger-item rj-stack-md">
            <div className="rj-alert rj-alert-success rj-mb-0">
              <Icon name="check-circle" size={20} />
              <div className="rj-stack-xs">
                <strong>Yêu cầu đã được ghi nhận!</strong>
                <p className="rj-mb-0">
                  Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu (hiệu lực 30 phút) đã
                  được gửi đến hòm thư của bạn.
                </p>
              </div>
            </div>

            {import.meta.env.DEV && (
              <details className="rj-dev-tools">
                <summary className="rj-dev-tools-summary">
                  <Icon name="mail" size={16} />
                  <span>Hỗ trợ kiểm thử email (chỉ môi trường phát triển)</span>
                </summary>
                <div className="rj-dev-tools-body">
                  <p className="rj-mb-0">
                    Kiểm tra email đặt lại mật khẩu tại Mailpit UI:{' '}
                    <a
                      href="http://127.0.0.1:8025"
                      target="_blank"
                      rel="noreferrer"
                      className="rj-link"
                    >
                      http://127.0.0.1:8025
                    </a>
                  </p>
                </div>
              </details>
            )}

            <Link to="/login" className="rj-btn rj-btn-secondary rj-btn-block">
              <Icon name="arrow-left" size={18} />
              <span>Quay lại trang đăng nhập</span>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="rj-form" noValidate>
            <div
              className="rj-form-group rj-form-seq"
              style={{ '--stagger-index': 0 } as React.CSSProperties}
            >
              <label htmlFor="forgot-email" className="rj-label">
                Email doanh nghiệp
              </label>
              <div className="rj-input-wrapper">
                <span className="rj-input-icon">
                  <Icon name="mail" size={20} />
                </span>
                <input
                  id="forgot-email"
                  type="email"
                  className="rj-input has-left-icon"
                  placeholder="hr@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-describedby={['forgot-email-hint', errorMsg ? 'forgot-email-error' : null]
                    .filter(Boolean)
                    .join(' ')}
                  aria-invalid={Boolean(errorMsg)}
                  required
                  autoComplete="email"
                />
              </div>
              <span id="forgot-email-hint" className="rj-form-hint">
                Hệ thống sẽ gửi liên kết đặt lại mật khẩu tới địa chỉ email này.
              </span>
            </div>

            <button
              type="submit"
              className="rj-btn rj-btn-primary rj-btn-block rj-btn-morph rj-form-seq"
              style={{ '--stagger-index': 1 } as React.CSSProperties}
              disabled={isLoading || !email.trim()}
            >
              <span className={`rj-btn-morph-layer ${isLoading ? 'is-hidden' : 'is-visible'}`}>
                <Icon name="mail" size={20} />
                <span>Gửi liên kết đặt lại</span>
              </span>
              {isLoading && (
                <span className="rj-btn-morph-layer is-visible">
                  <Icon name="spinner" size={20} className="rj-spin" />
                  <span>Đang gửi...</span>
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

export default ForgotPasswordPage;
