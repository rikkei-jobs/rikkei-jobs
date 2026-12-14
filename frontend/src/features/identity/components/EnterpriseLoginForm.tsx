import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '../../../shared/components/Icon';
import { navigateWithTransition } from '../../../shared/utils/motion';
import { preloadRouteForPath } from '../../../shared/utils/routeLazy';
import { ApiError } from '../../../shared/api/auth';
import { useAuth } from '../context/useAuth';
import {
  extractFromPathname,
  resolvePostLoginPath,
  resolveRedirectInput,
} from '../utils/roleUtils';
import { PasswordField } from './PasswordField';
import { LockoutCountdown } from './LockoutCountdown';

export interface EnterpriseLoginFormProps {
  readonly skipEntrance?: boolean;
}

export const EnterpriseLoginForm: React.FC<EnterpriseLoginFormProps> = ({
  skipEntrance = false,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const seqClass = skipEntrance ? '' : ' rj-form-seq';
  const [isLocked, setIsLocked] = useState(
    Boolean(
      import.meta.env.DEV &&
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('locked') === 'true',
    ),
  );
  const [lockoutSeconds, setLockoutSeconds] = useState(900);
  const [errorMessage, setErrorMessage] = useState<string | null>(() => {
    if (import.meta.env.DEV && typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search);
      if (q.get('mockError') === 'true' || q.get('error')) {
        return (
          q.get('error') || 'Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại thông tin.'
        );
      }
    }
    return null;
  });
  const [errorField, setErrorField] = useState<'email' | 'password' | 'both' | null>(() => {
    if (import.meta.env.DEV && typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search);
      if (q.get('mockError') === 'true' || q.get('error')) {
        return 'both';
      }
    }
    return null;
  });
  const [mockLoading] = useState<boolean>(() => {
    if (import.meta.env.DEV && typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('mockLoading') === 'true';
    }
    return false;
  });

  const { login, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPathname = resolveRedirectInput(location.state, location.search);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) {
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage('Vui lòng nhập email doanh nghiệp.');
      setErrorField(!password ? 'both' : 'email');
      return;
    }
    if (!password) {
      setErrorMessage('Vui lòng nhập mật khẩu.');
      setErrorField('password');
      return;
    }
    setErrorMessage(null);
    setErrorField(null);

    try {
      const response = await login({ email: trimmedEmail, password });

      if (response.mustChangePassword || response.user.mustChangePassword) {
        const nextState = extractFromPathname(location.state)
          ? location.state
          : fromPathname
            ? { from: fromPathname }
            : location.state;
        void navigateWithTransition(
          () => {
            navigate('/change-password', { state: nextState, replace: true });
          },
          () => preloadRouteForPath('/change-password'),
        );
      } else {
        const targetPath = resolvePostLoginPath(fromPathname, response.user.role);
        void navigateWithTransition(
          () => {
            navigate(targetPath, { replace: true });
          },
          () => preloadRouteForPath(targetPath),
        );
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.code === 'ACCOUNT_LOCKED') {
          setIsLocked(true);
          const match = err.message.match(/sau\s+(\d+)\s+phút/i);
          const minutes = match ? parseInt(match[1], 10) : 15;
          setLockoutSeconds(minutes * 60);
          setErrorMessage(err.message);
          setErrorField('both');
          return;
        }
        setErrorMessage(err.message);
        setErrorField('both');
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
        setErrorField('both');
      } else {
        setErrorMessage('Đăng nhập không thành công');
        setErrorField('both');
      }
    }
  };

  if (isLocked) {
    return (
      <div className="rj-locked-container">
        <LockoutCountdown
          initialSeconds={lockoutSeconds}
          message={
            errorMessage || 'Tài khoản của bạn đã bị tạm khóa do nhập sai mật khẩu quá 5 lần.'
          }
          onComplete={() => {
            setIsLocked(false);
            setErrorMessage(null);
          }}
        />
        <div style={{ marginTop: '1rem', textAlign: 'center' }}>
          <button
            type="button"
            className="rj-btn rj-btn-secondary rj-btn-block"
            onClick={() => {
              setIsLocked(false);
              setErrorMessage(null);
            }}
          >
            <Icon name="refresh" size={18} />
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const isBusy = isLoading || mockLoading;
  const isEmailInvalid = errorField === 'email' || errorField === 'both';
  const isPasswordInvalid = errorField === 'password' || errorField === 'both';

  return (
    <form onSubmit={handleSubmit} className="rj-form" noValidate>
      {errorMessage && (
        <div
          id="enterprise-login-error"
          className="rj-alert rj-alert-danger"
          role="alert"
          aria-live="assertive"
        >
          <Icon name="alert-circle" size={20} />
          <span>
            <span className="rj-error-state-prefix">Lỗi:</span> {errorMessage}
          </span>
        </div>
      )}

      <div
        className={`rj-form-group${seqClass}`}
        style={{ '--stagger-index': 0 } as React.CSSProperties}
      >
        <label htmlFor="enterprise-email" className="rj-label">
          Email doanh nghiệp
        </label>
        <div className="rj-input-wrapper">
          <span className="rj-input-icon">
            <Icon name="mail" size={20} />
          </span>
          <input
            id="enterprise-email"
            type="email"
            className="rj-input has-left-icon"
            placeholder="hr@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errorField === 'email') {
                setErrorField(null);
              } else if (errorField === 'both') {
                setErrorField('password');
              }
            }}
            required
            autoComplete="email"
            aria-invalid={isEmailInvalid}
            aria-describedby={errorMessage && isEmailInvalid ? 'enterprise-login-error' : undefined}
          />
        </div>
      </div>

      <div
        className={seqClass.trim() || undefined}
        style={{ '--stagger-index': 1 } as React.CSSProperties}
      >
        <PasswordField
          id="enterprise-password"
          label="Mật khẩu"
          labelAction={
            <Link to="/forgot-password" className="rj-link">
              Quên mật khẩu?
            </Link>
          }
          placeholder="Nhập mật khẩu"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errorField === 'password') {
              setErrorField(null);
            } else if (errorField === 'both') {
              setErrorField('email');
            }
          }}
          required
          aria-invalid={isPasswordInvalid}
          aria-describedby={
            errorMessage && isPasswordInvalid ? 'enterprise-login-error' : undefined
          }
        />
      </div>

      <button
        type="submit"
        className={`rj-btn rj-btn-primary rj-btn-block rj-btn-morph${seqClass}`}
        style={{ '--stagger-index': 2 } as React.CSSProperties}
        disabled={isBusy}
      >
        <span
          className={`rj-btn-morph-layer${isBusy ? ' is-hidden' : ' is-visible'}`}
          aria-hidden={isBusy}
        >
          <Icon name="building" size={20} />
          <span>Đăng nhập</span>
        </span>
        <span
          className={`rj-btn-morph-layer${isBusy ? ' is-visible' : ' is-hidden'}`}
          aria-hidden={!isBusy}
        >
          <Icon name="spinner" size={20} className={isBusy ? 'rj-spin' : undefined} />
          <span>Đang xác thực...</span>
        </span>
      </button>
    </form>
  );
};
