import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { setAuthToken } from '../../../shared/api/httpClient';
import { useAuth } from '../../identity/context/useAuth';
import { resolveMentorEvaluationLink } from '../api/evaluationLinksApi';
import '../styles/mentorEvaluations.css';

const SUPPORT_MESSAGE =
  'Vui lòng liên hệ cán bộ phụ trách đợt thực tập để kiểm tra phân công và cấp link đánh giá mới.';

export const MentorEvaluationLinkPage: React.FC = () => {
  const { token = '' } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { setAccessToken, setUser } = useAuth();

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const resolve = async () => {
      if (!token) {
        setError(`Link đánh giá không hợp lệ. ${SUPPORT_MESSAGE}`);
        return;
      }

      try {
        const result = await resolveMentorEvaluationLink(token, controller.signal);

        if (controller.signal.aborted) return;

        setAuthToken(result.accessToken);
        setAccessToken(result.accessToken);

        setUser({
          ...result.user,
          mustChangePassword: Boolean(result.user.mustChangePassword),
        });

        const params = new URLSearchParams({
          returnTo: '/mentor/evaluations?context=INTERNSHIP',
        });

        if (result.status === 'SUBMITTED') {
          params.set('mode', 'view');
        }

        navigate(`/mentor/evaluations/${result.evaluationId}?${params.toString()}`, {
          replace: true,
        });
      } catch (cause) {
        if (controller.signal.aborted) return;

        if (cause instanceof ApiError && cause.code === 'EVALUATION_LINK_EXPIRED') {
          setError(`Link đánh giá đã hết hạn. ${SUPPORT_MESSAGE}`);
        } else if (cause instanceof ApiError && cause.status === 404) {
          setError(`Link đánh giá không tồn tại hoặc không hợp lệ. ${SUPPORT_MESSAGE}`);
        } else {
          setError(
            cause instanceof Error
              ? `${cause.message}. ${SUPPORT_MESSAGE}`
              : `Không thể xác thực link đánh giá. ${SUPPORT_MESSAGE}`,
          );
        }
      }
    };

    void resolve();

    return () => controller.abort();
  }, [navigate, setAccessToken, setUser, token]);

  return (
    <main className="me-form-page" aria-live="polite">
      {!error ? (
        <section className="me-state-panel me-state-panel--loading" role="status">
          <div className="rj-skeleton rj-skeleton-title" />
          <p className="me-state-description">Đang xác thực link và mở phiếu đánh giá...</p>
        </section>
      ) : (
        <section
          className="rj-alert rj-alert-danger me-state-panel me-state-panel--error"
          role="alert"
        >
          <Icon name="alert-circle" size={24} />

          <div>
            <h1>Không thể mở phiếu đánh giá</h1>
            <p className="me-state-description">{error}</p>
          </div>
        </section>
      )}
    </main>
  );
};

export default MentorEvaluationLinkPage;
