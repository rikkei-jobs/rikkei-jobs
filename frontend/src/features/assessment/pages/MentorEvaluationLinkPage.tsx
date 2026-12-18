import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { setAuthToken } from '../../../shared/api/httpClient';
import { BrandMark } from '../../../shared/components/BrandMark';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { useAuth } from '../../identity';
import { resolveMentorEvaluationLink } from '../api/evaluationLinksApi';

const SUPPORT_MESSAGE =
  'Vui lòng liên hệ cán bộ phụ trách đợt thực tập để kiểm tra phân công và cấp link đánh giá mới.';

const stripErrorPrefix = (message: string): string => message.replace(/^Lỗi:\s*/i, '').trim();

function mapEvaluationLinkError(cause: unknown): string {
  if (cause instanceof ApiError) {
    if (cause.status === 410 || cause.code === 'EVALUATION_LINK_EXPIRED') {
      return `Link đánh giá đã hết hạn. ${SUPPORT_MESSAGE}`;
    }
    if (cause.status === 404) {
      return `Link đánh giá không tồn tại hoặc không hợp lệ. ${SUPPORT_MESSAGE}`;
    }
    if (cause.status === 409) {
      return `Email mentor trên liên kết đang xung đột với tài khoản vai trò khác trong hệ thống. ${SUPPORT_MESSAGE}`;
    }
    if (cause.status === 403) {
      return `Tài khoản mentor hiện đang bị khóa hoặc không có quyền truy cập phiếu đánh giá. ${SUPPORT_MESSAGE}`;
    }
    const clean = stripErrorPrefix(cause.message);
    return clean
      ? `${clean}. ${SUPPORT_MESSAGE}`
      : `Không thể xác thực link đánh giá. ${SUPPORT_MESSAGE}`;
  }

  if (cause instanceof Error) {
    const clean = stripErrorPrefix(cause.message);
    return clean
      ? `${clean}. ${SUPPORT_MESSAGE}`
      : `Không thể xác thực link đánh giá. ${SUPPORT_MESSAGE}`;
  }

  return `Không thể xác thực link đánh giá. ${SUPPORT_MESSAGE}`;
}

export const MentorEvaluationLinkPage: React.FC = () => {
  const { token = '' } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { setAccessToken, setUser } = useAuth();
  const normalizedToken = token.trim();

  const [asyncError, setAsyncError] = useState<{ token: string; message: string } | null>(null);
  const error = !normalizedToken
    ? `Link đánh giá không hợp lệ. ${SUPPORT_MESSAGE}`
    : asyncError?.token === normalizedToken
      ? asyncError.message
      : null;

  useEffect(() => {
    if (!normalizedToken) {
      return;
    }

    const controller = new AbortController();

    const resolve = async () => {
      try {
        const result = await resolveMentorEvaluationLink(normalizedToken, controller.signal);

        if (controller.signal.aborted) {
          return;
        }

        // Keep mentor session in memory only; never persist accessToken in browser storage.
        setAuthToken(result.accessToken);
        setAccessToken(result.accessToken);
        setUser({
          ...result.user,
          lmsUserId: result.user.lmsUserId ?? null,
          mustChangePassword: Boolean(result.user.mustChangePassword),
        });

        const params = new URLSearchParams({
          returnTo: '/mentor/evaluations?context=INTERNSHIP',
        });

        if (result.status === 'SUBMITTED' || result.readOnly) {
          params.set('mode', 'view');
        }

        navigate(`/mentor/evaluations/${result.evaluationId}?${params.toString()}`, {
          replace: true,
        });
      } catch (cause: unknown) {
        if (controller.signal.aborted || (cause instanceof Error && cause.name === 'AbortError')) {
          return;
        }
        setAsyncError({ token: normalizedToken, message: mapEvaluationLinkError(cause) });
      }
    };

    void resolve();

    return () => controller.abort();
  }, [navigate, normalizedToken, setAccessToken, setUser]);

  return (
    <div className="rj-workflow-shell">
      <header className="rj-auth-topbar">
        <div className="rj-auth-topbar-inner">
          <div className="rj-brand-lockup">
            <BrandMark size={32} />
            <div className="rj-brand-text">
              <span className="rj-brand-title">Rikkei Jobs</span>
              <span className="rj-brand-subline">Rikkei Education</span>
            </div>
          </div>
          <div className="rj-row">
            <span className="rj-badge rj-badge-brand">Cổng đánh giá thực tập IOC</span>
          </div>
        </div>
      </header>

      <main className="rj-auth-centered-flow" aria-live="polite">
        <section className="rj-surface-card rj-stack-md">
          {!error ? (
            <>
              <div className="rj-stack-xs">
                <h1 className="rj-auth-title">Đang xác thực liên kết đánh giá</h1>
                <p className="rj-auth-subtitle">
                  Hệ thống đang kiểm tra liên kết và mở phiếu đánh giá thực tập IOC. Vui lòng đợi
                  trong giây lát.
                </p>
              </div>
              <ListSkeleton
                variant="card"
                count={2}
                label="Đang xác thực link và mở phiếu đánh giá..."
              />
            </>
          ) : (
            <>
              <ErrorState headingLevel={1} title="Không thể mở phiếu đánh giá" message={error} />
              <div className="rj-row">
                <Link to="/login" className="rj-btn rj-btn-secondary">
                  <Icon name="arrow-left" size={16} />
                  <span>Quay lại đăng nhập</span>
                </Link>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
};

export default MentorEvaluationLinkPage;
